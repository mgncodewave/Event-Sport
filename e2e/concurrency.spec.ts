import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  api,
  birthDateAgo,
  createAccount,
  createDraft,
  createOpenEvent,
  addSelfParticipant,
  inBatches,
  mintAccessToken,
  reservePlace,
  type ReserveRow,
} from "./helpers/participants";
import { adminClient } from "./helpers/staff";

/*
 * T08 / SEC-06 through the real HTTP API (PostgREST, one session per account), the way the browser reaches the
 * database. The same promise is also proved in the database itself, with 200 parallel connections
 * (scripts/db/concurrency-test.sh); this test adds the layers in between: the gateway, the pool, the row-level
 * security and the session of each account.
 */

const TOTAL = Number(process.env.E2E_CONCURRENCY_TOTAL ?? 200);
const QUOTA = Number(process.env.E2E_CONCURRENCY_QUOTA ?? 20);

interface Contender {
  token: string;
  registrationId: string;
  participantId: string;
}

test.describe("P05 réservation simultanée par l’API @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Runs once, on the phone profile");
    test.setTimeout(300_000);
  });

  test(`T08: ${TOTAL} accounts ask for ${QUOTA} seats at the same instant: exactly ${QUOTA} win, nobody gets an error`, async () => {
    const admin = adminClient();
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: QUOTA, priceFcfa: 2000 }]);
    const categoryId = event.categories["Adultes"]!;
    // Numbers that cannot collide with each other (one run) nor, in practice, with the random ones of the other tests.
    const phoneBase = String(randomInt(0, 10_000)).padStart(4, "0");

    // TOTAL real accounts with a complete profile, each with a draft whose rules are accepted (what the form does).
    const contenders = await inBatches(
      Array.from({ length: TOTAL }, (_, i) => i),
      20,
      async (i): Promise<Contender> => {
        const created = await admin.auth.admin.createUser({
          phone: `2419${phoneBase}${String(i).padStart(3, "0")}`,
          phone_confirm: true,
        });
        if (created.error || !created.data.user) throw new Error(`createUser ${i}: ${created.error?.message}`);
        const id = created.data.user.id;
        const profile = {
          first_name: "Concurrence",
          last_name: `Test${String(i).padStart(4, "0")}`,
          birth_date: birthDateAgo(30),
          sex: "male" as const,
        };
        const updated = await admin.from("profiles").update(profile).eq("id", id);
        if (updated.error) throw new Error(`profile ${i}: ${updated.error.message}`);
        const participantId = await addSelfParticipant(id);
        const token = mintAccessToken(id);
        return { token, participantId, registrationId: await createDraft(token, event.id, participantId, categoryId) };
      },
    );

    // The starting gun: every request is built and sent in the same tick.
    const firstWave = await Promise.all(contenders.map((c) => reservePlace(c.token, c.registrationId)));
    const rows = firstWave.map((answer) => {
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      return answer.body[0] as ReserveRow;
    });
    const granted = rows.filter((r) => r.ok && r.code === "OK");
    const full = rows.filter((r) => !r.ok && r.code === "PLACE_INDISPONIBLE");
    expect(granted).toHaveLength(QUOTA);
    expect(full).toHaveLength(TOTAL - QUOTA);
    expect(rows.length - granted.length - full.length, "answers that are neither a seat nor 'full'").toBe(0);

    // What the database itself says, with no reference to what the answers claimed.
    const held = await admin
      .from("registrations")
      .select("id, reserved_until")
      .eq("category_id", categoryId)
      .eq("status", "pending_payment");
    expect(held.data).toHaveLength(QUOTA);
    for (const row of held.data ?? []) expect(Date.parse(row.reserved_until as string)).toBeGreaterThan(Date.now());
    const drafts = await admin
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .eq("category_id", categoryId)
      .eq("status", "draft");
    expect(drafts.count).toBe(TOTAL - QUOTA);
    const history = await admin
      .from("registration_status_history")
      .select("registration_id")
      .eq("to_status", "pending_payment")
      .in(
        "registration_id",
        contenders.map((c) => c.registrationId),
      );
    expect(history.data).toHaveLength(QUOTA);

    // A refused person sees 0 seats left, and the winners are the ones the database says.
    const loserIndex = rows.findIndex((r) => !r.ok);
    const loser = contenders[loserIndex]!;
    const seen = await api<{ remaining: number }[]>(loser.token, "POST", "rpc/eligible_categories", {
      p_event_id: event.id,
      p_participant_id: loser.participantId,
    });
    expect(seen.body[0]?.remaining).toBe(0);

    // Everybody pushes the button again at once (impatience, retries after a lost answer): same winners, same count.
    const secondWave = await Promise.all(contenders.map((c) => reservePlace(c.token, c.registrationId)));
    const again = secondWave.map((answer) => answer.body[0] as ReserveRow);
    expect(again.filter((r) => r.ok && r.code === "OK")).toHaveLength(QUOTA);
    expect(again.filter((r) => !r.ok && r.code === "PLACE_INDISPONIBLE")).toHaveLength(TOTAL - QUOTA);
    contenders.forEach((_, i) => expect(again[i]!.ok, `account ${i} changed side`).toBe(rows[i]!.ok));
    const heldAfter = await admin
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .eq("category_id", categoryId)
      .eq("status", "pending_payment");
    expect(heldAfter.count).toBe(QUOTA);
  });

  test("T05 and T07: the HTTP API gives nothing of another person's file and takes no price, category or status", async () => {
    const admin = adminClient();
    const event = await createOpenEvent([
      { label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 },
      { label: "Vétérans", ageMin: 41, ageMax: null, quota: 5, priceFcfa: 500 },
    ]);
    const other = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 1 }]);
    const owner = await createAccount({ age: 30 });
    const stranger = await createAccount({ age: 30 });
    const ownerToken = mintAccessToken(owner.id);
    const strangerToken = mintAccessToken(stranger.id);
    const registrationId = await createDraft(
      ownerToken,
      event.id,
      await addSelfParticipant(owner.id),
      event.categories["Adultes"]!,
    );
    await addSelfParticipant(stranger.id);

    // PostgREST maps the "not_found" of the functions to an HTTP error whose class we do not pin down: what matters
    // is that a file of someone else answers EXACTLY like a file that does not exist, so nothing leaks its existence.
    const missing = randomUUID();
    const sameAsMissing = async (call: (id: string) => Promise<{ status: number; body: unknown }>) => {
      const theirs = await call(registrationId);
      const nothing = await call(missing);
      expect(theirs.status).toBeGreaterThanOrEqual(400);
      expect((theirs.body as { message?: string } | null)?.message).toBe("not_found");
      expect(theirs).toEqual(nothing);
    };
    const refused = (answer: { status: number; body: unknown }, message: string) => {
      expect(answer.status).toBe(400);
      expect((answer.body as { message?: string } | null)?.message).toBe(message);
    };

    // T05: another account reads nothing and acts on nothing, and the answer is the same as for a file that does not exist.
    expect(await api(strangerToken, "GET", `registrations?id=eq.${registrationId}`)).toMatchObject({
      status: 200,
      body: [],
    });
    expect(
      await api(strangerToken, "POST", "rpc/my_registrations", { p_registration_id: registrationId }),
    ).toMatchObject({
      status: 200,
      body: [],
    });
    await sameAsMissing((id) => reservePlace(strangerToken, id));
    await sameAsMissing((id) => api(strangerToken, "POST", "rpc/abandon_registration", { p_registration_id: id }));
    await sameAsMissing((id) =>
      api(strangerToken, "POST", "rpc/change_registration_category", {
        p_registration_id: id,
        p_category_id: event.categories["Adultes"],
      }),
    );
    expect(await api(strangerToken, "GET", `registration_health?registration_id=eq.${registrationId}`)).toMatchObject({
      status: 200,
      body: [],
    });

    // No account, no seat: the public key alone opens nothing.
    const anonymous = await api(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "POST", "rpc/reserve_place", {
      p_registration_id: registrationId,
    });
    expect([401, 403]).toContain(anonymous.status);

    // T07: the owner cannot write a price or a status, nor even send one to the functions.
    for (const forbidden of [
      { amount_fcfa: 1 },
      { status: "validated" },
      { category_id: event.categories["Vétérans"] },
    ]) {
      const written = await api(ownerToken, "PATCH", `registrations?id=eq.${registrationId}`, forbidden);
      expect([401, 403], JSON.stringify(forbidden)).toContain(written.status);
    }
    const extra = await api(ownerToken, "POST", "rpc/reserve_place", {
      p_registration_id: registrationId,
      p_amount_fcfa: 1,
    });
    expect(extra.status).toBe(404);
    // A category the person's age does not allow, or one of another event, is refused where it is chosen.
    refused(
      await api(ownerToken, "POST", "rpc/change_registration_category", {
        p_registration_id: registrationId,
        p_category_id: event.categories["Vétérans"],
      }),
      "category_not_eligible",
    );
    refused(
      await api(ownerToken, "POST", "rpc/save_registration_draft", {
        p_registration_id: registrationId,
        p_category_id: other.categories["Adultes"],
        p_accept_rules: true,
        p_consent_participation: false,
        p_consent_image: false,
        p_consent_health: false,
        p_health_info: null,
      }),
      "category_not_eligible",
    );

    // After all that, the file is exactly what the database computed: its category, its price, its status.
    const stored = await admin
      .from("registrations")
      .select("status, amount_fcfa, category_id")
      .eq("id", registrationId)
      .single();
    expect(stored.data).toEqual({ status: "draft", amount_fcfa: 2000, category_id: event.categories["Adultes"] });
  });
});

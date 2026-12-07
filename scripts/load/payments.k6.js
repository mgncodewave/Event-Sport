/* global __ENV */
/**
 * P07, load test: 100 people register and pay at the same instant, with the mock provider (run in P12, on preproduction).
 *
 *   k6 run -e BASE_URL=https://preprod.example -e SUPABASE_URL=https://xxxx.supabase.co \
 *     -e SUPABASE_ANON_KEY=... -e SUPABASE_SERVICE_ROLE_KEY=... -e PAYMENT_WEBHOOK_SECRET=... \
 *     -e EVENT_ID=<uuid> -e CATEGORY_ID=<uuid> -e THIS_IS_NOT_PRODUCTION=yes scripts/load/payments.k6.js
 *
 * What it does, for USERS accounts (default 100) that all start together:
 *   1. setup: creates the accounts and their participants (service key), signs each one in (password grant);
 *   2. each account creates its file, accepts the rules and asks for a seat (the contention point, T08), then asks to
 *      pay (`create_payment`, the same database call as the application's route) and the script plays the aggregator:
 *      it sends the signed notification to the PUBLIC route /api/webhooks/paiement. The cases are mixed like real life:
 *      70% success, 10% the same notification three times at once, 10% a different amount, 5% declined, 5% forged;
 *   3. teardown: reads the database with the service key and checks what must hold whatever the timing:
 *      no more seats held than the quota, one receipt per paid file and none for the others, receipt numbers without a
 *      gap (1..N), at most one confirmed payment per file, no credit for an amount mismatch.
 *
 * Needs a FRESH event whose category has a price above 0 and a quota (set it below 100 to also see the refusals).
 * It refuses to start if the event already has files, and unless THIS_IS_NOT_PRODUCTION=yes is given. Accounts it creates
 * have a phone number starting with 241 9 and the first name "Charge": remove them afterwards (docs/DEPLOIEMENT.md).
 * Limits to raise for the duration of the run: the password sign-in rate limit of Supabase Auth (100 sign-ins from one
 * address within a few minutes), and the payment rate limits do not apply (the application's initiation route is not used).
 */
import http from "k6/http";
import { check, fail } from "k6";
import { hmac } from "k6/crypto";
import exec from "k6/execution";
import { Counter, Trend } from "k6/metrics";

const USERS = Number(__ENV.USERS || 100);
const BASE_URL = (__ENV.BASE_URL || "").replace(/\/$/, "");
const SUPABASE_URL = (__ENV.SUPABASE_URL || "").replace(/\/$/, "");
const ANON_KEY = __ENV.SUPABASE_ANON_KEY || "";
const SERVICE_KEY = __ENV.SUPABASE_SERVICE_ROLE_KEY || "";
const WEBHOOK_SECRET = __ENV.PAYMENT_WEBHOOK_SECRET || "";
const EVENT_ID = __ENV.EVENT_ID || "";
const CATEGORY_ID = __ENV.CATEGORY_ID || "";
const PASSWORD = __ENV.TEST_PASSWORD || "Charge-Test-9f3a1c7e!";

const seatsGranted = new Counter("seats_granted");
const seatsRefused = new Counter("seats_refused");
const integrity = new Counter("integrity_violations");
const reserveTime = new Trend("reserve_place_ms", true);
const paymentTime = new Trend("create_payment_ms", true);
const webhookTime = new Trend("webhook_ms", true);

export const options = {
  setupTimeout: "15m",
  scenarios: {
    burst: { executor: "per-vu-iterations", vus: USERS, iterations: 1, maxDuration: "5m" },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    checks: ["rate>0.99"],
    reserve_place_ms: ["p(95)<1500"],
    create_payment_ms: ["p(95)<1500"],
    webhook_ms: ["p(95)<1000"],
    integrity_violations: ["count==0"],
  },
};

const rest = (path) => `${SUPABASE_URL}/rest/v1/${path}`;
const json = { "Content-Type": "application/json" };
const asService = { ...json, apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

/** Service-key read of a table, as an array of rows (the test's own data only). */
function read(path) {
  const response = http.get(rest(path), { headers: asService });
  if (response.status !== 200) fail(`read ${path} answered ${response.status}`);
  return response.json();
}

export function setup() {
  for (const [name, value] of Object.entries({
    BASE_URL,
    SUPABASE_URL,
    SUPABASE_ANON_KEY: ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    PAYMENT_WEBHOOK_SECRET: WEBHOOK_SECRET,
    EVENT_ID,
    CATEGORY_ID,
  })) {
    if (!value) fail(`${name} is required (see the header of this file)`);
  }
  if (__ENV.THIS_IS_NOT_PRODUCTION !== "yes")
    fail("Set THIS_IS_NOT_PRODUCTION=yes: this test creates accounts and payments.");
  if (read(`registrations?event_id=eq.${EVENT_ID}&select=id&limit=1`).length > 0) {
    fail("The event already has files: use a fresh event for each run (numbers must start at 1).");
  }
  const [category] = read(`categories?id=eq.${CATEGORY_ID}&select=quota,price_fcfa,event_id`);
  if (!category || category.event_id !== EVENT_ID) fail("CATEGORY_ID is not a category of EVENT_ID");
  if (!(category.price_fcfa > 0)) fail("The category must have a price above 0 (a free one never calls the payment).");

  const runKey = String(Date.now() % 10000).padStart(4, "0");
  const birthDate = `${new Date().getUTCFullYear() - 30}-01-01`;
  const people = [];
  for (let i = 0; i < USERS; i += 1) {
    const phone = `2419${runKey}${String(i).padStart(3, "0")}`;
    const created = http.post(
      `${SUPABASE_URL}/auth/v1/admin/users`,
      JSON.stringify({ phone, password: PASSWORD, phone_confirm: true }),
      { headers: asService },
    );
    if (created.status !== 200) fail(`account ${i} not created: ${created.status} ${created.body}`);
    const id = created.json("id");
    const profile = http.patch(
      rest(`profiles?id=eq.${id}`),
      JSON.stringify({
        first_name: "Charge",
        last_name: `Test${String(i).padStart(3, "0")}`,
        birth_date: birthDate,
        sex: "male",
      }),
      { headers: asService },
    );
    if (profile.status >= 300) fail(`profile ${i} not completed: ${profile.status}`);
    const participant = http.post(
      rest("participants"),
      JSON.stringify({
        account_id: id,
        profile_id: id,
        first_name: "Charge",
        last_name: `Test${String(i).padStart(3, "0")}`,
        birth_date: birthDate,
        sex: "male",
      }),
      { headers: { ...asService, Prefer: "return=representation" } },
    );
    if (participant.status >= 300) fail(`participant ${i} not created: ${participant.status}`);
    const login = http.post(
      `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
      JSON.stringify({ phone, password: PASSWORD }),
      { headers: { ...json, apikey: ANON_KEY } },
    );
    if (login.status !== 200) fail(`sign-in ${i} refused: ${login.status} (raise the Auth sign-in rate limit?)`);
    people.push({ token: login.json("access_token"), participantId: participant.json("0.id") });
  }
  return { people, quota: category.quota, price: category.price_fcfa };
}

/** How the aggregator behaves for this account: 20 accounts make a full cycle of the mix. */
function behaviour(index) {
  const slot = index % 20;
  if (slot === 0) return "forged";
  if (slot === 1) return "failed";
  if (slot <= 3) return "mismatch";
  if (slot <= 5) return "duplicate";
  return "success";
}

function asUser(token) {
  return { headers: { ...json, apikey: ANON_KEY, Authorization: `Bearer ${token}` } };
}

function rpc(token, name, body, trend) {
  const response = http.post(rest(`rpc/${name}`), JSON.stringify(body), asUser(token));
  if (trend) trend.add(response.timings.duration);
  return response;
}

function notification(reference, status, amount, providerRef, eventId) {
  return { event_id: eventId, reference, status, amount, currency: "XAF", provider_ref: providerRef };
}

function signed(raw, secret) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return {
    headers: {
      ...json,
      "x-mock-timestamp": timestamp,
      "x-mock-signature": hmac("sha256", secret, `${timestamp}.${raw}`, "hex"),
    },
  };
}

export default function burst(data) {
  const index = exec.vu.idInTest - 1;
  const person = data.people[index];
  const mine = behaviour(index);

  const created = rpc(person.token, "create_registration", {
    p_event_id: EVENT_ID,
    p_participant_id: person.participantId,
    p_category_id: CATEGORY_ID,
  });
  if (!check(created, { "file created": (r) => r.status === 200 })) return;
  const registrationId = created.json();
  const saved = rpc(person.token, "save_registration_draft", {
    p_registration_id: registrationId,
    p_category_id: CATEGORY_ID,
    p_accept_rules: true,
    p_consent_participation: false,
    p_consent_image: false,
    p_consent_health: false,
    p_health_info: null,
  });
  check(saved, { "rules accepted": (r) => r.status < 300 });

  // Everybody asks for a seat at the same instant (the iterations start together).
  const reserved = rpc(
    person.token,
    "reserve_place",
    { p_registration_id: registrationId, p_cash: false },
    reserveTime,
  );
  if (!check(reserved, { "seat answered": (r) => r.status === 200 })) return;
  const answer = reserved.json("0");
  if (!answer.ok) {
    seatsRefused.add(1);
    check(answer, { "refusal is the full category": (a) => a.code === "PLACE_INDISPONIBLE" });
    return;
  }
  seatsGranted.add(1);

  const asked = rpc(
    person.token,
    "create_payment",
    { p_registration_id: registrationId, p_operator: "airtel", p_payer_masked: "+241 62 •• •• 01", p_provider: "mock" },
    paymentTime,
  );
  if (!check(asked, { "payment created": (r) => r.status === 200 && r.json("0.ok") === true })) return;
  const payment = asked.json("0");
  const reference = payment.unique_reference;
  const providerRef = `mock-load-${index}`;
  const eventId = `evt_load_${registrationId.replaceAll("-", "").slice(0, 16)}`;
  const url = `${BASE_URL}/api/webhooks/paiement`;

  if (mine === "forged") {
    const raw = JSON.stringify(notification(reference, "SUCCESS", payment.amount_fcfa, providerRef, eventId));
    const forged = signed(raw, `${WEBHOOK_SECRET}-forged`);
    const response = http.post(url, raw, { ...forged, responseCallback: http.expectedStatuses(401) });
    webhookTime.add(response.timings.duration);
    check(response, { "forged notification refused": (r) => r.status === 401 });
    return;
  }
  const status = mine === "failed" ? "FAILED" : "SUCCESS";
  const amount = mine === "mismatch" ? Math.max(1, payment.amount_fcfa - 1000) : payment.amount_fcfa;
  const raw = JSON.stringify(notification(reference, status, amount, providerRef, eventId));
  const copies = mine === "duplicate" ? 3 : 1;
  // The copies of a duplicate leave together: the database must apply one and ignore the others.
  const responses = http.batch(Array.from({ length: copies }, () => ["POST", url, raw, signed(raw, WEBHOOK_SECRET)]));
  for (const response of responses) {
    webhookTime.add(response.timings.duration);
    check(response, { "notification accepted": (r) => r.status === 200 });
  }
}

export function teardown(data) {
  const violate = (message) => {
    integrity.add(1);
    console.error(`INTEGRITY: ${message}`);
  };
  const files = read(`registrations?event_id=eq.${EVENT_ID}&select=id,status`);
  const payments = read(
    `payments?event_id=eq.${EVENT_ID}&select=id,registration_id,status,applied,received_amount_fcfa`,
  );
  const receipts = read(`receipts?event_id=eq.${EVENT_ID}&select=number,payment_id,registration_id&order=number`);

  const holding = files.filter((f) => ["pending_payment", "paid", "documents_review", "validated"].includes(f.status));
  if (holding.length > data.quota) violate(`${holding.length} seats held for a quota of ${data.quota}`);

  const paid = files.filter((f) => f.status === "paid");
  if (receipts.length !== paid.length) violate(`${receipts.length} receipts for ${paid.length} paid files`);
  receipts.forEach((receipt, position) => {
    if (receipt.number !== position + 1) violate(`receipt numbers are not continuous at position ${position + 1}`);
  });

  const confirmedByFile = {};
  for (const payment of payments) {
    if (payment.status === "confirmed")
      confirmedByFile[payment.registration_id] = (confirmedByFile[payment.registration_id] || 0) + 1;
    if (payment.status === "mismatch" && receipts.some((r) => r.payment_id === payment.id)) {
      violate(`payment ${payment.id} has a receipt although its amount did not match`);
    }
  }
  for (const [registrationId, count] of Object.entries(confirmedByFile)) {
    if (count > 1) violate(`file ${registrationId} has ${count} confirmed payments`);
  }
  console.info(
    `files ${files.length}, seats held ${holding.length}/${data.quota}, paid ${paid.length}, receipts ${receipts.length}, ` +
      `payments ${payments.length} (confirmed ${payments.filter((p) => p.status === "confirmed").length}, ` +
      `mismatch ${payments.filter((p) => p.status === "mismatch").length}, failed ${payments.filter((p) => p.status === "failed").length})`,
  );
}

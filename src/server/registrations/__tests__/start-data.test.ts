import { describe, expect, it, vi } from "vitest";
import { loadStartData } from "../queries";

/*
 * A first visit by an adult whose participant row does not exist yet: the page creates it (ensure_self_participant)
 * and must then SEE it. Next.js answers a second identical GET of the same render from memory, so reading the whole
 * list a second time returned the list without the new row and the person saw no category (found by the e2e test).
 * The new row is therefore read by its id: a different request.
 */

const USER = "11111111-1111-4111-8111-111111111111";
const SELF = "22222222-2222-4222-8222-222222222222";
const self = { id: SELF, first_name: "Exemple", last_name: "Test", birth_date: "1996-01-01", profile_id: USER };

/** A recording stand-in for the Supabase client: one GET per distinct query, and the calls in order. */
function fakeSupabase(options: { ensure: { data: string | null; error: { code: string } | null } }) {
  const reads: string[] = [];
  const from = vi.fn((table: string) => {
    const query = { table, filters: [] as string[] };
    const answer = () => {
      reads.push(`${table}?${query.filters.join("&")}`);
      if (table === "profiles")
        return { data: { first_name: "Exemple", last_name: "Test", birth_date: "1996-01-01", sex: "male" } };
      // Before the call that creates the row, the list is empty; the row exists afterwards.
      return { data: ensured() ? [self] : [] };
    };
    const builder = {
      select: () => builder,
      order: () => {
        query.filters.push("order");
        return Promise.resolve(answer());
      },
      eq: (column: string, value: string) => {
        query.filters.push(`${column}=${value}`);
        return builder;
      },
      single: () => Promise.resolve(answer()),
      maybeSingle: () => {
        reads.push(`${table}?${query.filters.join("&")}`);
        return Promise.resolve({ data: ensured() && query.filters.includes(`id=${SELF}`) ? self : null });
      },
    };
    return builder;
  });
  let created = false;
  const ensured = () => created;
  const rpc = vi.fn((name: string) => {
    if (name === "ensure_self_participant") {
      if (!options.ensure.error) created = true;
      return Promise.resolve(options.ensure);
    }
    if (name === "my_registrations") return Promise.resolve({ data: [], error: null });
    if (name === "eligible_categories") {
      return Promise.resolve({
        data: [{ category_id: "c1", label: "Adultes", price_fcfa: 2000, age: 30, remaining: 5, is_open: true }],
        error: null,
      });
    }
    return Promise.resolve({ data: null, error: null });
  });
  return { supabase: { from, rpc } as never, reads, rpc };
}

describe("loadStartData: first visit of an adult", () => {
  it("reads the new participant by its id, never the whole list twice", async () => {
    const { supabase, reads } = fakeSupabase({ ensure: { data: SELF, error: null } });
    const data = await loadStartData(supabase, USER, "e1");
    expect(data.profileComplete).toBe(true);
    expect(data.options).toHaveLength(1);
    expect(data.options[0]).toMatchObject({ participantId: SELF, isSelf: true });
    const lists = reads.filter((r) => r === "participants?order");
    expect(lists).toHaveLength(1);
    expect(reads).toContain(`participants?id=${SELF}`);
  });

  it("does not crash when the row cannot be created: no option, no exception", async () => {
    const { supabase } = fakeSupabase({ ensure: { data: null, error: { code: "P0001" } } });
    const data = await loadStartData(supabase, USER, "e1");
    expect(data).toEqual({ profileComplete: true, options: [] });
  });
});

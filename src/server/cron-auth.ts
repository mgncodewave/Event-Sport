import "server-only";
import { serverEnv } from "@/lib/env";

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>` for the routes called by a scheduler. */
export function isCronAuthorized(request: Request): boolean {
  const expected = `Bearer ${serverEnv().CRON_SECRET}`;
  const given = request.headers.get("authorization") ?? "";
  let diff = given.length ^ expected.length;
  for (let i = 0; i < Math.min(given.length, expected.length); i++)
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

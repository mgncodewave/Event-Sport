/*
 * Netlify scheduled function (D-083), replaces the Vercel cron of the same route. Daily: deletes the documents 30 days after their event (SEC-31, T36).
 * The route checks CRON_SECRET; this function only knocks on the door with it.
 */
export default async function handler(): Promise<Response> {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return new Response("missing URL or CRON_SECRET", { status: 500 });
  const response = await fetch(new URL("/api/cron/documents", base), {
    headers: { authorization: `Bearer ${secret}` },
  });
  return new Response(null, { status: response.ok ? 204 : 502 });
}

export const config = { schedule: "40 3 * * *" };

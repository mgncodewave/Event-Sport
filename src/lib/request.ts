/**
 * Client IP for rate limiting. Behind Vercel, `x-forwarded-for` is set by the platform (first entry = client).
 * Never logged in clear: hash it before use as a key.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

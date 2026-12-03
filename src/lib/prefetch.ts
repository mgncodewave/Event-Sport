/**
 * A browser prefetch of a page. The header is chosen by whoever sends the request, so it is never a reason to skip a
 * check: the proxy still gates the request, it only does not count it as activity of the person (X1-05).
 */
export function isPrefetchRequest(headers: Headers): boolean {
  return headers.has("next-router-prefetch") || headers.get("purpose") === "prefetch";
}

// Median of the valid Lighthouse runs per page. Usage: node scripts/perf/lighthouse-summary.cjs <dir> <name> [<name>...]
import fs from "node:fs";
const dir = process.argv[2];
const names = process.argv.slice(3);
const med = (a) => {
  a = a.filter((x) => x != null).sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : null;
};
for (const n of names) {
  const rs = [1, 2, 3, 4, 5]
    .map((i) => {
      try {
        return JSON.parse(fs.readFileSync(`${dir}/${n}-${i}.json`));
      } catch {
        return null;
      }
    })
    .filter((r) => r && !r.runtimeError);
  const a = (r) => r.audits;
  const nv = (r, k) => a(r)[k]?.numericValue ?? null;
  const items = (r) => a(r)["network-requests"]?.details?.items ?? [];
  const row = {
    n,
    runs: rs.length,
    perf: med(rs.map((r) => r.categories.performance?.score * 100)),
    a11y: med(rs.map((r) => r.categories.accessibility?.score * 100)),
    bp: med(rs.map((r) => r.categories["best-practices"]?.score * 100)),
    LCP: med(rs.map((r) => nv(r, "largest-contentful-paint"))),
    FCP: med(rs.map((r) => nv(r, "first-contentful-paint"))),
    TBT: med(rs.map((r) => nv(r, "total-blocking-time"))),
    CLS: med(rs.map((r) => nv(r, "cumulative-layout-shift"))),
    TTFB: med(rs.map((r) => nv(r, "server-response-time"))),
    jsKB: med(
      rs.map(
        (r) =>
          items(r)
            .filter((x) => x.resourceType === "Script")
            .reduce((s, x) => s + x.transferSize, 0) / 1024,
      ),
    ),
    reqs: med(rs.map((r) => items(r).length)),
    totKB: med(rs.map((r) => nv(r, "total-byte-weight") / 1024)),
    err: rs.map((r) => r.runtimeError?.code).filter(Boolean),
  };
  for (const k in row) if (typeof row[k] === "number") row[k] = Math.round(row[k] * 1000) / 1000;
  console.info(JSON.stringify(row));
}

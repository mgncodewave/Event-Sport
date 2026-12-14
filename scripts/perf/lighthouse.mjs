#!/usr/bin/env node
/*
 * Repeatable Lighthouse measure of the key journeys (E0 baseline, E5 comparison). Mobile, simulated Slow 4G + CPU 4x
 * (Lighthouse's own mobile defaults), N runs per page, median kept.
 *
 *   node scripts/perf/lighthouse.mjs --base http://127.0.0.1:3000 --urls audit-out/urls.json --runs 3 --out audit-out/lh
 *   node scripts/perf/lighthouse.mjs ... --budgets scripts/perf/budgets.json   (exit 1 when a budget is exceeded)
 *
 * urls.json: { "<name>": { "path": "/x", "state": "<Playwright storageState file next to urls.json>" | null } }.
 * Sessions are sent as a Cookie header; they are test accounts of the LOCAL stack, never written to the repository.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    urls: { type: "string" },
    runs: { type: "string", default: "3" },
    out: { type: "string", default: "lh-out" },
    only: { type: "string" },
    budgets: { type: "string" },
  },
});
if (!values.base || !values.urls) throw new Error("--base and --urls are required");
const urls = JSON.parse(readFileSync(values.urls, "utf8"));
const runs = Number(values.runs);
mkdirSync(values.out, { recursive: true });

// A run that could not measure a metric (null) is left out; `runsMeasured` says how many runs a median rests on.
const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

function cookieHeader(stateFile, host) {
  if (!stateFile) return undefined;
  const state = JSON.parse(readFileSync(join(dirname(values.urls), stateFile), "utf8"));
  const cookies = state.cookies.filter((c) => host.endsWith(c.domain.replace(/^\./, "")));
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

const round = (x) => (typeof x === "number" ? Math.round(x) : null);

function summarize(lhr) {
  const a = lhr.audits;
  const items = a["resource-summary"]?.details?.items ?? [];
  const pick = (type) => items.find((i) => i.resourceType === type) ?? { transferSize: 0, requestCount: 0 };
  return {
    performance: Math.round((lhr.categories.performance?.score ?? 0) * 100),
    lcpMs: round(a["largest-contentful-paint"].numericValue),
    fcpMs: round(a["first-contentful-paint"].numericValue),
    tbtMs: round(a["total-blocking-time"].numericValue),
    cls:
      a["cumulative-layout-shift"].numericValue == null
        ? null
        : Math.round(a["cumulative-layout-shift"].numericValue * 1000) / 1000,
    ttfbMs: Math.round(a["server-response-time"]?.numericValue ?? 0),
    jsKb: Math.round(pick("script").transferSize / 102.4) / 10,
    totalKb: Math.round(pick("total").transferSize / 102.4) / 10,
    requests: pick("total").requestCount,
    finalUrl: lhr.finalDisplayedUrl,
  };
}

const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new", "--no-first-run"] });
const results = {};
try {
  for (const [name, spec] of Object.entries(urls)) {
    if (values.only && !values.only.split(",").includes(name)) continue;
    const url = new URL(spec.path, values.base).toString();
    const cookie = cookieHeader(spec.state, new URL(values.base).hostname);
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const res = await lighthouse(url, {
        port: chrome.port,
        output: "json",
        onlyCategories: ["performance"],
        extraHeaders: cookie ? { Cookie: cookie } : undefined,
        logLevel: "error",
      });
      samples.push(summarize(res.lhr));
      writeFileSync(join(values.out, `${name}-${i + 1}.json`), res.report);
    }
    const keys = ["performance", "lcpMs", "fcpMs", "tbtMs", "cls", "ttfbMs", "jsKb", "totalKb", "requests"];
    results[name] = Object.fromEntries(keys.map((k) => [k, median(samples.map((s) => s[k]))]));
    results[name].runsMeasured = samples.filter((x) => x.lcpMs !== null).length;
    results[name].clsMax = Math.max(...samples.map((x) => x.cls ?? 0));
    results[name].path = spec.path.replace(/[0-9a-f-]{36}/g, ":id");
    results[name].finalPath = new URL(samples[0].finalUrl).pathname.replace(/[0-9a-f-]{36}/g, ":id");
    console.info(name, JSON.stringify(results[name]));
  }
} finally {
  await chrome.kill();
}
writeFileSync(join(values.out, "summary.json"), JSON.stringify(results, null, 2));

if (values.budgets) {
  const budgets = JSON.parse(readFileSync(values.budgets, "utf8"));
  const failures = [];
  for (const [name, r] of Object.entries(results)) {
    for (const [metric, max] of Object.entries(budgets[name] ?? budgets["*"] ?? {})) {
      if (r[metric] > max) failures.push(`${name}: ${metric} ${r[metric]} > ${max}`);
    }
  }
  if (failures.length) {
    console.error(`Budgets exceeded:\n${failures.join("\n")}`);
    process.exit(1);
  }
}

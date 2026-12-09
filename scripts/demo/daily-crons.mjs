#!/usr/bin/env node
/**
 * Rewrites the schedules of vercel.json so that every cron runs once a day.
 * Why: the Vercel free plan (Hobby) refuses a cron that runs more than once a day, and the client demo
 * is hosted there. Used ONLY to build the `demo` branch (see .github/workflows/sync-demo.yml):
 * main keeps its real schedules.
 *
 *   node scripts/demo/daily-crons.mjs [vercel.json]
 *
 * Each job keeps its minute and gets its own hour from 03:00 UTC, so jobs do not start together.
 * Idempotent: running it twice gives the same file. Only the "schedule" strings change.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2] ?? "vercel.json";
let index = 0;
const next = readFileSync(file, "utf8").replace(/("schedule"\s*:\s*")([^"]+)(")/g, (_, open, schedule, close) => {
  const minute = schedule.trim().split(/\s+/)[0];
  const fixedMinute = /^\d{1,2}$/.test(minute) ? minute : "0";
  return `${open}${fixedMinute} ${3 + index++} * * *${close}`;
});
if (index > 21) {
  console.error("Too many crons to give each its own hour between 03:00 and 23:00 UTC.");
  process.exit(1);
}
writeFileSync(file, next);
console.info(`${index} cron(s) now run once a day.`);

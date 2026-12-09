import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The private signing key must never reach the repository or the browser bundle (P08, doc 09 §9.3).
 * Source-level checks here; the build output is searched by `scripts/check-bundle-secrets.sh` in CI.
 */
const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git", "playwright-report", "test-results"].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const sources = walk(join(root, "src")).filter(
  (f) => /\.(ts|tsx)$/.test(f) && !f.includes("__tests__") && !f.endsWith(".test.ts"),
);
const text = (file: string) => readFileSync(file, "utf8");
const rel = (file: string) => relative(root, file).replaceAll("\\", "/");

describe("the ticket private key stays on the server", () => {
  it("is read in one file only, and that file is server-only", () => {
    const readers = sources.filter((f) => text(f).includes("TICKET_SIGNING_KEY")).map(rel);
    expect(readers.sort()).toEqual(["src/lib/env.ts", "src/server/tickets/keys.ts"]);
    expect(text(join(root, "src/server/tickets/keys.ts"))).toContain('import "server-only"');
  });

  it("the signing function is called from the server keys file only", () => {
    const callers = sources
      .filter((f) => /signTicketToken\(/.test(text(f)) && !rel(f).endsWith("lib/crypto/ticket.ts"))
      .map(rel);
    expect(callers).toEqual(["src/server/tickets/keys.ts"]);
  });

  it("no client component imports the server ticket code or the environment reader", () => {
    const clients = sources.filter((f) => /^\s*["']use client["']/.test(text(f)));
    expect(clients.length).toBeGreaterThan(0);
    for (const file of clients) {
      expect(text(file), rel(file)).not.toMatch(/@\/server\/tickets|server\/tickets\/keys|serverEnv/);
    }
  });

  it("the example environment file carries no key value, and no 43-character key is committed", () => {
    const example = readFileSync(join(root, ".env.example"), "utf8");
    const line = example.split("\n").find((l) => l.startsWith("TICKET_SIGNING_KEY")) ?? "TICKET_SIGNING_KEY=";
    expect(line.split("=")[1]?.trim() ?? "").toBe("");
    const tracked = walk(root).filter(
      (f) => /\.(ts|tsx|md|json|ya?ml|sql|env\.example)$/.test(f) && !f.includes("pnpm-lock"),
    );
    for (const file of tracked) {
      expect(text(file), rel(file)).not.toMatch(/TICKET_SIGNING_KEY\s*[=:]\s*["']?[A-Za-z0-9_-]{43}\b/);
    }
  });
});

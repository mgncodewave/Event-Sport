import { describe, expect, it } from "vitest";
import { buildCsp, cspHeaderName, resolveCspMode, generateNonce, staticSecurityHeaders } from "@/lib/security-headers";

describe("security headers (doc 09 §7.2)", () => {
  it("generates a fresh, unpredictable nonce", () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(generateNonce()).not.toBe(a);
  });

  it("builds a strict CSP with nonce and strict-dynamic", () => {
    const csp = buildCsp("abc", { dev: false, supabaseUrl: "https://xyz.supabase.co" });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self' https://xyz.supabase.co wss://xyz.supabase.co");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("allows unsafe-eval only in development", () => {
    expect(buildCsp("n", { dev: true })).toContain("'unsafe-eval'");
  });

  it("opens Google Analytics hosts only when analytics is configured", () => {
    expect(buildCsp("n", { dev: false })).not.toContain("google");
    const csp = buildCsp("n", { dev: false, analytics: true });
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/www\.googletagmanager\.com/);
    expect(csp).not.toMatch(/script-src [^;]*google/);
  });

  it("names the header after the mode", () => {
    expect(cspHeaderName("report-only")).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName("enforce")).toBe("Content-Security-Policy");
  });

  it("enforces by default, except in development; an explicit value always wins", () => {
    expect(resolveCspMode(undefined, "production")).toBe("enforce");
    expect(resolveCspMode(undefined, "test")).toBe("enforce");
    expect(resolveCspMode(undefined, undefined)).toBe("enforce");
    expect(resolveCspMode(undefined, "development")).toBe("report-only");
    expect(resolveCspMode("report-only", "production")).toBe("report-only");
    expect(resolveCspMode("enforce", "development")).toBe("enforce");
    expect(resolveCspMode("nonsense", "production")).toBe("enforce");
  });

  it("sets HSTS only outside development and restricts permissions to the camera", () => {
    expect(staticSecurityHeaders({ dev: false })["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(staticSecurityHeaders({ dev: true })["Strict-Transport-Security"]).toBeUndefined();
    expect(staticSecurityHeaders({ dev: false })["Permissions-Policy"]).toBe(
      "camera=(self), microphone=(), geolocation=(), payment=()",
    );
  });
});

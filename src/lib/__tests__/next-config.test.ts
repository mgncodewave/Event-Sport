import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { shortPath } from "@/features/catalog/share";

describe("next.config redirects", () => {
  it("sends the short link of an event to its page with a temporary (307) redirect", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    const short = redirects.find((r) => r.source.startsWith("/e/"));
    expect(short).toBeDefined();
    expect(short?.permanent).toBe(false);
    expect(short?.destination).toBe("/evenements/:slug");
    // The path shared by the app matches the redirect source.
    const pattern = new RegExp(`^${short!.source.replace(":slug", "").replace(/^\/e\//, "/e/")}$`);
    expect(pattern.test(shortPath("tournoi-jeunes"))).toBe(true);
  });
});

import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/api/client";
import { fitWithin } from "../compress";
import { claimedType, MAX_ATTEMPTS, runUpload, type UploadClientDeps, type UploadState } from "../upload-client";

const file = new File([new Uint8Array(1000)], "carte.jpg", { type: "image/jpeg" });
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const offline = (): ApiResult<never> => ({
  ok: false,
  offline: true,
  error: { code: "ERREUR_INTERNE", message: "", action: "reessayer" },
});
const refused = (message: string, field?: string): ApiResult<never> => ({
  ok: false,
  error: { code: "VALIDATION", message, action: "corriger", ...(field ? { fields: { document: field } } : {}) },
});

function setup(overrides: Partial<UploadClientDeps> = {}) {
  const states: UploadState[] = [];
  const deps: UploadClientDeps = {
    compress: vi.fn(async (f: File) => f),
    post: vi.fn(async (path: string) =>
      path.endsWith("upload-url")
        ? ok({ documentId: "doc-1", path: "u/r/doc-1.part", token: "t" })
        : ok({ state: "done" }),
    ) as UploadClientDeps["post"],
    put: vi.fn(async () => ({ ok: true as const })),
    online: () => true,
    waitOnline: vi.fn(async () => {}),
    sleep: vi.fn(async () => {}),
    messages: { gaveUp: "abandon", generic: "générique", tooLarge: "trop gros", format: "format" },
    ...overrides,
  };
  const run = () => runUpload(deps, { registrationId: "reg-1", type: "identity", file }, (s) => states.push(s));
  return { deps, states, run };
}

describe("deposit from a phone", () => {
  it("shrinks, asks for an address, sends, lets the server check, and says so", async () => {
    const { states, run, deps } = setup();
    expect(await run()).toBe(true);
    expect(states.map((s) => s.step)).toEqual(["preparing", "sending", "sending", "checking", "done"]);
    expect(deps.post).toHaveBeenCalledWith("/api/documents/upload-url", {
      registrationId: "reg-1",
      type: "identity",
      contentType: "image/jpeg",
      size: 1000,
    });
    expect(deps.post).toHaveBeenCalledWith("/api/documents/finalize", { documentId: "doc-1" });
  });

  it("tries the upload again after a cut, with a pause between tries, and then goes through", async () => {
    const put = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValue({ ok: true });
    const { run, deps } = setup({ put });
    expect(await run()).toBe(true);
    expect(put).toHaveBeenCalledTimes(3);
    expect(deps.sleep).toHaveBeenCalledTimes(2);
  });

  it("gives up after a few tries and says the file can be sent again", async () => {
    const put = vi.fn(async () => ({ ok: false as const }));
    const { run, states } = setup({ put });
    expect(await run()).toBe(false);
    expect(put).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(states.at(-1)).toEqual({ step: "error", message: "abandon", retryable: true });
  });

  it("waits for the network instead of failing while the phone is offline", async () => {
    let online = false;
    const waitOnline = vi.fn(async () => {
      online = true;
    });
    const { run, states } = setup({ online: () => online, waitOnline });
    expect(await run()).toBe(true);
    expect(waitOnline).toHaveBeenCalled();
    expect(states.map((s) => s.step)).toContain("offline");
  });

  it("treats a file already stored by an earlier try as sent", async () => {
    const { run, deps } = setup({ put: vi.fn(async () => ({ ok: false as const, conflict: true })) });
    expect(await run()).toBe(true);
    expect(deps.put).toHaveBeenCalledTimes(1);
  });

  it("repeats a call of ours that did not reach the server", async () => {
    let calls = 0;
    const post = vi.fn(async (path: string) => {
      if (path.endsWith("upload-url"))
        return calls++ === 0 ? offline() : ok({ documentId: "doc-1", path: "p", token: "t" });
      return ok({ state: "done" });
    }) as UploadClientDeps["post"];
    const { run } = setup({ post });
    expect(await run()).toBe(true);
  });

  it("shows what the server said when it refuses the file, and does not invite to retry the same file", async () => {
    const post = vi.fn(async (path: string) =>
      path.endsWith("upload-url")
        ? ok({ documentId: "doc-1", path: "p", token: "t" })
        : refused("Ce type de fichier n’est pas accepté.", "format"),
    ) as UploadClientDeps["post"];
    const { run, states } = setup({ post });
    expect(await run()).toBe(false);
    expect(states.at(-1)).toEqual({
      step: "error",
      message: "Ce type de fichier n’est pas accepté.",
      retryable: false,
    });
  });

  it("lets a file that did not arrive be tried again", async () => {
    const post = vi.fn(async (path: string) =>
      path.endsWith("upload-url")
        ? ok({ documentId: "doc-1", path: "p", token: "t" })
        : refused("L’envoi n’est pas arrivé.", "incomplete_upload"),
    ) as UploadClientDeps["post"];
    const { run, states } = setup({ post });
    await run();
    expect(states.at(-1)).toMatchObject({ step: "error", retryable: true });
  });

  it("stops at once for a file that is still over 8 MiB after shrinking, without any call", async () => {
    const big = new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: "image/jpeg" });
    const { run, deps, states } = setup({ compress: vi.fn(async () => big) });
    expect(await run()).toBe(false);
    expect(deps.post).not.toHaveBeenCalled();
    expect(states.at(-1)).toMatchObject({ step: "error", message: "trop gros" });
  });

  it("shows the refusal of the database as it is worded for the parent, not a raw code", async () => {
    const post = vi.fn(async () =>
      refused("Cette inscription a atteint la limite de 10 fichiers."),
    ) as UploadClientDeps["post"];
    const { run, states } = setup({ post });
    await run();
    expect(states.at(-1)).toMatchObject({ message: "Cette inscription a atteint la limite de 10 fichiers." });
  });
});

describe("helpers", () => {
  it("shrinks into a square without enlarging", () => {
    expect(fitWithin(4000, 3000, 1800)).toEqual({ width: 1800, height: 1350 });
    expect(fitWithin(600, 400, 1800)).toEqual({ width: 600, height: 400 });
    expect(fitWithin(3000, 4000, 1800)).toEqual({ width: 1350, height: 1800 });
  });

  it("falls back on the extension when the phone gives no type", () => {
    expect(claimedType({ type: "", name: "scan.PDF" } as File)).toBe("application/pdf");
    expect(claimedType({ type: "", name: "x.png" } as File)).toBe("image/png");
    expect(claimedType({ type: "image/heic", name: "IMG_1.heic" } as File)).toBe("image/jpeg");
    expect(claimedType({ type: "image/webp", name: "x" } as File)).toBe("image/webp");
  });
});

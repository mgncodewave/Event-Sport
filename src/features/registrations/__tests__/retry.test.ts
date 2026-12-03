import { describe, expect, it, vi } from "vitest";
import { withRetry } from "../retry";

const noSleep = () => Promise.resolve();

describe("withRetry (lost network)", () => {
  it("returns the first answer without waiting", async () => {
    const call = vi.fn().mockResolvedValue("ok");
    expect(await withRetry(call, { sleep: noSleep })).toBe("ok");
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("sends the request again after a dropped connection and returns the answer", async () => {
    const call = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue("ok");
    const onRetry = vi.fn();
    expect(await withRetry(call, { sleep: noSleep, onRetry })).toBe("ok");
    expect(call).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith(1);
  });

  it("gives up after three attempts and surfaces the last error", async () => {
    const call = vi.fn().mockRejectedValue(new Error("down"));
    await expect(withRetry(call, { sleep: noSleep })).rejects.toThrow("down");
    expect(call).toHaveBeenCalledTimes(3);
  });

  it("waits longer before each new attempt", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const call = vi.fn().mockRejectedValue(new Error("down"));
    await expect(withRetry(call, { sleep, delaysMs: [100, 300], attempts: 3 })).rejects.toThrow();
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 300]);
  });

  it("does not retry an answer, even a refusal (it is returned as a value)", async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, code: "PLACE_INDISPONIBLE" });
    expect(await withRetry(call, { sleep: noSleep })).toEqual({ ok: false, code: "PLACE_INDISPONIBLE" });
    expect(call).toHaveBeenCalledTimes(1);
  });
});

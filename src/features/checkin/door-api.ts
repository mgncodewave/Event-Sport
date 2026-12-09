import { apiPost, type ApiResult } from "@/lib/api/client";
import type { ApiErrorBody } from "@/lib/errors";
import { measureOffset, type PostSync } from "./door";
import type { Manifest } from "./types";

/** Reason sent by the server when a phone or an account is cut off (`fields.reason`). */
export function reasonOf(error: ApiErrorBody): string | undefined {
  return error.fields?.reason;
}

export async function enrolOnServer(eventId: string, label: string): Promise<ApiResult<{ deviceId: string }>> {
  return apiPost("/api/checkin/appareils", { eventId, label });
}

export async function downloadManifest(
  deviceId: string,
): Promise<{ ok: true; manifest: Manifest; offsetMs: number } | { ok: false; offline?: boolean; reason?: string }> {
  const sentAt = Date.now();
  try {
    const response = await fetch(`/api/checkin/manifeste?appareil=${encodeURIComponent(deviceId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, reason: reasonOf((json ?? {}) as ApiErrorBody) ?? undefined };
    const manifest = json as Manifest;
    return { ok: true, manifest, offsetMs: measureOffset(manifest.server_time, sentAt, Date.now()) };
  } catch {
    return { ok: false, offline: true };
  }
}

export const postSync: PostSync = async (body) => {
  const answer = await apiPost<import("./types").SyncResponse>("/api/checkin/sync", {
    deviceId: body.deviceId,
    clockOffsetMs: body.clockOffsetMs,
    scans: body.scans,
  });
  if (answer.ok) return { ok: true, data: answer.data };
  return { ok: false, offline: answer.offline, reason: reasonOf(answer.error) };
};

import type { ApiErrorBody } from "@/lib/errors";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiErrorBody; offline?: boolean };

/** JSON POST to our own API. Network failures are reported as `offline` so the screen can say so calmly. */
export async function apiPost<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.ok) return { ok: true, data: json as T };
    return { ok: false, error: (json as ApiErrorBody) ?? { code: "ERREUR_INTERNE", message: "", action: null } };
  } catch {
    return { ok: false, offline: true, error: { code: "ERREUR_INTERNE", message: "", action: "reessayer" } };
  }
}

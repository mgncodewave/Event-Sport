import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { loadManifest } from "@/server/checkin/service";
import { z } from "zod";

/**
 * The list a door device checks against with no network (S21). Never cached: it holds names. The database checks that the
 * device is the caller's, not revoked, and that the account still holds its door role (T26); a decision at the door
 * only ever uses a copy of this list that the PIN-encrypted store keeps.
 */
export function GET(request: Request) {
  return route({ name: "checkin_manifest" }, async () => {
    const deviceId = z.uuid().safeParse(new URL(request.url).searchParams.get("appareil"));
    if (!deviceId.success) throw new AppError("VALIDATION");
    const context = await requireUser();
    return loadManifest(context.supabase, deviceId.data);
  })(request);
}

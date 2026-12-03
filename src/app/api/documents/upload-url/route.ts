import { uploadUrlSchema } from "@/features/documents/schemas";
import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { documentDeps } from "@/server/documents/context";
import { startUpload } from "@/server/documents/upload";

/**
 * Step 1 of a deposit (S11): reserves the file and returns an upload-only address that expires within minutes.
 * The checks (owner of the file, asked type, limits, 30 deposits an hour) are the database's.
 */
export const POST = route({ name: "documents_upload_url", body: uploadUrlSchema }, async ({ body }) => {
  const context = await requireUser();
  return startUpload(documentDeps(context), body);
});

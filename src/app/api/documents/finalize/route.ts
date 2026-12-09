import { finalizeSchema } from "@/features/documents/schemas";
import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { documentDeps } from "@/server/documents/context";
import { finalizeUpload } from "@/server/documents/upload";

/** Step 2 of a deposit: the server reads what arrived, checks it, rewrites it, and only then declares it (T13). */
export const POST = route({ name: "documents_finalize", body: finalizeSchema }, async ({ body }) => {
  const context = await requireUser();
  return finalizeUpload(documentDeps(context), body.documentId);
});

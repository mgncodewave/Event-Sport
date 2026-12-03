import "server-only";
import { serverEnv } from "@/lib/env";
import type { AuthContext } from "@/server/auth/guards";
import { documentsDb } from "./db";
import { documentScanProvider } from "./scan";
import { createDocumentStorage } from "./storage";
import { linkKey } from "./view-link";

/** The real dependencies of the flows, for one signed-in request. */
export function documentDeps(context: Pick<AuthContext, "supabase" | "userId">) {
  return {
    db: documentsDb(context.supabase),
    storage: createDocumentStorage(),
    scanner: documentScanProvider(),
    userId: context.userId,
  };
}

export function documentLinkKey(): Buffer {
  const env = serverEnv();
  return linkKey({
    DOCUMENT_LINK_SECRET: env.DOCUMENT_LINK_SECRET,
    SESSION_ACTIVITY_SECRET: env.SESSION_ACTIVITY_SECRET,
  });
}

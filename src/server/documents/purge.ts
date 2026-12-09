import { log } from "@/lib/log";
import type { DocumentsDb } from "./db";
import type { DocumentStorage } from "./storage";

export interface PurgeReport {
  due: number;
  deleted: number;
  failed: number;
  oldestDue: string | null;
  reportId: number | null;
  /** Entries of the consultation log older than 12 months, removed by the same run. */
  logPurged: number;
}

const BATCH = 200;
const MAX_BATCHES = 10;

/**
 * Removes the files whose time has come (30 days after the event, SEC-31) and tells the database which ones are
 * gone, so that the decision on a file stays but its bytes do not. Every run writes a report (T36), also an empty
 * one: a silent job is the one nobody notices has stopped. A file that could not be removed stays due, and the next
 * run tries again.
 */
export async function purgeDocuments(deps: { db: DocumentsDb; storage: DocumentStorage }): Promise<PurgeReport> {
  let due = 0;
  let deleted = 0;
  let failed = 0;
  let oldestDue: string | null = null;
  const stuck = new Set<string>();

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const listed = await deps.db.dueForDeletion(BATCH);
    if (listed.error) {
      log.error("documents_purge_list_failed", { reason: listed.error.code ?? "unknown" });
      throw new Error("documents_purge_list_failed");
    }
    const rows = (listed.data ?? []).filter((row) => !stuck.has(row.id));
    if (rows.length === 0) break;
    due += rows.length;
    oldestDue ??= rows[0]?.delete_after ?? null;

    const withObject = rows.filter((row) => row.storage_path);
    const removal = await deps.storage.remove(withObject.map((row) => row.storage_path as string));
    const failedPaths = new Set(removal.failed);
    const gone = rows.filter((row) => !row.storage_path || !failedPaths.has(row.storage_path));
    for (const row of rows) if (!gone.includes(row)) stuck.add(row.id);
    failed += rows.length - gone.length;

    if (gone.length > 0) {
      const marked = await deps.db.markDeleted(gone.map((row) => row.id));
      if (marked.error) {
        log.error("documents_purge_mark_failed", { reason: marked.error.code ?? "unknown" });
        failed += gone.length;
        for (const row of gone) stuck.add(row.id);
      } else {
        deleted += gone.length;
      }
    }
    if (rows.length < BATCH) break;
  }

  const recorded = await deps.db.recordPurge({ due, deleted, failed, oldestDue });
  const housekeeping = await deps.db.housekeeping();
  const report: PurgeReport = {
    due,
    deleted,
    failed,
    oldestDue,
    reportId: recorded.error ? null : recorded.data,
    logPurged: housekeeping.error ? 0 : (housekeeping.data ?? 0),
  };
  log.info("documents_purge", { due, deleted, failed });
  return report;
}

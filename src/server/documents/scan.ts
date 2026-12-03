import { log } from "@/lib/log";

/**
 * Hook for an antivirus engine (SEC-34). V1 ships with NO scanner: the interface is here so that one can be plugged
 * in without touching the flow, and the "noop" provider says so in the logs. Until then the protection is the other
 * measures: signature check, full re-encoding of images, rebuilt PDFs, private bucket, nothing executed server side.
 */
export interface ScanProvider {
  readonly name: string;
  scan(bytes: Uint8Array): Promise<{ clean: boolean }>;
}

let warned = false;

export const noopScanProvider: ScanProvider = {
  name: "noop",
  async scan() {
    if (!warned) {
      warned = true;
      log.warn("document_scan_noop", { note: "no antivirus engine is plugged in (SEC-34, V1)" });
    }
    return { clean: true };
  },
};

export function documentScanProvider(): ScanProvider {
  return noopScanProvider;
}

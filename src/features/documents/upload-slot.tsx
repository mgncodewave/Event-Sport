"use client";

import { AlertTriangle, Camera, CheckCircle2, Clock, FileUp, Loader2, Upload, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { Badge } from "@/components/ui/status-badge";
import { apiPost } from "@/lib/api/client";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sec_documents } from "@/messages/sections/documents";
import { compressImage } from "./compress";
import { DOCUMENT_BUCKET, DOCUMENT_MIME_TYPES, type DocumentType } from "./constants";
import { claimedType, runUpload, type UploadClientDeps, type UploadState } from "./upload-client";

const messages = { documents: sec_documents } as const;
const t = messages.documents;

export interface SlotView {
  type: DocumentType;
  status: "pending" | "approved" | "rejected" | null;
  rejectionCode: string | null;
  rejectionComment: string | null;
}

const browserDeps: UploadClientDeps = {
  compress: compressImage,
  post: apiPost,
  async put({ path, token, blob }) {
    const { error } = await createSupabaseBrowserClient()
      .storage.from(DOCUMENT_BUCKET)
      .uploadToSignedUrl(path, token, blob, { contentType: claimedType(blob) });
    if (!error) return { ok: true };
    return { ok: false, conflict: /already exists|duplicate|resource already/i.test(error.message) };
  },
  online: () => navigator.onLine,
  waitOnline: () =>
    new Promise<void>((resolve) => {
      const done = () => {
        window.removeEventListener("online", done);
        resolve();
      };
      window.addEventListener("online", done);
    }),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  messages: {
    gaveUp: t.progress.gaveUp,
    generic: t.errors.generic,
    tooLarge: t.refusals.too_large,
    format: t.refusals.format,
  },
};

const BUSY = new Set<UploadState["step"]>(["preparing", "sending", "offline", "checking"]);

function stateBadge(status: SlotView["status"], busy: boolean) {
  if (busy)
    return (
      <Badge tone="info" icon={Loader2}>
        {t.state.uploading}
      </Badge>
    );
  switch (status) {
    case "pending":
      return (
        <Badge tone="info" icon={Clock}>
          {t.state.pending}
        </Badge>
      );
    case "approved":
      return (
        <Badge tone="success" icon={CheckCircle2}>
          {t.state.approved}
        </Badge>
      );
    case "rejected":
      return (
        <Badge tone="danger" icon={AlertTriangle}>
          {t.state.rejected}
        </Badge>
      );
    default:
      return (
        <Badge tone="neutral" icon={Upload}>
          {t.state.missing}
        </Badge>
      );
  }
}

function progressText(state: UploadState): string {
  switch (state.step) {
    case "preparing":
      return t.progress.preparing;
    case "sending":
      return state.attempt > 1 ? t.progress.attempt(state.attempt, 4) : t.progress.sending;
    case "offline":
      return t.progress.offline;
    case "checking":
      return t.progress.checking;
    case "done":
      return t.progress.received;
    case "error":
      return state.message;
  }
}

/**
 * One asked paper (S11): take a photo or pick a file, see where it stands, send it again after a cut. The file is
 * held in memory only for the length of the deposit, never saved on the phone by us.
 */
export function DocumentSlot({ registrationId, slot }: { registrationId: string; slot: SlotView }) {
  const router = useRouter();
  const [state, setState] = useState<UploadState | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null); // kept in memory for a retry, never saved
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const busy = state !== null && BUSY.has(state.step);
  const approved = slot.status === "approved";

  async function send(file: File) {
    setLastFile(file);
    const received = await runUpload(browserDeps, { registrationId, type: slot.type, file }, setState);
    if (received) {
      setLastFile(null);
      router.refresh(); // the page reads the new state from the server
    }
  }

  const onPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be picked again after an error
    if (file) void send(file);
  };

  const headingId = `slot-${slot.type}`;
  const reason =
    slot.rejectionCode && slot.rejectionCode in t.reasons
      ? t.reasons[slot.rejectionCode as keyof typeof t.reasons]
      : null;
  const failed = state?.step === "error" ? state : null;

  return (
    <Card className="flex flex-col gap-4" data-testid={`slot-${slot.type}`} aria-labelledby={headingId} role="group">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 id={headingId} className="h-sub">
            {t.types[slot.type]}
          </h3>
          <p className="max-w-prose text-sm text-muted">{t.hints[slot.type]}</p>
        </div>
        <span data-testid={`slot-state-${slot.type}`}>{stateBadge(slot.status, busy)}</span>
      </div>

      {slot.status === "rejected" && !busy && (
        <div role="alert" className="rounded-xl border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
          <p className="font-bold">
            {t.reasonLabel} : {reason ?? t.reasons.other}
          </p>
          {slot.rejectionComment && <p className="mt-1 break-words">{slot.rejectionComment}</p>}
          <p className="mt-1">{t.redo}</p>
        </div>
      )}
      {approved && <p className="text-sm text-muted">{t.approvedNote}</p>}
      {slot.status === "pending" && !busy && <p className="text-sm text-muted">{t.pendingNote}</p>}

      <div role="status" aria-live="polite" className="min-h-6 text-sm">
        {state && (
          <p className={failed ? "font-medium text-danger" : "flex items-center gap-2 text-ink"}>
            {state.step === "offline" && <WifiOff aria-hidden className="size-4 shrink-0" />}
            {busy && state.step !== "offline" && <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />}
            {state.step === "done" && <CheckCircle2 aria-hidden className="size-4 shrink-0 text-green-ink" />}
            <span>{progressText(state)}</span>
          </p>
        )}
      </div>

      {!approved && (
        <div className="flex flex-wrap gap-3">
          <Button
            variant={slot.status === "pending" ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => camera.current?.click()}
          >
            <Camera aria-hidden className="size-5" />
            {t.actions.camera}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
            <FileUp aria-hidden className="size-5" />
            {slot.status === "pending" ? t.actions.replace : t.actions.pick}
          </Button>
          {failed?.retryable && lastFile && (
            <Button variant="ghost" disabled={busy} onClick={() => void send(lastFile)}>
              {t.actions.retry}
            </Button>
          )}
          {/* The two pickers: one asks the phone's camera, one the file chooser. Hidden, driven by the buttons above. */}
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            tabIndex={-1}
            aria-hidden
            data-testid={`camera-${slot.type}`}
            onChange={onPick}
          />
          <input
            ref={picker}
            type="file"
            accept={DOCUMENT_MIME_TYPES.join(",")}
            hidden
            tabIndex={-1}
            aria-hidden
            data-testid={`file-${slot.type}`}
            onChange={onPick}
          />
        </div>
      )}
    </Card>
  );
}

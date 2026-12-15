"use client";

import { AlertTriangle, CheckCircle2, Clock, Keyboard, ShieldAlert, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { FormField, Input, NativeSelect, Textarea } from "@/components/ui/form-field";
import { Card } from "@/components/ui/layout";
import { Badge } from "@/components/ui/status-badge";
import { formatCalendarDate, isCalendarDate } from "@/lib/dates";
import { sec_documents } from "@/messages/sections/documents";
import { REJECTION_CODES, type DocumentType, type RejectionCode } from "./constants";
import { decideDocument } from "./review-actions";
import { CHECKS_BY_TYPE, checklistDone, compareReadDate, type Check } from "./review-rules";
import type { ReviewDocument, ReviewFile } from "./review-types";
import { DocumentViewer, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./review-viewer";

const messages = { documents: sec_documents } as const;

const t = messages.documents.review;
const typeLabel = (type: DocumentType) => messages.documents.types[type];
const reasonOptions = [
  { value: "", label: t.decide.reasonPlaceholder },
  ...REJECTION_CODES.map((value) => ({ value, label: messages.documents.reasons[value] })),
];

type Outcome = { kind: "approved" | "rejected" | "validated" | "escalated"; message: string } | null;

/** Typing in a field must never trigger a shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function stateBadge(doc: ReviewDocument) {
  if (doc.status === "approved")
    return (
      <Badge tone="success" icon={CheckCircle2}>
        {t.doc.decided} : {messages.documents.state.approved}
      </Badge>
    );
  if (doc.status === "rejected")
    return (
      <Badge tone="danger" icon={XCircle}>
        {t.doc.decided} : {messages.documents.state.rejected}
      </Badge>
    );
  return (
    <Badge tone="info" icon={Clock}>
      {t.doc.pending}
    </Badge>
  );
}

/**
 * S14: the paper on one side, what was declared on the other, the checks, the decision. Everything the verifier
 * needs for one file stays on one screen; the shortcuts (+ − R 0 A X) keep the hands on the keyboard.
 */
export function ReviewWorkspace({
  file,
  queueHref,
  nextHref,
}: {
  file: ReviewFile;
  queueHref: string;
  nextHref: string | null;
}) {
  const [docs, setDocs] = useState<ReviewDocument[]>(file.documents);
  const [refusals, setRefusals] = useState(file.refusals);
  const pendingDocs = useMemo(() => docs.filter((doc) => doc.status === "pending"), [docs]);
  const [activeId, setActiveId] = useState<string | null>(
    () => (file.documents.find((doc) => doc.status === "pending") ?? file.documents[0])?.id ?? null,
  );
  const active = docs.find((doc) => doc.id === activeId) ?? null;

  const [checks, setChecks] = useState<Record<string, Set<Check>>>({});
  const [confirmGuardian, setConfirmGuardian] = useState(false);
  const [readDate, setReadDate] = useState("");
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<"" | RejectionCode>("");
  const [comment, setComment] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [escalatedAway, setEscalatedAway] = useState(false);
  const [busy, startDecision] = useTransition();
  const reasonRef = useRef<HTMLSelectElement>(null);
  const doneRef = useRef<HTMLAnchorElement>(null);

  const ticked = (id: string) => checks[id] ?? new Set<Check>();
  const activeDone = active ? checklistDone(active.type, ticked(active.id)) : false;
  const allDone = pendingDocs.length > 0 && pendingDocs.every((doc) => checklistDone(doc.type, ticked(doc.id)));
  const canDecide = Boolean(active && active.status === "pending") && !escalatedAway && !busy;
  const finished = pendingDocs.length === 0 || escalatedAway;

  const guardianOffer =
    active?.type === "identity" && file.participant.isMinor && file.guardian?.status === "pending_verification";

  const comparison = compareReadDate({
    read: readDate,
    declared: file.participant.birthDate,
    referenceDate: file.ageRule.referenceDate,
    calculation: file.ageRule.calculation,
    category: { ageMin: file.category.ageMin, ageMax: file.category.ageMax },
  });

  function select(id: string) {
    setActiveId(id);
    setZoom(1);
    setRotation(0);
    setRejecting(false);
    setFieldError(null);
    setFailure(null);
    setReadDate("");
    setConfirmGuardian(false);
  }

  function zoomBy(delta: number) {
    setZoom((value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((value + delta) * 100) / 100)));
  }
  const rotate = () => setRotation((value) => (value + 90) % 360);
  function reset() {
    setZoom(1);
    setRotation(0);
  }

  /** Sends one decision, then moves on: to the next paper to decide, or to the end-of-file panel. */
  function decide(
    doc: ReviewDocument,
    decision: "approve" | "reject",
    extra: { reason?: RejectionCode; comment?: string } = {},
  ) {
    return decideDocument({
      documentId: doc.id,
      decision,
      reasonCode: extra.reason,
      comment: extra.comment || undefined,
      confirmGuardian: decision === "approve" && doc.type === "identity" ? confirmGuardian : undefined,
    });
  }

  function afterDecision(
    updated: ReviewDocument[],
    answer: { registrationStatus: string; refusals: number; escalated: boolean },
    last: "approved" | "rejected",
  ) {
    setDocs(updated);
    setRefusals(answer.refusals);
    const remaining = updated.filter((doc) => doc.status === "pending");
    if (last === "rejected" && answer.escalated) {
      setEscalatedAway(true);
      setOutcome({ kind: "escalated", message: t.decide.escalated });
    } else if (answer.registrationStatus === "validated") {
      setOutcome({ kind: "validated", message: t.decide.fileValidated });
    } else {
      setOutcome({ kind: last, message: last === "approved" ? t.decide.approved : t.decide.rejected });
    }
    if (remaining.length > 0 && !(last === "rejected" && answer.escalated)) select(remaining[0].id);
  }

  function approve(all: boolean) {
    if (!active || !canDecide) return;
    const targets = all ? pendingDocs : [active];
    if (!(all ? allDone : activeDone)) {
      setFieldError(t.decide.checklistRequired);
      return;
    }
    setFieldError(null);
    setFailure(null);
    startDecision(async () => {
      let updated = docs;
      let answer: { registrationStatus: string; refusals: number; escalated: boolean } | null = null;
      for (const doc of targets) {
        const result = await decide(doc, "approve");
        if (!result.ok) {
          setDocs(updated);
          setFailure(result.message);
          return;
        }
        updated = updated.map((d) => (d.id === doc.id ? { ...d, status: "approved" as const } : d));
        answer = result;
      }
      if (answer) afterDecision(updated, answer, "approved");
    });
  }

  function reject(chosenReason?: RejectionCode) {
    if (!active || !canDecide) return;
    const code = chosenReason ?? (reason === "" ? undefined : reason);
    if (!code) {
      setFieldError(t.decide.reasonRequired);
      reasonRef.current?.focus();
      return;
    }
    setFieldError(null);
    setFailure(null);
    startDecision(async () => {
      const result = await decide(active, "reject", { reason: code, comment: comment.trim() });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      const updated = docs.map((d) =>
        d.id === active.id
          ? { ...d, status: "rejected" as const, rejectionCode: code, rejectionComment: comment.trim() || null }
          : d,
      );
      setRejecting(false);
      setReason("");
      setComment("");
      afterDecision(updated, result, "rejected");
    });
  }

  function toggle(check: Check, on: boolean) {
    if (!active) return;
    setChecks((current) => {
      const next = new Set(current[active.id] ?? []);
      if (on) next.add(check);
      else next.delete(check);
      return { ...current, [active.id]: next };
    });
    setFieldError(null);
  }

  // Shortcuts. Refs keep the handler current without re-binding on every keystroke.
  const handlers = useRef({ approve, reject, zoomBy, rotate, reset, rejecting });
  useEffect(() => {
    handlers.current = { approve, reject, zoomBy, rotate, reset, rejecting };
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) {
        // Escape leaves the field, so that the shortcuts work again without the mouse.
        if (event.key === "Escape" && event.target instanceof HTMLElement) event.target.blur();
        return;
      }
      const h = handlers.current;
      switch (event.key.toLowerCase()) {
        case "+":
        case "=":
          h.zoomBy(ZOOM_STEP);
          break;
        case "-":
          h.zoomBy(-ZOOM_STEP);
          break;
        case "r":
          h.rotate();
          break;
        case "0":
          h.reset();
          break;
        case "a":
          h.approve(false);
          break;
        case "x":
          setRejecting(true);
          setTimeout(() => reasonRef.current?.focus(), 0);
          break;
        default:
          return;
      }
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (finished && outcome) doneRef.current?.focus();
  }, [finished, outcome]);

  const mismatch = comparison.kind === "mismatch" ? comparison : null;

  return (
    <div className="@container flex flex-col gap-(--space-stack)" data-testid="review-workspace">
      {file.escalated && (
        <p role="note" className="flex items-start gap-2 rounded-xl bg-warning-bg p-3 font-medium text-warning">
          <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t.escalatedBanner}
        </p>
      )}

      <div className="grid grid-cols-1 gap-(--space-stack) @3xl:grid-cols-[minmax(0,1fr)_23rem] @3xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <ul aria-label={t.doc.listLabel} className="flex flex-wrap gap-2">
            {docs.map((doc) => (
              <li key={doc.id}>
                <button
                  type="button"
                  onClick={() => select(doc.id)}
                  aria-current={doc.id === activeId ? "true" : undefined}
                  data-testid={`doc-tab-${doc.type}`}
                  className={`flex min-h-11 flex-col items-start gap-1 rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold ${
                    doc.id === activeId
                      ? "border-forest bg-forest-bg text-ink"
                      : "border-line bg-surface text-ink hover:bg-paper"
                  }`}
                >
                  {typeLabel(doc.type)}
                  {stateBadge(doc)}
                </button>
              </li>
            ))}
          </ul>

          {active ? (
            <DocumentViewer
              key={active.id}
              documentId={active.id}
              contentType={active.contentType}
              label={typeLabel(active.type)}
              zoom={zoom}
              rotation={rotation}
              onZoom={zoomBy}
              onRotate={rotate}
              onReset={reset}
            />
          ) : (
            <Card>{t.doc.gone}</Card>
          )}
          <p className="flex items-start gap-2 text-sm text-muted">
            <Keyboard aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.viewer.keys}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="h-sub">{t.declared}</h2>
            <p className="text-sm text-muted">{t.declaredLead}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2" data-testid="declared">
              <dt className="text-muted">{t.fields.name}</dt>
              <dd className="font-bold">
                {file.participant.firstName} {file.participant.lastName}
              </dd>
              <dt className="text-muted">{t.fields.birthDate}</dt>
              <dd className="font-bold">
                {isCalendarDate(file.participant.birthDate)
                  ? formatCalendarDate(file.participant.birthDate)
                  : file.participant.birthDate}
              </dd>
              <dt className="text-muted">{t.fields.age}</dt>
              <dd>
                {t.yearsOld(file.participant.ageAtReference)}{" "}
                <span className="text-muted">({file.participant.isMinor ? t.minor : t.adult})</span>
              </dd>
              <dt className="text-muted">{t.fields.category}</dt>
              <dd>{file.category.label}</dd>
              {file.participant.isMinor && (
                <>
                  <dt className="text-muted">{t.fields.guardian}</dt>
                  <dd>
                    {file.guardian ? (
                      <>
                        {file.guardian.name}
                        <span className="block text-sm text-muted">
                          {t.relationship[file.guardian.relationship as keyof typeof t.relationship] ??
                            file.guardian.relationship}
                          {" · "}
                          {t.fields.status} :{" "}
                          {t.guardianStatus[file.guardian.status as keyof typeof t.guardianStatus] ??
                            file.guardian.status}
                        </span>
                      </>
                    ) : (
                      t.noGuardian
                    )}
                  </dd>
                </>
              )}
              <dt className="text-muted">{t.columns.refusals}</dt>
              <dd>{t.refusalsCount(refusals)}</dd>
            </dl>
          </Card>

          {!finished && active && active.status === "pending" && (
            <Card className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-1">
                <legend className="h-sub mb-2">{t.checklist.title}</legend>
                {CHECKS_BY_TYPE[active.type].map((check) => (
                  <Checkbox
                    key={`${active.id}-${check}`}
                    label={t.checklist[check]}
                    checked={ticked(active.id).has(check)}
                    onCheckedChange={(value) => toggle(check, value === true)}
                    disabled={busy}
                  />
                ))}
                {guardianOffer && file.guardian && (
                  <Checkbox
                    label={t.checklist.guardian(file.guardian.name)}
                    description={t.checklist.guardianHint}
                    checked={confirmGuardian}
                    onCheckedChange={(value) => setConfirmGuardian(value === true)}
                    disabled={busy}
                  />
                )}
              </fieldset>

              {rejecting ? (
                <div className="flex flex-col gap-3" data-testid="reject-form">
                  <FormField
                    label={t.decide.reasonLabel}
                    required
                    error={fieldError === t.decide.reasonRequired ? fieldError : undefined}
                  >
                    {(p) => (
                      <NativeSelect
                        {...p}
                        ref={reasonRef}
                        options={reasonOptions}
                        value={reason}
                        onChange={(event) => setReason(event.target.value as "" | RejectionCode)}
                        disabled={busy}
                        data-testid="reject-reason"
                      />
                    )}
                  </FormField>
                  <FormField label={t.decide.commentLabel} hint={t.decide.commentHint}>
                    {(p) => (
                      <Textarea
                        {...p}
                        maxLength={300}
                        rows={3}
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                        disabled={busy}
                        data-testid="reject-comment"
                      />
                    )}
                  </FormField>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="danger" loading={busy} onClick={() => reject()} data-testid="reject-confirm">
                      {t.decide.confirmReject}
                    </Button>
                    <Button variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>
                      {t.decide.cancelReject}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <Button loading={busy} onClick={() => approve(false)} data-testid="approve">
                    {t.decide.approve}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    data-testid="reject"
                    onClick={() => {
                      setRejecting(true);
                      setTimeout(() => reasonRef.current?.focus(), 0);
                    }}
                  >
                    {t.decide.reject}
                  </Button>
                  {pendingDocs.length > 1 && (
                    <Button
                      variant="ghost"
                      disabled={busy || !allDone}
                      onClick={() => approve(true)}
                      data-testid="approve-all"
                    >
                      {t.decide.approveAll(pendingDocs.length)}
                    </Button>
                  )}
                </div>
              )}
              {fieldError && fieldError !== t.decide.reasonRequired && (
                <p role="alert" className="text-sm font-medium text-danger">
                  {fieldError}
                </p>
              )}
            </Card>
          )}

          {active && CHECKS_BY_TYPE[active.type].includes("birth") && (
            <Card className="flex flex-col gap-3">
              <h2 className="h-sub">{t.compare.title}</h2>
              <FormField label={t.compare.readDate} hint={t.compare.readDateHint}>
                {(p) => (
                  <Input {...p} type="date" value={readDate} onChange={(event) => setReadDate(event.target.value)} />
                )}
              </FormField>
              <div role="status" aria-live="polite" className="text-sm">
                {comparison.kind === "match" && (
                  <p className="flex items-center gap-2 font-medium text-green-ink">
                    <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                    {t.compare.match}
                  </p>
                )}
                {mismatch && (
                  <div className="flex flex-col gap-2 rounded-xl border border-danger/30 bg-danger-bg p-3 text-danger">
                    <p className="flex items-start gap-2 font-medium">
                      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                      {t.compare.mismatch(
                        isCalendarDate(readDate) ? formatCalendarDate(readDate) : readDate,
                        isCalendarDate(file.participant.birthDate)
                          ? formatCalendarDate(file.participant.birthDate)
                          : file.participant.birthDate,
                      )}
                    </p>
                    {mismatch.outOfCategory && mismatch.ageAtReference !== null && (
                      <p>{t.compare.outOfCategory(mismatch.ageAtReference, file.category.label)}</p>
                    )}
                    {canDecide && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="self-start"
                        onClick={() => reject("birth_date_mismatch")}
                      >
                        {t.compare.refuseForDate}
                      </Button>
                    )}
                  </div>
                )}
                {comparison.kind === "invalid" && <p className="text-danger">{t.compare.invalid}</p>}
              </div>
            </Card>
          )}

          <div role="status" aria-live="polite">
            {failure && (
              <p role="alert" className="rounded-xl bg-danger-bg p-3 font-medium text-danger">
                {failure}
              </p>
            )}
            {outcome && !failure && (
              <p
                className={`flex items-start gap-2 rounded-xl p-3 font-medium ${
                  outcome.kind === "rejected" || outcome.kind === "escalated"
                    ? "bg-warning-bg text-warning"
                    : "bg-green-bg text-green-ink"
                }`}
                data-testid="outcome"
              >
                <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0" />
                {outcome.message}
              </p>
            )}
          </div>

          {finished && (
            <Card className="flex flex-col gap-3" data-testid="file-done">
              {nextHref ? (
                <Button asChild>
                  <Link href={nextHref} ref={doneRef} data-testid="next-file">
                    {t.decide.next}
                  </Link>
                </Button>
              ) : (
                <p className="font-medium">{t.decide.queueEmpty}</p>
              )}
              <Button asChild variant={nextHref ? "ghost" : "secondary"}>
                <Link href={queueHref} ref={nextHref ? undefined : doneRef}>
                  {t.backToQueue}
                </Link>
              </Button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

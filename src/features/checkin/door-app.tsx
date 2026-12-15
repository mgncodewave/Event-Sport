"use client";

import { Lock, ScanLine, Search, Activity, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { cn } from "@/lib/cn";
import { sec_door } from "@/messages/sections/door";
import {
  AUTO_LOCK_MS,
  endSession,
  enrol,
  installManifest,
  scanToken,
  syncQueue,
  unlock,
  unlockWithoutList,
  type DoorSession,
  type ScanOutcome,
} from "./door";
import { downloadManifest, enrolOnServer, postSync } from "./door-api";
import { prepareDoorOffline } from "./offline";
import { ResultOverlay } from "./result-overlay";
import { ScanScreen } from "./scan-screen";
import { SearchScreen } from "./search-screen";
import { StatusScreen } from "./status-screen";
import { signal } from "./feedback";
import * as store from "./store";
import type { DeviceMeta } from "./store";

const messages = { door: sec_door } as const;

const t = messages.door;

type Phase =
  | { name: "loading" }
  | { name: "enrol"; error?: string; signIn?: boolean; eventMismatch?: string }
  | { name: "locked"; error?: string; wiped?: boolean }
  | { name: "need_list"; key: CryptoKey; error?: string }
  | { name: "ready"; session: DoorSession }
  | { name: "revoked"; reason: "device_revoked" | "role_expired" | "device_unknown" };

type Tab = "scan" | "search" | "status";

function PinInput({
  label,
  value,
  onChange,
  hint,
  error,
  name,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string;
  name: string;
}) {
  return (
    <FormField label={label} hint={hint} error={error} required>
      {(p) => (
        <Input
          {...p}
          name={name}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
          className="text-center text-2xl tracking-[0.4em]"
        />
      )}
    </FormField>
  );
}

function EnrolForm({
  onSubmit,
  error,
  busy,
  signInHref,
}: {
  onSubmit: (v: { gate: string; label: string; pin: string }) => void;
  error?: string;
  busy: boolean;
  signInHref?: string;
}) {
  const [gate, setGate] = useState("A");
  const [label, setLabel] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [local, setLocal] = useState<string | undefined>();
  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!/^\d{4,8}$/.test(pin)) return setLocal(t.enrol.pinFormat);
        if (pin !== again) return setLocal(t.enrol.pinMismatch);
        setLocal(undefined);
        onSubmit({ gate: gate.trim() || "A", label: label.trim() || "Téléphone", pin });
      }}
    >
      <h2 className="h-sub">{t.enrol.title}</h2>
      <p>{t.enrol.lead}</p>
      <FormField label={t.enrol.gate} hint={t.enrol.gateHint} required>
        {(p) => <Input {...p} value={gate} onChange={(e) => setGate(e.target.value)} maxLength={40} name="gate" />}
      </FormField>
      <FormField label={t.enrol.label} hint={t.enrol.labelHint} required>
        {(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} name="label" />}
      </FormField>
      <PinInput label={t.enrol.pin} hint={t.enrol.pinHint} value={pin} onChange={setPin} name="pin" />
      <PinInput label={t.enrol.pinConfirm} value={again} onChange={setAgain} error={local} name="pin-confirm" />
      {error && (
        <p role="alert" className="font-semibold text-danger">
          {error}{" "}
          {signInHref && (
            <a className="underline" href={signInHref}>
              {t.enrol.signInLink}
            </a>
          )}
        </p>
      )}
      <Button type="submit" size="lg" block loading={busy}>
        {t.enrol.submit}
      </Button>
    </form>
  );
}

/**
 * The door application (S21, S22). One phone, one event. The list of tickets lives in IndexedDB, sealed with the PIN; the key
 * exists only in this component's memory and is dropped after a minute without touch. Every decision is local: the network
 * only feeds the list and carries the passes back.
 */
export function DoorApp({ eventId, eventName }: { eventId: string; eventName: string }) {
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [tab, setTab] = useState<Tab>("scan");
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [conflicts, setConflicts] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [result, setResult] = useState<ScanOutcome | null>(null);
  const [, setTick] = useState(0);
  const [pin, setPin] = useState("");
  const session = phase.name === "ready" ? phase.session : null;
  const sessionRef = useRef<DoorSession | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  });
  const bump = useCallback(() => setTick((n) => n + 1), []);

  const goReadyFrom = useCallback((next: DoorSession) => {
    setPhase({ name: "ready", session: next });
    setSessionId((current) => current || next.manifest.sessions[0]?.id || "");
  }, []);

  const lock = useCallback((wiped = false) => {
    sessionRef.current = null;
    setResult(null);
    setPin("");
    setPhase({ name: "locked", wiped });
  }, []);

  const cutOff = useCallback(async (reason: "device_revoked" | "role_expired" | "device_unknown") => {
    await store.wipeSecrets();
    sessionRef.current = null;
    setPhase({ name: "revoked", reason });
  }, []);

  // First look at what the phone holds.
  useEffect(() => {
    let alive = true;
    (async () => {
      const meta: DeviceMeta | null = await store.readMeta().catch(() => null);
      if (!alive) return;
      void prepareDoorOffline(eventId);
      if (!meta) return setPhase({ name: "enrol" });
      if (meta.eventId !== eventId) {
        const left = await store.listScans();
        return setPhase(left.length > 0 ? { name: "enrol", eventMismatch: meta.eventId } : { name: "enrol" });
      }
      setPhase(meta.verifier ? { name: "locked" } : { name: "locked", wiped: true });
    })();
    return () => {
      alive = false;
    };
  }, [eventId]);

  // Network state.
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Auto-lock: a minute without touching the screen.
  useEffect(() => {
    if (!session) return;
    let timer = window.setTimeout(() => lock(), AUTO_LOCK_MS);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => lock(), AUTO_LOCK_MS);
    };
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, reset, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, reset);
    };
  }, [session, lock]);

  const sync = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || syncing || !navigator.onLine) return;
    setSyncing(true);
    const state = await syncQueue(current, postSync);
    setSyncing(false);
    if (state.status === "revoked") return void cutOff(state.reason);
    if (state.status === "done") {
      setConflicts((n) => n + state.conflicts);
      if (state.sent > 0) setNotice(t.status.synced);
    }
    bump();
  }, [syncing, cutOff, bump]);

  const refreshList = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || !navigator.onLine) return;
    const answer = await downloadManifest(current.meta.deviceId);
    if (!answer.ok) {
      if (
        answer.reason === "device_revoked" ||
        answer.reason === "role_expired" ||
        answer.reason === "device_unknown"
      ) {
        await cutOff(answer.reason);
      }
      return;
    }
    const next = await installManifest(current.key, answer.manifest, answer.offsetMs);
    sessionRef.current = next;
    setPhase({ name: "ready", session: next });
  }, [cutOff]);

  // Send the passes as soon as the network allows, and every 30 s; refresh the list every 5 minutes.
  useEffect(() => {
    if (!session || !online) return;
    void sync();
    const every = window.setInterval(() => void sync(), 30_000);
    const refresh = window.setInterval(() => void refreshList(), 300_000);
    return () => {
      window.clearInterval(every);
      window.clearInterval(refresh);
    };
    // The session object is stable until the list is refreshed; `sync` and `refreshList` read it through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.meta.deviceId, online]);

  const handleToken = useCallback(
    async (token: string) => {
      const current = sessionRef.current;
      if (!current || busy) return;
      setBusy(true);
      const outcome = await scanToken(
        current,
        token,
        sessionId || current.manifest.sessions[0]?.id || "",
        current.meta.gate,
      );
      signal(outcome.verdict.verdict === "accepted" ? "ok" : "ko");
      setResult(outcome);
      setBusy(false);
      bump();
      if (navigator.onLine) window.setTimeout(() => void sync(), 800);
    },
    [busy, sessionId, bump, sync],
  );

  const doEnrol = async (v: { gate: string; label: string; pin: string }) => {
    setBusy(true);
    const created = await enrolOnServer(eventId, v.label);
    if (!created.ok) {
      setBusy(false);
      const error = created.offline
        ? t.enrol.needNetwork
        : created.error.code === "NON_AUTHENTIFIE"
          ? t.enrol.signIn
          : t.enrol.forbidden;
      return setPhase({ name: "enrol", error, signIn: created.error.code === "NON_AUTHENTIFIE" });
    }
    await enrol({ deviceId: created.data.deviceId, eventId, eventName, label: v.label, gate: v.gate, pin: v.pin });
    const key = await unlockWithoutList(v.pin);
    if (!key) {
      setBusy(false);
      return setPhase({ name: "enrol", error: t.enrol.forbidden });
    }
    const list = await downloadManifest(created.data.deviceId);
    setBusy(false);
    if (!list.ok) return setPhase({ name: "need_list", key, error: list.offline ? t.needList.offline : undefined });
    goReadyFrom(await installManifest(key, list.manifest, list.offsetMs));
  };

  const doUnlock = async () => {
    setBusy(true);
    const answer = await unlock(pin);
    setBusy(false);
    setPin("");
    if (answer.status === "ok") {
      goReadyFrom(answer.session);
      if (navigator.onLine)
        void downloadManifest(answer.session.meta.deviceId).then(async (list) => {
          if (list.ok) {
            const next = await installManifest(answer.session.key, list.manifest, list.offsetMs);
            sessionRef.current = next;
            setPhase({ name: "ready", session: next });
          } else if (
            list.reason === "device_revoked" ||
            list.reason === "role_expired" ||
            list.reason === "device_unknown"
          ) {
            await cutOff(list.reason);
          }
        });
    } else if (answer.status === "wrong") setPhase({ name: "locked", error: t.lock.wrong(answer.remaining) });
    else if (answer.status === "wiped") setPhase({ name: "locked", wiped: true });
    else if (answer.status === "expired") setPhase({ name: "revoked", reason: "role_expired" });
    else if (answer.status === "no_list") {
      const key = await unlockWithoutList(pin);
      if (key) setPhase({ name: "need_list", key });
    } else setPhase({ name: "enrol" });
  };

  const body = (() => {
    switch (phase.name) {
      case "loading":
        return <p role="status">{t.loading}</p>;
      case "enrol":
        return phase.eventMismatch ? (
          <p role="alert">
            {t.status.endKept(1)}{" "}
            <a className="underline" href={`/accueil/${phase.eventMismatch}`}>
              {t.pickEvent.open}
            </a>
          </p>
        ) : (
          <EnrolForm
            onSubmit={doEnrol}
            error={phase.error}
            busy={busy}
            signInHref={phase.signIn ? `/connexion?suite=${encodeURIComponent(`/accueil/${eventId}`)}` : undefined}
          />
        );
      case "locked":
        return phase.wiped ? (
          <div className="flex flex-col gap-4">
            <h2 className="h-sub">{t.lock.title}</h2>
            <p role="alert">{t.lock.wiped}</p>
            <Button size="lg" block onClick={() => setPhase({ name: "enrol" })}>
              {t.lock.reset}
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void doUnlock();
            }}
          >
            <h2 className="h-sub">{t.lock.title}</h2>
            <p>{t.lock.lead}</p>
            <PinInput label={t.lock.pin} value={pin} onChange={setPin} error={phase.error} name="pin" />
            <Button type="submit" size="lg" block loading={busy} disabled={pin.length < 4}>
              {t.lock.submit}
            </Button>
            <p className="text-sm text-muted">{t.lock.auto}</p>
          </form>
        );
      case "need_list":
        return (
          <div className="flex flex-col gap-4">
            <h2 className="h-sub">{t.needList.title}</h2>
            <p>{t.needList.lead}</p>
            {phase.error && <p role="alert">{phase.error}</p>}
            <Button
              size="lg"
              block
              loading={busy}
              onClick={async () => {
                const meta = await store.readMeta();
                if (!meta) return;
                setBusy(true);
                const list = await downloadManifest(meta.deviceId);
                setBusy(false);
                if (!list.ok) {
                  if (
                    list.reason === "device_revoked" ||
                    list.reason === "role_expired" ||
                    list.reason === "device_unknown"
                  )
                    return void cutOff(list.reason);
                  return setPhase({ name: "need_list", key: phase.key, error: t.needList.offline });
                }
                goReadyFrom(await installManifest(phase.key, list.manifest, list.offsetMs));
              }}
            >
              {t.needList.action}
            </Button>
          </div>
        );
      case "revoked":
        return (
          <div className="flex flex-col gap-4" role="alert">
            <h2 className="h-sub">{t.revoked.title}</h2>
            <p>{t.revoked[phase.reason]}</p>
            <p>{t.revoked.lead}</p>
            <Button size="lg" block onClick={() => setPhase({ name: "locked", wiped: true })}>
              {t.revoked.again}
            </Button>
          </div>
        );
      case "ready": {
        const current = phase.session;
        if (tab === "search") {
          return (
            <SearchScreen
              session={current}
              gate={current.meta.gate}
              online={online}
              onChanged={() => {
                bump();
                if (navigator.onLine) void sync();
              }}
            />
          );
        }
        if (tab === "status") {
          return (
            <StatusScreen
              session={current}
              online={online}
              syncing={syncing}
              conflicts={conflicts}
              notice={notice}
              onSync={() => void sync()}
              onRefresh={() => void refreshList()}
              onLock={() => lock()}
              onEnd={async () => {
                if (!window.confirm(t.status.endConfirm)) return;
                const kept = await endSession();
                sessionRef.current = null;
                setNotice(kept.keptScans > 0 ? t.status.endKept(kept.keptScans) : null);
                setPhase({ name: "enrol" });
              }}
            />
          );
        }
        return (
          <ScanScreen
            sessions={current.manifest.sessions}
            sessionId={sessionId || current.manifest.sessions[0]?.id || ""}
            onSession={setSessionId}
            onToken={(token) => void handleToken(token)}
            busy={busy || result !== null}
          />
        );
      }
    }
  })();

  const tabs: { id: Tab; label: string; Icon: typeof ScanLine }[] = [
    { id: "scan", label: t.tabs.scan, Icon: ScanLine },
    { id: "search", label: t.tabs.search, Icon: Search },
    { id: "status", label: t.tabs.status, Icon: Activity },
  ];

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-1rem)] w-full max-w-xl flex-col" data-testid="door-app">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="font-display text-lg font-extrabold">{session?.manifest.event_name ?? eventName}</p>
        <p className="flex items-center gap-1.5 text-sm font-semibold" role="status" data-testid="net-state">
          {!online && <WifiOff aria-hidden className="size-4" />}
          {online ? t.status.online : t.status.offline}
          {session && session.pending > 0 && <span> · {t.status.pending(session.pending)}</span>}
        </p>
        {session && (
          <button
            type="button"
            onClick={() => lock()}
            className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-ink"
            aria-label={t.status.lock}
          >
            <Lock aria-hidden className="size-5" />
          </button>
        )}
      </header>
      <div className={cn("flex-1 px-4 pb-28", phase.name === "ready" ? "pt-2" : "pt-6")}>{body}</div>
      {session && (
        <nav
          aria-label={t.tabs.label}
          className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <ul className="mx-auto grid max-w-xl grid-cols-3 gap-2">
            {tabs.map(({ id, label, Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => setTab(id)}
                  className={cn(
                    "press flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl text-base font-bold",
                    tab === id ? "bg-ink text-paper" : "bg-neutral-bg text-ink",
                  )}
                >
                  <Icon aria-hidden className="size-6" />
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {result && (
        <ResultOverlay
          verdict={result.verdict}
          ms={result.ms}
          onClose={() => setResult(null)}
          onSearch={() => {
            setResult(null);
            setTab("search");
          }}
        />
      )}
    </div>
  );
}

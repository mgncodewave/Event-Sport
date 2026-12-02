"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult } from "./types";

export type SaveState = "idle" | "saving" | "saved" | "invalid" | "error";

/** Row ids come from the database and never count as an edit (a save that only adds ids is not "dirty"). */
const signature = (value: unknown) => JSON.stringify(value, (key, v) => (key === "id" ? undefined : v));

interface Options<T, R> {
  value: T;
  /** Client-side check (same Zod schema as the server). Returns field errors, or null when valid. */
  validate: (value: T) => Record<string, string> | null;
  save: (value: T) => Promise<ActionResult<R>>;
  /** Called with the server answer and the exact value that was sent (to attach new row ids). */
  onSaved?: (data: R, sent: T) => void;
  delay?: number;
}

/**
 * Draft autosave (S20): saves {delay} ms after the last change, one request at a time, never loses an edit
 * made while a save is in flight, and never sends a value the schema refuses.
 */
export function useAutosave<T, R>({ value, validate, save, onSaved, delay = 1200 }: Options<T, R>) {
  const [state, setState] = useState<SaveState>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | undefined>();
  const [savedSignature, setSavedSignature] = useState(() => signature(value));

  // Refs are only written in effects: the async save reads the latest value without re-creating `run`.
  const latest = useRef(value);
  const callbacks = useRef({ validate, save, onSaved });
  const saved = useRef(savedSignature);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    latest.current = value;
    callbacks.current = { validate, save, onSaved };
  });

  const run = useCallback(async (): Promise<boolean> => {
    for (;;) {
      if (inFlight.current) {
        await inFlight.current; // a save is running: wait, then check again whether something changed
        continue;
      }
      const sent = latest.current;
      const sentSignature = signature(sent);
      if (sentSignature === saved.current) return true;

      const invalid = callbacks.current.validate(sent);
      if (invalid) {
        setErrors(invalid);
        setState("invalid");
        return false;
      }
      setErrors({});
      setState("saving");
      const task = (async () => {
        try {
          const result = await callbacks.current.save(sent);
          if (result.ok) {
            saved.current = sentSignature;
            setSavedSignature(sentSignature);
            callbacks.current.onSaved?.(result.data, sent);
            setFailure(undefined);
            setState(signature(latest.current) === sentSignature ? "saved" : "saving");
            return true;
          }
          if (result.code === "validation") {
            setErrors(result.fields ?? {});
            setState("invalid");
          } else {
            setFailure(result.message);
            setState("error");
          }
          return false;
        } catch {
          setState("error");
          return false;
        } finally {
          inFlight.current = null;
        }
      })();
      inFlight.current = task;
      if (!(await task)) return false;
      // An edit made during the request is saved by the next turn of the loop.
    }
  }, []);

  const current = signature(value);
  useEffect(() => {
    if (current === saved.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), delay);
    return () => clearTimeout(timer.current);
  }, [current, delay, run]);

  /** Saves now (before changing step). Resolves true when everything is stored. */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    return run();
  }, [run]);

  const dirty = current !== savedSignature || state === "saving";
  return { state, errors, failure, flush, dirty };
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect } from "@/components/ui/form-field";
import { sec_door } from "@/messages/sections/door";
import { CameraScanner } from "./camera";
import type { ManifestSession } from "./types";

const messages = { door: sec_door } as const;

const t = messages.door;

/** S21: camera on top, manual entry under it (also where an external reader types), the season picker at the thumb. */
export function ScanScreen({
  sessions,
  sessionId,
  onSession,
  onToken,
  busy,
}: {
  sessions: ManifestSession[];
  sessionId: string;
  onSession: (id: string) => void;
  onToken: (token: string) => void;
  busy: boolean;
}) {
  const [manual, setManual] = useState("");
  return (
    <div className="flex flex-col gap-5">
      <FormField label={t.sessionLabel} required>
        {(p) => (
          <NativeSelect
            {...p}
            value={sessionId}
            onChange={(e) => onSession(e.target.value)}
            options={sessions.map((s) => ({ value: s.id, label: s.name }))}
          />
        )}
      </FormField>
      <CameraScanner onToken={onToken} paused={busy} />
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (manual.trim()) {
            onToken(manual.trim());
            setManual("");
          }
        }}
      >
        <FormField label={t.scan.manual} hint={t.scan.manualHint}>
          {(p) => (
            <Input
              {...p}
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="text"
              name="token"
            />
          )}
        </FormField>
        <Button type="submit" variant="secondary" size="lg" block disabled={!manual.trim()}>
          {t.scan.manualSubmit}
        </Button>
      </form>
    </div>
  );
}

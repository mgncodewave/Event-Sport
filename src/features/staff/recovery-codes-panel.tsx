"use client";

import { Button } from "@/components/ui/button";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

const t = messages.staff;

/** Shows recovery codes once (doc 09 §6.2), with print support. */
export function RecoveryCodesPanel({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <section aria-labelledby="codes-title" className="flex flex-col gap-4">
      <h2 id="codes-title" className="h-sub">
        {t.codesTitle}
      </h2>
      <p>{t.codesLead}</p>
      <ol className="grid grid-cols-2 gap-2 rounded-field bg-paper p-4 font-mono text-lg" data-testid="recovery-codes">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button variant="secondary" onClick={() => window.print()}>
          {t.codesPrint}
        </Button>
        <Button onClick={onDone}>{t.codesDone}</Button>
      </div>
    </section>
  );
}

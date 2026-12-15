import Link from "next/link";
import { sec_events } from "@/messages/sections/events";
import type { ActionResult } from "./types";

const messages = { events: sec_events } as const;

const t = messages.events.detail;

/** Answer of a server action: success text, or the failure with what blocks and the way out. */
export function TaskMessage({
  result,
  success,
  reauthNext,
}: {
  result: ActionResult<unknown> | null;
  success?: string;
  /** Page to come back to after a fresh sign-in (critical actions need a recent authentication). */
  reauthNext?: string;
}) {
  if (!result) return null;
  if (result.ok) {
    return success ? (
      <p role="status" className="font-medium text-green-ink">
        {success}
      </p>
    ) : null;
  }
  return (
    <div role="alert" className="flex flex-col gap-1 font-medium text-danger">
      <p>{result.message}</p>
      {result.blockers && result.blockers.length > 0 && (
        <ul className="list-disc pl-5">
          {result.blockers.map((blocker) => (
            <li key={blocker}>{t.blockers[blocker as keyof typeof t.blockers] ?? blocker}</li>
          ))}
        </ul>
      )}
      {result.code === "reauth" && reauthNext && (
        <Link
          href={`/staff/connexion?raison=second_facteur&suite=${encodeURIComponent(reauthNext)}`}
          className="self-start text-forest underline"
        >
          {t.reauthLink}
        </Link>
      )}
    </div>
  );
}

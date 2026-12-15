import { Ban, CheckCircle2, Clock, Lock, Pencil, TimerOff, XCircle, type LucideIcon } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/status-badge";
import { sec_events } from "@/messages/sections/events";
import type { EventStatus, RegistrationState } from "./status";

const messages = { events: sec_events } as const;

const statusStyle: Record<EventStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: "neutral", icon: Pencil },
  public: { tone: "success", icon: CheckCircle2 },
  private: { tone: "info", icon: Lock },
  closed: { tone: "neutral", icon: Ban },
  cancelled: { tone: "danger", icon: XCircle },
};

const registrationStyle: Record<RegistrationState, { tone: Tone; icon: LucideIcon }> = {
  open: { tone: "success", icon: CheckCircle2 },
  not_open: { tone: "warning", icon: Clock },
  closed: { tone: "neutral", icon: TimerOff },
  cancelled: { tone: "danger", icon: XCircle },
  unavailable: { tone: "neutral", icon: Pencil },
};

/** Event status: color + icon + text (doc 01 §6). */
export function EventStatusBadge({ status, className }: { status: EventStatus; className?: string }) {
  const { tone, icon } = statusStyle[status];
  return (
    <Badge tone={tone} icon={icon} className={className}>
      {messages.events.status[status]}
    </Badge>
  );
}

export function RegistrationBadge({ state, className }: { state: RegistrationState; className?: string }) {
  const { tone, icon } = registrationStyle[state];
  return (
    <Badge tone={tone} icon={icon} className={className}>
      {messages.events.registration[state]}
    </Badge>
  );
}

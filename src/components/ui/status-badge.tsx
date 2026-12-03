import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  RotateCcw,
  Ticket,
  TimerOff,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

export type RegistrationStatus = keyof typeof messages.registrationStatus;

export type Tone = "neutral" | "warning" | "info" | "danger" | "success" | "navy";

const tones: Record<Tone, string> = {
  neutral: "bg-neutral-bg text-navy",
  warning: "bg-warning-bg text-warning",
  info: "bg-royal-bg text-royal",
  danger: "bg-danger-bg text-danger",
  success: "bg-green-bg text-green-ink",
  navy: "bg-navy text-white",
};

/** Doc 01 §6: color + icon + text, never color alone. */
const statusStyle: Record<RegistrationStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: "neutral", icon: Pencil },
  pending_payment: { tone: "warning", icon: Clock },
  reserved_cash: { tone: "warning", icon: Ticket },
  paid: { tone: "info", icon: CheckCircle2 },
  documents_review: { tone: "info", icon: FileText },
  rejected: { tone: "danger", icon: AlertTriangle },
  validated: { tone: "success", icon: CheckCircle2 },
  present: { tone: "navy", icon: UserCheck },
  expired: { tone: "neutral", icon: TimerOff },
  abandoned: { tone: "neutral", icon: Ban },
  cancelled: { tone: "neutral", icon: RotateCcw },
  refunded: { tone: "neutral", icon: RotateCcw },
};

/** Pill with icon and text (never color alone). Reused by the event badges. */
export function Badge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: Tone;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        // Never wider than its container: on a very narrow card the label wraps instead of spilling out.
        "inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs leading-tight font-bold",
        tones[tone],
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: RegistrationStatus; className?: string }) {
  const { tone, icon } = statusStyle[status];
  return (
    <Badge tone={tone} icon={icon} className={className}>
      {messages.registrationStatus[status]}
    </Badge>
  );
}

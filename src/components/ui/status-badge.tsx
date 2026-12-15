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
import { sec_registrationStatus } from "@/messages/sections/registrationStatus";

const messages = { registrationStatus: sec_registrationStatus } as const;

export type RegistrationStatus = keyof typeof messages.registrationStatus;

export type Tone = "neutral" | "warning" | "info" | "danger" | "success" | "navy";

const tones: Record<Tone, string> = {
  neutral: "bg-neutral-bg text-ink",
  warning: "bg-warning-bg text-warning",
  info: "bg-forest-bg text-forest",
  danger: "bg-danger-bg text-danger",
  success: "bg-green-bg text-green-ink",
  navy: "bg-ink text-paper",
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm leading-6 font-bold",
        tones[tone],
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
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

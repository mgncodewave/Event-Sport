import { CheckCircle2, Clock, TimerOff, Users, type LucideIcon } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/status-badge";
import { sec_catalog } from "@/messages/sections/catalog";
import type { Availability } from "./types";

const messages = { catalog: sec_catalog } as const;

const style: Record<Availability, { tone: Tone; icon: LucideIcon }> = {
  open: { tone: "success", icon: CheckCircle2 },
  full: { tone: "warning", icon: Users },
  soon: { tone: "info", icon: Clock },
  closed: { tone: "neutral", icon: TimerOff },
};

/** Availability of an event for a visitor: color + icon + text, never color alone. */
export function AvailabilityBadge({ availability, className }: { availability: Availability; className?: string }) {
  const { tone, icon } = style[availability];
  return (
    <Badge tone={tone} icon={icon} className={className}>
      {messages.catalog.availability[availability]}
    </Badge>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Card } from "@/components/ui/layout";
import { CreateEventForm } from "@/features/events/create-form";
import { canCreateEvents, guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { sec_events } from "@/messages/sections/events";

const messages = { events: sec_events } as const;

const t = messages.events;
export const metadata: Metadata = { title: t.create.title, robots: { index: false } };
export const instant = false;

export default async function NewEventPage() {
  const context = await guardStaffPage(MANAGE_ROLES);
  if (!canCreateEvents(context)) redirect("/staff/evenements");
  return (
    <StaffShell title={t.create.title} lead={t.create.lead} back={{ href: "/staff/evenements", label: t.back }}>
      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @3xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] @3xl:items-start">
          <Card>
            <CreateEventForm />
          </Card>
          <Card className="bg-paper/60">
            <h2 className="h-sub mb-4">{t.create.stepsTitle}</h2>
            <ol className="flex flex-col gap-4">
              {t.wizard.steps.map((label, index) => (
                <li key={label} className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="num-display grid size-9 shrink-0 place-items-center rounded-full bg-ink pt-0.5 text-lg text-paper"
                  >
                    {index + 1}
                  </span>
                  <span className="flex flex-col">
                    <span className="font-semibold">{label}</span>
                    <span className="text-sm text-muted">{t.create.stepsHints[index]}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </StaffShell>
  );
}

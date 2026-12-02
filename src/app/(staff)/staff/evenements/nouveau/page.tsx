import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Card } from "@/components/ui/layout";
import { CreateEventForm } from "@/features/events/create-form";
import { canCreateEvents, guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { messages } from "@/messages/fr";

const t = messages.events;
export const metadata: Metadata = { title: t.create.title, robots: { index: false } };
export const instant = false;

export default async function NewEventPage() {
  const context = await guardStaffPage(MANAGE_ROLES);
  if (!canCreateEvents(context)) redirect("/staff/evenements");
  return (
    <StaffShell title={t.create.title} lead={t.create.lead} back={{ href: "/staff/evenements", label: t.back }}>
      <Card className="max-w-xl">
        <CreateEventForm />
      </Card>
    </StaffShell>
  );
}

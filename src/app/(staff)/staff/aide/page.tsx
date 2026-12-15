import type { Metadata } from "next";
import { StaffShell } from "@/components/app/staff-shell";
import { HelpTopics } from "@/features/help/help-topics";
import { staffRoles } from "@/server/accounts/schemas";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_help } from "@/messages/sections/help";

const t = sec_help.staff;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

/** Help center of the staff space: one section per feature, reached from the menu or from "Aide sur cette page". */
export default async function StaffHelpPage() {
  await guardStaffPage(staffRoles);
  return (
    <StaffShell title={t.title} lead={t.lead} help={false}>
      <HelpTopics topics={t.topics} />
    </StaffShell>
  );
}

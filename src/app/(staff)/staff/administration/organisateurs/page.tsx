import type { Metadata } from "next";
import { StaffShell } from "@/components/app/staff-shell";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/layout";
import { Badge } from "@/components/ui/status-badge";
import { OrganizerDecision } from "@/features/accounts/organizer-decision";
import { formatDayTime } from "@/lib/dates";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

const t = messages.staff.applications;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** E3: pending organizer applications, oldest first. Platform admins only; the decision rules live in the database. */
export default async function OrganizerApplicationsPage() {
  const context = await guardStaffPage(["platform_admin"]);
  const { data, error } = await context.supabase
    .from("organizer_applications")
    .select(
      "id, organization_name, created_at, admins_notified_at, profiles!organizer_applications_profile_id_fkey(first_name, last_name, email)",
    )
    .eq("status", "pending")
    .order("created_at")
    .limit(100);
  if (error) throw new Error("applications_failed");
  const rows = data ?? [];

  return (
    <StaffShell title={t.title} lead={t.lead}>
      {rows.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <ul aria-label={t.caption} className="flex flex-col gap-3">
          {rows.map((row) => {
            const person = [row.profiles?.first_name, row.profiles?.last_name].filter(Boolean).join(" ");
            // Admins are told only once the address is confirmed (database trigger): the same fact shown here.
            const verified = Boolean(row.admins_notified_at);
            return (
              <li key={row.id}>
                <Card>
                  <h2 className="h-sub">{row.organization_name}</h2>
                  <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted">{t.columns.person}</dt>
                      <dd>{person || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t.columns.email}</dt>
                      <dd className="break-all">{row.profiles?.email ?? "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t.columns.date}</dt>
                      <dd>{formatDayTime(new Date(row.created_at))}</dd>
                    </div>
                    <div>
                      <dt className="sr-only">{t.columns.email}</dt>
                      <dd>
                        <Badge tone={verified ? "success" : "warning"} icon={verified ? CircleCheck : CircleAlert}>
                          {verified ? t.verified : t.notVerified}
                        </Badge>
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4" aria-label={t.decideFor(row.organization_name)} role="group">
                    <OrganizerDecision id={row.id} />
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </StaffShell>
  );
}

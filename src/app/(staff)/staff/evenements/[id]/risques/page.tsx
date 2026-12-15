import type { Metadata } from "next";
import { AlertOctagon, AlertTriangle, CircleDot, Info } from "lucide-react";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Card, EmptyState } from "@/components/ui/layout";
import { Badge, type Tone } from "@/components/ui/status-badge";
import { IncidentForm, InstantiateRisksButton, ResolveIncidentForm, RiskEditForm } from "@/features/risks/forms";
import { formatDayTime } from "@/lib/dates";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage, READ_ROLES, canManageEvent } from "@/server/events/page-guard";
import { loadIncidents, loadRisks, riskLevel, type IncidentRow, type RiskRow } from "@/server/risks/service";
import { sec_risksAdmin } from "@/messages/sections/risksAdmin";

const messages = { risksAdmin: sec_risksAdmin } as const;

const t = messages.risksAdmin;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

const LEVEL_TONE: Record<ReturnType<typeof riskLevel>, Tone> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  low: "neutral",
};
const LEVEL_ICON = { critical: AlertOctagon, high: AlertTriangle, medium: Info, low: CircleDot } as const;
const SEVERITY_TONE: Record<IncidentRow["severity"], Tone> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  low: "neutral",
};

/** Risk register (S17, minimal version) and incident journal of the day. Staff of the event read; the manager edits. */
export default async function RisksPage({ params }: PageProps<"/staff/evenements/[id]/risques">) {
  const { id } = await params;
  const context = await guardStaffPage(READ_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  const canManage = canManageEvent(context, id);
  const [risks, incidents] = await Promise.all([loadRisks(context.supabase, id), loadIncidents(context.supabase, id)]);

  const counts = new Map<string, number>();
  for (const r of risks)
    counts.set(`${r.probability}-${r.impact}`, (counts.get(`${r.probability}-${r.impact}`) ?? 0) + 1);

  const riskColumns: Column<RiskRow>[] = [
    { key: "id", header: t.table.columns.id, cell: (r) => r.library_id ?? "+" },
    {
      key: "risk",
      header: t.table.columns.risk,
      cell: (r) => (
        <div>
          <p className="font-semibold">{r.title}</p>
          <p className="text-sm text-muted">{r.category}</p>
        </div>
      ),
    },
    {
      key: "score",
      header: t.table.columns.score,
      cell: (r) => (
        <Badge tone={LEVEL_TONE[riskLevel(r.score)]} icon={LEVEL_ICON[riskLevel(r.score)]}>
          {t.levels[riskLevel(r.score)]} · {r.probability} × {r.impact}
        </Badge>
      ),
    },
    { key: "status", header: t.table.columns.status, cell: (r) => t.statuses[r.status] },
    {
      key: "plan",
      header: t.table.columns.plan,
      cell: (r) => (
        <details>
          <summary className="cursor-pointer font-medium">{t.table.columns.plan}</summary>
          <p className="mt-2 text-sm">
            <strong>{t.table.prevention} :</strong> {r.prevention || "-"}
          </p>
          <p className="mt-1 mb-3 text-sm">
            <strong>{t.table.planB} :</strong> {r.plan_b || "-"}
          </p>
          {canManage && (
            <RiskEditForm riskId={r.id} probability={r.probability} impact={r.impact} status={r.status} note={r.note} />
          )}
        </details>
      ),
    },
  ];
  const incidentColumns: Column<IncidentRow>[] = [
    {
      key: "title",
      header: t.incidents.columns.title,
      cell: (i) => (
        <div>
          <p className="font-semibold">{i.title}</p>
          {i.description && <p className="text-sm text-muted">{i.description}</p>}
        </div>
      ),
    },
    {
      key: "severity",
      header: t.incidents.columns.severity,
      cell: (i) => (
        <Badge tone={SEVERITY_TONE[i.severity]} icon={LEVEL_ICON[i.severity]}>
          {t.incidents.severities[i.severity]}
        </Badge>
      ),
    },
    { key: "when", header: t.incidents.columns.when, cell: (i) => formatDayTime(new Date(i.created_at)) },
    {
      key: "action",
      header: t.incidents.columns.action,
      cell: (i) =>
        i.status === "resolved" ? (
          `${t.incidents.resolved} : ${i.resolution ?? ""}`
        ) : canManage ? (
          <ResolveIncidentForm incidentId={i.id} />
        ) : (
          t.statuses.open
        ),
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}>
      <div className="flex flex-col gap-(--space-stack)">
        {risks.length === 0 ? (
          <Card>
            <h2 className="h-sub mb-2">{t.start.title}</h2>
            <p className="mb-4">{t.start.body}</p>
            {canManage ? <InstantiateRisksButton eventId={id} /> : null}
          </Card>
        ) : (
          <>
            <section aria-labelledby="matrix">
              <h2 id="matrix" className="h-sub mb-3">
                {t.matrix.title}
              </h2>
              <div className="overflow-x-auto">
                <table className="border-collapse text-center text-sm">
                  <caption className="sr-only">{t.matrix.caption}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="p-2 text-left text-muted">
                        {t.matrix.probability} \ {t.matrix.impact}
                      </th>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <th key={i} scope="col" className="p-2">
                          {i}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[5, 4, 3, 2, 1].map((p) => (
                      <tr key={p}>
                        <th scope="row" className="p-2">
                          {p}
                        </th>
                        {[1, 2, 3, 4, 5].map((i) => {
                          const n = counts.get(`${p}-${i}`) ?? 0;
                          const level = riskLevel(p * i);
                          return (
                            <td
                              key={i}
                              aria-label={t.matrix.cell(p, i, n)}
                              className={
                                "size-12 border border-line font-bold " +
                                (level === "critical"
                                  ? "bg-danger/20"
                                  : level === "high"
                                    ? "bg-warning/25"
                                    : level === "medium"
                                      ? "bg-paper"
                                      : "bg-surface")
                              }
                            >
                              {n > 0 ? n : ""}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="register">
              <h2 id="register" className="h-sub mb-3">
                {t.table.title}
              </h2>
              <DataTable caption={t.table.caption} columns={riskColumns} rows={risks} rowKey={(r) => r.id} />
            </section>
          </>
        )}

        <section aria-labelledby="incidents">
          <h2 id="incidents" className="h-sub mb-3">
            {t.incidents.title}
          </h2>
          {incidents.length === 0 ? (
            <EmptyState title={t.incidents.empty} />
          ) : (
            <DataTable caption={t.incidents.caption} columns={incidentColumns} rows={incidents} rowKey={(i) => i.id} />
          )}
        </section>

        <Card>
          <h2 className="h-sub mb-3">{t.incidents.form.title}</h2>
          <IncidentForm eventId={id} />
        </Card>
      </div>
    </StaffShell>
  );
}

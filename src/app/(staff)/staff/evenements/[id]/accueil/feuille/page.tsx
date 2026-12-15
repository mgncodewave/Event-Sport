import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/features/checkin/admin-forms";
import { formatDayTime } from "@/lib/dates";
import { loadAttendanceSheet, type SheetRow } from "@/server/checkin/overview";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { sec_checkinAdmin } from "@/messages/sections/checkinAdmin";

const messages = { checkinAdmin: sec_checkinAdmin } as const;

const t = messages.checkinAdmin.sheet;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** Printable attendance sheet by category (RG-24): paper takes over when the platform is down for more than 15 minutes. */
export default async function AttendanceSheetPage({ params }: PageProps<"/staff/evenements/[id]/accueil/feuille">) {
  const { id } = await params;
  const context = await guardStaffPage(MANAGE_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  const rows = await loadAttendanceSheet(context.supabase, id);
  const byCategory = new Map<string, SheetRow[]>();
  for (const row of rows) byCategory.set(row.category, [...(byCategory.get(row.category) ?? []), row]);

  return (
    <main id="contenu" className="mx-auto max-w-5xl bg-surface p-6 text-ink print:p-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold">{t.heading(detail.event.name)}</h1>
        <PrintButton />
      </div>
      <p className="mb-1 text-sm">{t.printedAt(formatDayTime(new Date()))}</p>
      <p className="mb-6 text-sm font-semibold">{t.reminder}</p>
      {[...byCategory].map(([category, list]) => (
        <section key={category} className="mb-8 break-inside-avoid-page">
          <h2 className="mb-2 text-lg font-bold">{t.category(category, list.length)}</h2>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                {[
                  t.columns.name,
                  t.columns.age,
                  t.columns.ref,
                  t.columns.session,
                  t.columns.present,
                  t.columns.sign,
                ].map((h) => (
                  <th key={h} scope="col" className="border border-ink px-2 py-1.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((row) => (
                <tr key={row.ref} className="break-inside-avoid">
                  <td className="border border-ink px-2 py-2">{`${row.last_name.toUpperCase()} ${row.first_name}`}</td>
                  <td className="border border-ink px-2 py-2">{row.age ?? ""}</td>
                  <td className="border border-ink px-2 py-2">{row.ref}</td>
                  <td className="border border-ink px-2 py-2">{row.session_name}</td>
                  <td className="w-20 border border-ink px-2 py-2 text-center">{row.status === "used" ? "✔" : "☐"}</td>
                  <td className="w-24 border border-ink px-2 py-2" />
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}

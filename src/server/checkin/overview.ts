import "server-only";
import type { AuthContext } from "@/server/auth/guards";
import { mapCheckinError } from "./service";

type Supabase = AuthContext["supabase"];

export interface DeviceRow {
  id: string;
  label: string;
  agent: string | null;
  phone_tail: string;
  enrolled_at: string;
  last_seen_at: string | null;
  clock_offset_ms: number | null;
  revoked_at: string | null;
  scans: number;
}

export interface IncidentRow {
  id: string;
  kind: "double_pass" | "override" | "unknown_ticket" | "clock_skew";
  created_at: string;
  note: string | null;
  resolved_at: string | null;
  resolution: string | null;
  device: string | null;
  person: string | null;
  ref: string | null;
}

export interface CheckinOverview {
  devices: DeviceRow[];
  incidents: IncidentRow[];
  supervisor_pin_set: boolean;
  scans: number;
  present: number;
}

export interface SheetRow {
  category: string;
  last_name: string;
  first_name: string;
  age: number | null;
  ref: string;
  session_name: string;
  status: "pending" | "active" | "used" | "revoked";
  first_at: string | null;
}

export async function loadOverview(supabase: Supabase, eventId: string): Promise<CheckinOverview> {
  const { data, error } = await supabase.rpc("checkin_overview", { p_event_id: eventId });
  if (error || !data) throw mapCheckinError(error ?? {});
  return data as unknown as CheckinOverview;
}

export async function loadAttendanceSheet(supabase: Supabase, eventId: string): Promise<SheetRow[]> {
  const { data, error } = await supabase.rpc("checkin_attendance_sheet", { p_event_id: eventId });
  if (error) throw mapCheckinError(error);
  return (data ?? []) as SheetRow[];
}

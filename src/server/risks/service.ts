import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";

type Supabase = SupabaseClient<Database>;
type PgError = { code?: string; message?: string };
type Tables = Database["public"]["Tables"];
export type RiskRow = Tables["event_risks"]["Row"];
export type IncidentRow = Tables["event_incidents"]["Row"];

/** Risk level of doc 05: critical from 15, high from 10, medium from 5, low below. */
export function riskLevel(score: number): "critical" | "high" | "medium" | "low" {
  return score >= 15 ? "critical" : score >= 10 ? "high" : score >= 5 ? "medium" : "low";
}

function mapRiskError(error: PgError): AppError {
  if (error.code === "P0002") return new AppError("INTROUVABLE");
  if (error.code === "42501") return new AppError("INTERDIT");
  if (error.code === "22023" || error.code === "23514") return new AppError("VALIDATION");
  log.error("risks_rpc_failed", { reason: error.code ?? "unknown" });
  return new AppError("ERREUR_INTERNE");
}

export async function loadRisks(supabase: Supabase, eventId: string): Promise<RiskRow[]> {
  const { data, error } = await supabase
    .from("event_risks")
    .select("*")
    .eq("event_id", eventId)
    .order("score", { ascending: false })
    .order("library_id", { ascending: true });
  if (error) throw mapRiskError(error);
  return data ?? [];
}

export async function loadIncidents(supabase: Supabase, eventId: string): Promise<IncidentRow[]> {
  const { data, error } = await supabase
    .from("event_incidents")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw mapRiskError(error);
  return data ?? [];
}

export async function instantiateRisks(supabase: Supabase, eventId: string): Promise<number> {
  const { data, error } = await supabase.rpc("risks_instantiate", { p_event_id: eventId });
  if (error) throw mapRiskError(error);
  return data ?? 0;
}

export async function updateRisk(
  supabase: Supabase,
  riskId: string,
  change: { probability?: number; impact?: number; status?: RiskRow["status"]; note?: string },
): Promise<void> {
  const { error } = await supabase.rpc("risk_update", {
    p_risk_id: riskId,
    p_probability: change.probability,
    p_impact: change.impact,
    p_status: change.status,
    p_note: change.note,
  });
  if (error) throw mapRiskError(error);
}

export async function createIncident(
  supabase: Supabase,
  input: { eventId: string; title: string; description?: string; severity: IncidentRow["severity"]; riskId?: string },
): Promise<string> {
  const { data, error } = await supabase.rpc("incident_create", {
    p_event_id: input.eventId,
    p_title: input.title,
    p_description: input.description,
    p_severity: input.severity,
    p_risk_id: input.riskId,
  });
  if (error || !data) throw mapRiskError(error ?? {});
  return data;
}

export async function resolveIncident(supabase: Supabase, incidentId: string, resolution: string): Promise<void> {
  const { error } = await supabase.rpc("incident_resolve", { p_incident_id: incidentId, p_resolution: resolution });
  if (error) throw mapRiskError(error);
}

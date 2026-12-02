/**
 * Database types in the `supabase gen types typescript` format.
 * WRITTEN BY HAND until `pnpm db:types` can run against a local Supabase (Docker): regenerate and
 * diff as soon as it is available (docs/DECISIONS.md D-024). Only what the code uses is declared.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamp = string;

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          phone: string | null;
          email: string | null;
          first_name: string | null;
          last_name: string | null;
          birth_date: string | null;
          sex: Database["public"]["Enums"]["sex"] | null;
          city: string | null;
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: {
          first_name?: string | null;
          last_name?: string | null;
          birth_date?: string | null;
          sex?: Database["public"]["Enums"]["sex"] | null;
          city?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
        };
        Relationships: [];
      };
      participants: {
        Row: {
          id: string;
          account_id: string;
          profile_id: string | null;
          first_name: string;
          last_name: string;
          birth_date: string;
          sex: Database["public"]["Enums"]["sex"];
          city: string | null;
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: {
          first_name?: string;
          last_name?: string;
          city?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
        };
        Relationships: [];
      };
      guardian_links: {
        Row: {
          id: string;
          guardian_id: string;
          participant_id: string;
          relationship: Database["public"]["Enums"]["guardian_relationship"];
          consent_at: Timestamp;
          status: Database["public"]["Enums"]["guardian_link_status"];
          verified_by: string | null;
          verified_at: Timestamp | null;
          revocation_requested_at: Timestamp | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: number;
          profile_id: string;
          kind: string;
          payload: Json;
          created_at: Timestamp;
          read_at: Timestamp | null;
        };
        Insert: never;
        Update: { read_at?: Timestamp | null };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      rate_limit_consume: {
        Args: { p_rule: string; p_key: string; p_limit: number; p_window_seconds: number };
        Returns: { allowed: boolean; remaining: number; retry_after_seconds: number }[];
      };
      write_audit: {
        Args: {
          p_category: Database["public"]["Enums"]["audit_category"];
          p_action: string;
          p_target_type?: string;
          p_target_id?: string;
          p_before?: Json;
          p_after?: Json;
          p_organization_id?: string;
          p_actor_id?: string;
          p_ip?: string;
          p_meta?: Json;
        };
        Returns: number;
      };
      ensure_self_participant: { Args: Record<never, never>; Returns: string };
      add_child: {
        Args: {
          p_first_name: string;
          p_last_name: string;
          p_birth_date: string;
          p_sex: Database["public"]["Enums"]["sex"];
          p_relationship: Database["public"]["Enums"]["guardian_relationship"];
          p_consent: boolean;
          p_city?: string;
        };
        Returns: string;
      };
      request_guardian_link_revocation: { Args: { p_link_id: string }; Returns: undefined };
      my_roles: {
        Args: Record<never, never>;
        Returns: {
          role: Database["public"]["Enums"]["app_role"];
          organization_id: string;
          event_id: string | null;
          expires_at: Timestamp | null;
        }[];
      };
      has_staff_grant: { Args: Record<never, never>; Returns: boolean };
      mfa_recovery_codes_replace: { Args: { p_profile_id: string; p_hashes: string[] }; Returns: undefined };
      mfa_recovery_code_consume: { Args: { p_profile_id: string; p_hash: string }; Returns: boolean };
      phone_change_request_create: {
        Args: {
          p_profile_id: string;
          p_new_phone: string;
          p_old_verified_at: Timestamp;
          p_new_verified_at: Timestamp;
          p_delay: string;
        };
        Returns: string;
      };
      phone_change_requests_due: {
        Args: Record<never, never>;
        Returns: { id: string; profile_id: string; new_phone: string }[];
      };
      phone_change_request_mark_applied: { Args: { p_id: string }; Returns: undefined };
      app_otp_create: {
        Args: {
          p_profile_id: string;
          p_purpose: string;
          p_sent_to: string;
          p_target_phone: string;
          p_code_hash: string;
        };
        Returns: string;
      };
      app_otp_verify: {
        Args: { p_profile_id: string; p_purpose: string; p_code_hash: string };
        Returns: string | null;
      };
      otp_send_record: { Args: { p_phone_hash: string }; Returns: undefined };
      otp_last_sent: { Args: { p_phone_hash: string }; Returns: string | null };
    };
    Enums: {
      app_role:
        | "participant"
        | "door_agent"
        | "event_manager"
        | "document_verifier"
        | "finance"
        | "communication"
        | "platform_admin";
      audit_category:
        "security" | "roles" | "events" | "registrations" | "documents" | "finance" | "checkin" | "exports" | "system";
      sex: "female" | "male";
      guardian_relationship: "mother" | "father" | "legal_guardian" | "other";
      guardian_link_status: "pending_verification" | "verified" | "rejected" | "revoked";
    };
    CompositeTypes: Record<never, never>;
  };
}

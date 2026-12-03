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
      events: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          sport: string;
          description: string;
          venue: string;
          venue_map_url: string | null;
          cover_image_path: string | null;
          status: Database["public"]["Enums"]["event_status"];
          age_reference_mode: Database["public"]["Enums"]["age_reference_mode"];
          age_calculation: Database["public"]["Enums"]["age_calculation"];
          refund_cutoff_days: number;
          refund_before_cutoff: Database["public"]["Enums"]["refund_rule"];
          refund_after_cutoff: Database["public"]["Enums"]["refund_rule"];
          refund_medical_exception: boolean;
          registration_opens_at: Timestamp | null;
          registration_closes_at: Timestamp | null;
          registration_override_until: Timestamp | null;
          cash_hold_hours: number;
          timezone: string;
          cancelled_at: Timestamp | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: {
          organization_id: string;
          name: string;
          slug: string;
          sport: string;
          description?: string;
          venue?: string;
          venue_map_url?: string | null;
          cover_image_path?: string | null;
          age_reference_mode?: Database["public"]["Enums"]["age_reference_mode"];
          age_calculation?: Database["public"]["Enums"]["age_calculation"];
          refund_cutoff_days?: number;
          refund_before_cutoff?: Database["public"]["Enums"]["refund_rule"];
          refund_after_cutoff?: Database["public"]["Enums"]["refund_rule"];
          refund_medical_exception?: boolean;
          registration_opens_at?: Timestamp | null;
          registration_closes_at?: Timestamp | null;
          cash_hold_hours?: number;
          timezone?: string;
        };
        Update: {
          name?: string;
          slug?: string;
          sport?: string;
          description?: string;
          venue?: string;
          venue_map_url?: string | null;
          cover_image_path?: string | null;
          age_reference_mode?: Database["public"]["Enums"]["age_reference_mode"];
          age_calculation?: Database["public"]["Enums"]["age_calculation"];
          refund_cutoff_days?: number;
          refund_before_cutoff?: Database["public"]["Enums"]["refund_rule"];
          refund_after_cutoff?: Database["public"]["Enums"]["refund_rule"];
          refund_medical_exception?: boolean;
          registration_opens_at?: Timestamp | null;
          registration_closes_at?: Timestamp | null;
          cash_hold_hours?: number;
          timezone?: string;
        };
        Relationships: [];
      };
      event_sessions: {
        Row: {
          id: string;
          event_id: string;
          name: string;
          starts_at: Timestamp;
          ends_at: Timestamp;
          position: number;
          created_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          event_id: string;
          label: string;
          age_min: number;
          age_max: number | null;
          sex: Database["public"]["Enums"]["category_sex"];
          level: string | null;
          quota: number;
          price_fcfa: number;
          registration_deadline: Timestamp | null;
          team_price_fcfa: number | null;
          position: number;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      required_documents: {
        Row: {
          id: string;
          event_id: string;
          category_id: string;
          type: Database["public"]["Enums"]["document_type"];
          applies_to: Database["public"]["Enums"]["document_applies_to"];
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_rules: {
        Row: {
          id: string;
          event_id: string;
          version: number;
          body: string;
          is_active: boolean;
          created_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      registrations: {
        Row: {
          id: string;
          event_id: string;
          participant_id: string;
          category_id: string;
          session_id: string | null;
          created_by: string;
          status: Database["public"]["Enums"]["registration_status"];
          reserved_until: Timestamp | null;
          amount_fcfa: number;
          age_at_reference: number;
          rules_id: string | null;
          rules_accepted_at: Timestamp | null;
          consent_participation_at: Timestamp | null;
          consent_image_at: Timestamp | null;
          consent_health_at: Timestamp | null;
          consent_texts_version: string | null;
          duplicate_suspected: boolean;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      registration_health: {
        Row: { registration_id: string; info: string; consent_at: Timestamp; updated_at: Timestamp };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      registration_status_history: {
        Row: {
          id: number;
          registration_id: string;
          from_status: Database["public"]["Enums"]["registration_status"] | null;
          to_status: Database["public"]["Enums"]["registration_status"];
          actor_id: string | null;
          reason: string | null;
          created_at: Timestamp;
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
    Views: {
      category_places: {
        Row: { category_id: string; event_id: string; quota: number; taken: number; remaining: number };
        Relationships: [];
      };
    };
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
      event_publish_blockers: { Args: { p_event_id: string }; Returns: string[] };
      event_registration_state: { Args: { p_event_id: string }; Returns: string };
      public_stats: {
        Args: Record<string, never>;
        Returns: { events_published: number; events_open: number; sports: number; participants: number }[];
      };
      compute_category: {
        Args: { p_event_id: string; p_birth_date: string; p_sex?: Database["public"]["Enums"]["sex"] };
        Returns: { category_id: string; age: number }[];
      };
      save_event_rules: { Args: { p_event_id: string; p_body: string }; Returns: number };
      change_event_status: {
        Args: { p_event_id: string; p_to: Database["public"]["Enums"]["event_status"] };
        Returns: undefined;
      };
      extend_registration: { Args: { p_event_id: string; p_until: Timestamp; p_reason: string }; Returns: undefined };
      cancel_event: { Args: { p_event_id: string; p_reason: string }; Returns: undefined };
      eligible_categories: {
        Args: { p_event_id: string; p_participant_id: string };
        Returns: {
          category_id: string;
          label: string;
          price_fcfa: number;
          age: number;
          remaining: number;
          is_open: boolean;
        }[];
      };
      create_registration: {
        Args: { p_event_id: string; p_participant_id: string; p_category_id: string };
        Returns: string;
      };
      save_registration_draft: {
        Args: {
          p_registration_id: string;
          p_category_id: string;
          p_accept_rules: boolean;
          p_consent_participation: boolean;
          p_consent_image: boolean;
          p_consent_health: boolean;
          p_health_info?: string | null;
        };
        Returns: undefined;
      };
      change_registration_category: {
        Args: { p_registration_id: string; p_category_id: string };
        Returns: undefined;
      };
      reserve_place: {
        Args: { p_registration_id: string; p_cash?: boolean };
        Returns: { ok: boolean; code: string; action: string | null; reserved_until: Timestamp | null }[];
      };
      abandon_registration: { Args: { p_registration_id: string }; Returns: undefined };
      my_registrations: {
        Args: { p_registration_id?: string | null };
        Returns: {
          id: string;
          status: Database["public"]["Enums"]["registration_status"];
          effective_status: Database["public"]["Enums"]["registration_status"];
          reserved_until: Timestamp | null;
          amount_fcfa: number;
          age_at_reference: number;
          event_id: string;
          event_name: string;
          event_slug: string;
          event_sport: string;
          event_venue: string;
          event_status: Database["public"]["Enums"]["event_status"];
          first_session_at: Timestamp | null;
          category_id: string;
          category_label: string;
          participant_id: string;
          participant_first_name: string;
          participant_last_name: string;
          participant_is_minor: boolean;
          rules_accepted_at: Timestamp | null;
          consent_participation_at: Timestamp | null;
          consent_image_at: Timestamp | null;
          consent_health_at: Timestamp | null;
          has_health_info: boolean;
          duplicate_suspected: boolean;
          created_at: Timestamp;
          updated_at: Timestamp;
        }[];
      };
      my_registration_health: { Args: { p_registration_id: string }; Returns: string | null };
      registrations_cleanup: {
        Args: Record<never, never>;
        Returns: { expired: number; abandoned: number }[];
      };
      grant_event_role: {
        Args: {
          p_event_id: string;
          p_identifier: string;
          p_role: Database["public"]["Enums"]["app_role"];
          p_expires_at: Timestamp;
        };
        Returns: string;
      };
      revoke_event_role: { Args: { p_member_id: string }; Returns: undefined };
      event_team: {
        Args: { p_event_id: string };
        Returns: {
          member_id: string;
          role: Database["public"]["Enums"]["app_role"];
          first_name: string | null;
          last_name: string | null;
          phone_tail: string;
          expires_at: Timestamp | null;
          created_at: Timestamp;
        }[];
      };
      duplicate_event: { Args: { p_event_id: string; p_name: string; p_slug: string }; Returns: string };
      replace_event_sessions: { Args: { p_event_id: string; p_sessions: Json }; Returns: Json };
      replace_event_categories: { Args: { p_event_id: string; p_categories: Json }; Returns: Json };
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
      start_document_upload: {
        Args: {
          p_registration_id: string;
          p_type: Database["public"]["Enums"]["document_type"];
          p_claimed_content_type: string;
          p_claimed_size_bytes: number;
        };
        Returns: { document_id: string; upload_path: string }[];
      };
      document_upload_info: {
        Args: { p_document_id: string };
        Returns: {
          document_id: string;
          registration_id: string;
          type: Database["public"]["Enums"]["document_type"];
          status: Database["public"]["Enums"]["document_status"];
          storage_path: string | null;
        }[];
      };
      finalize_document_upload: {
        Args: {
          p_document_id: string;
          p_actor_id: string;
          p_final_path: string;
          p_content_type: string;
          p_size_bytes: number;
        };
        Returns: Database["public"]["Enums"]["registration_status"];
      };
      discard_document_upload: { Args: { p_document_id: string; p_actor_id: string }; Returns: string | null };
      registration_documents: {
        Args: { p_registration_id: string };
        Returns: {
          type: Database["public"]["Enums"]["document_type"];
          document_id: string | null;
          status: Database["public"]["Enums"]["document_status"] | null;
          rejection_code: string | null;
          rejection_comment: string | null;
          uploaded_at: Timestamp | null;
        }[];
      };
      document_review_queue: {
        Args: { p_event_id: string };
        Returns: {
          registration_id: string;
          participant_name: string;
          category_label: string;
          is_minor: boolean;
          age_at_reference: number;
          pending_count: number;
          refusals: number;
          waiting_since: Timestamp | null;
        }[];
      };
      document_review_file: { Args: { p_registration_id: string }; Returns: Json };
      log_document_link_refused: {
        Args: { p_document_id: string; p_actor_id: string; p_reason: string };
        Returns: undefined;
      };
      document_view_grant: {
        Args: { p_document_id: string; p_device?: string | null };
        Returns: {
          ok: boolean;
          code: string;
          storage_path: string | null;
          content_type: string | null;
          reviewer_name: string | null;
          registration_id: string | null;
          doc_type: Database["public"]["Enums"]["document_type"] | null;
        }[];
      };
      review_document: {
        Args: {
          p_document_id: string;
          p_decision: string;
          p_reason_code?: string | null;
          p_comment?: string | null;
          p_confirm_guardian?: boolean;
          p_device?: string | null;
        };
        Returns: Json;
      };
      documents_due_for_deletion: {
        Args: { p_limit?: number };
        Returns: { id: string; storage_path: string | null; delete_after: Timestamp }[];
      };
      mark_documents_deleted: { Args: { p_ids: string[] }; Returns: number };
      record_documents_purge: {
        Args: { p_due: number; p_deleted: number; p_failed: number; p_oldest_due: Timestamp | null };
        Returns: number;
      };
      documents_housekeeping: { Args: Record<never, never>; Returns: number };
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
      event_status: "draft" | "public" | "private" | "closed" | "cancelled";
      category_sex: "any" | "female" | "male";
      refund_rule: "full" | "minus_operator_fees" | "none";
      document_type: "identity" | "parental_authorization" | "medical_certificate" | "photo";
      document_applies_to: "all" | "minors";
      document_status: "uploading" | "pending" | "approved" | "rejected";
      age_calculation: "completed_years" | "birth_year";
      age_reference_mode: "first_match" | "jan_1";
      sex: "female" | "male";
      guardian_relationship: "mother" | "father" | "legal_guardian" | "other";
      guardian_link_status: "pending_verification" | "verified" | "rejected" | "revoked";
      registration_status:
        | "draft"
        | "pending_payment"
        | "reserved_cash"
        | "paid"
        | "documents_review"
        | "rejected"
        | "validated"
        | "present"
        | "expired"
        | "abandoned"
        | "cancelled"
        | "refunded";
    };
    CompositeTypes: Record<never, never>;
  };
}

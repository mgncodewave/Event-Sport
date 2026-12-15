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
      notification_channel_preferences: {
        Row: {
          profile_id: string;
          category: string;
          in_app: boolean;
          email: boolean;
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
      payments: {
        Row: {
          id: string;
          registration_id: string;
          event_id: string;
          mode: Database["public"]["Enums"]["payment_mode"];
          operator: "airtel" | "moov" | null;
          amount_fcfa: number;
          currency: "XAF";
          unique_reference: string;
          status: Database["public"]["Enums"]["payment_status"];
          provider: string | null;
          provider_ref: string | null;
          payer_masked: string | null;
          expires_at: Timestamp | null;
          confirmed_at: Timestamp | null;
          applied: boolean;
          late: boolean;
          failure_code: string | null;
          received_amount_fcfa: number | null;
          last_checked_at: Timestamp | null;
          cash_session_id: string | null;
          received_by: string | null;
          created_by: string;
          created_at: Timestamp;
          updated_at: Timestamp;
          payment_method_id: string | null;
          transaction_id: string | null;
          sender_hash: string | null;
          declared_paid_at: Timestamp | null;
          declared_at: Timestamp | null;
          declaration_count: number;
          verified_by: string | null;
          verified_at: Timestamp | null;
          decision_note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payment_methods: {
        Row: {
          id: string;
          event_id: string;
          operator: "airtel" | "moov";
          phone_e164: string;
          beneficiary_name: string;
          instructions: string | null;
          active: boolean;
          updated_by: string | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payment_proofs: {
        Row: {
          id: string;
          payment_id: string;
          storage_path: string;
          content_type: "image/jpeg" | "image/png" | "image/webp";
          size_bytes: number;
          uploaded_by: string;
          created_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      organizer_applications: {
        Row: {
          admins_notified_at: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          id: string;
          organization_id: string | null;
          organization_name: string;
          profile_id: string;
          status: Database["public"]["Enums"]["organizer_application_status"];
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "organizer_applications_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_email_grace: {
        Row: { created_at: string; notified_at: string | null; profile_id: string; until: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      receipts: {
        Row: {
          id: string;
          event_id: string;
          number: number;
          payment_id: string;
          registration_id: string;
          amount_fcfa: number;
          issued_at: Timestamp;
          issued_by: string | null;
          verification_code: string;
          snapshot: Json;
          status: "issued" | "voided";
          void_reason: string | null;
          voided_at: Timestamp | null;
          voided_by: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      tickets: {
        Row: {
          id: string;
          registration_id: string;
          event_id: string;
          session_id: string;
          participant_id: string;
          status: Database["public"]["Enums"]["ticket_status"];
          token_hash: string | null;
          issued_at: Timestamp;
          activated_at: Timestamp | null;
          used_at: Timestamp | null;
          revoked_at: Timestamp | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      checkin_devices: {
        Row: {
          id: string;
          event_id: string;
          agent_id: string;
          label: string;
          clock_offset_ms: number | null;
          enrolled_at: Timestamp;
          last_seen_at: Timestamp | null;
          revoked_at: Timestamp | null;
          revoked_by: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      checkin_scans: {
        Row: {
          scan_id: string;
          device_id: string;
          event_id: string;
          ticket_id: string | null;
          session_id: string | null;
          gate: string;
          agent_id: string;
          scanned_at: Timestamp;
          received_at: Timestamp;
          outcome: Database["public"]["Enums"]["checkin_outcome"];
          reason: string | null;
          is_first: boolean;
          note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_risks: {
        Row: {
          id: string;
          event_id: string;
          library_id: string | null;
          category: string;
          title: string;
          probability: number;
          impact: number;
          score: number;
          prevention: string;
          plan_b: string;
          status: Database["public"]["Enums"]["risk_status"];
          owner_id: string | null;
          note: string | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_incidents: {
        Row: {
          id: string;
          event_id: string;
          risk_id: string | null;
          title: string;
          description: string | null;
          severity: Database["public"]["Enums"]["incident_severity"];
          status: Database["public"]["Enums"]["incident_status"];
          reported_by: string;
          created_at: Timestamp;
          resolved_at: Timestamp | null;
          resolved_by: string | null;
          resolution: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      checkin_incidents: {
        Row: {
          id: string;
          event_id: string;
          kind: Database["public"]["Enums"]["checkin_incident_kind"];
          ticket_id: string | null;
          scan_id: string | null;
          other_scan_id: string | null;
          device_id: string | null;
          note: string | null;
          created_at: Timestamp;
          resolved_at: Timestamp | null;
          resolved_by: string | null;
          resolution: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      ticket_revocations: {
        Row: {
          id: string;
          ticket_id: string;
          reason: Database["public"]["Enums"]["ticket_revocation_reason"];
          note: string | null;
          revoked_by: string | null;
          replaced_by: string | null;
          at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      refund_requests: {
        Row: {
          id: string;
          payment_id: string;
          registration_id: string;
          event_id: string;
          amount_fcfa: number;
          reason: Database["public"]["Enums"]["refund_reason"];
          note: string | null;
          priority: boolean;
          status: Database["public"]["Enums"]["refund_status"];
          requested_by: string | null;
          first_approver: string | null;
          first_approved_at: Timestamp | null;
          second_approver: string | null;
          second_approved_at: Timestamp | null;
          rejected_by: string | null;
          rejected_at: Timestamp | null;
          rejection_note: string | null;
          refunded_by: string | null;
          refunded_at: Timestamp | null;
          refund_reference: string | null;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cash_sessions: {
        Row: {
          id: string;
          event_id: string;
          agent_id: string;
          opened_at: Timestamp;
          closed_at: Timestamp | null;
          closed_by: string | null;
          expected_fcfa: number | null;
          counted_fcfa: number | null;
          note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payment_settings: {
        Row: {
          organization_id: string;
          refund_double_validation_fcfa: number;
          refund_daily_cap_fcfa: number;
          cash_gap_alert_fcfa: number;
          manual_payment_hours: number;
          receipt_mentions: string | null;
          updated_by: string | null;
          updated_at: Timestamp;
        };
        Insert: never;
        Update: never;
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
      create_payment: {
        Args: { p_registration_id: string; p_operator: string; p_payer_masked: string; p_provider: string };
        Returns: {
          ok: boolean;
          code: string;
          payment_id: string | null;
          unique_reference: string | null;
          amount_fcfa: number | null;
          expires_at: Timestamp | null;
        }[];
      };
      confirm_free_registration: {
        Args: { p_registration_id: string };
        Returns: { ok: boolean; code: string; payment_id: string | null }[];
      };
      apply_webhook_event: {
        Args: {
          p_provider: string;
          p_event_id: string;
          p_reference: string;
          p_outcome: string;
          p_amount: number;
          p_currency: string;
          p_provider_ref: string | null;
          p_payload: Json;
        };
        Returns: { decision: string; payment_id: string | null }[];
      };
      apply_status_check: {
        Args: {
          p_reference: string;
          p_outcome: string;
          p_amount: number | null;
          p_currency: string | null;
          p_provider_ref: string | null;
          p_raw: Json;
        };
        Returns: { decision: string; payment_id: string | null }[];
      };
      record_payment_initiation: {
        Args: {
          p_payment_id: string;
          p_provider_ref: string | null;
          p_failed: boolean;
          p_failure_code: string | null;
          p_raw: Json;
        };
        Returns: undefined;
      };
      payments_to_reconcile: {
        Args: { p_limit?: number };
        Returns: {
          payment_id: string;
          unique_reference: string;
          provider: string;
          provider_ref: string | null;
          amount_fcfa: number;
          status: Database["public"]["Enums"]["payment_status"];
          created_at: Timestamp;
        }[];
      };
      expire_pending_payments: { Args: Record<never, never>; Returns: number };
      record_webhook_rejection: {
        Args: { p_provider: string; p_reason: string };
        Returns: { alert: boolean }[];
      };
      set_payment_settings: {
        Args: {
          p_organization_id: string;
          p_double_validation_fcfa: number;
          p_daily_cap_fcfa: number;
          p_cash_gap_alert_fcfa: number;
        };
        Returns: undefined;
      };
      risks_instantiate: { Args: { p_event_id: string }; Returns: number };
      risk_add: {
        Args: {
          p_event_id: string;
          p_category: string;
          p_title: string;
          p_probability: number;
          p_impact: number;
          p_prevention?: string;
          p_plan_b?: string;
        };
        Returns: string;
      };
      risk_update: {
        Args: {
          p_risk_id: string;
          p_probability?: number;
          p_impact?: number;
          p_status?: Database["public"]["Enums"]["risk_status"];
          p_owner_id?: string;
          p_note?: string;
        };
        Returns: undefined;
      };
      incident_create: {
        Args: {
          p_event_id: string;
          p_title: string;
          p_description?: string;
          p_severity?: Database["public"]["Enums"]["incident_severity"];
          p_risk_id?: string;
        };
        Returns: string;
      };
      incident_resolve: { Args: { p_incident_id: string; p_resolution: string }; Returns: undefined };
      participants_list: {
        Args: {
          p_event_id: string;
          p_search?: string;
          p_category_id?: string;
          p_status?: Database["public"]["Enums"]["registration_status"];
          p_limit?: number;
          p_offset?: number;
        };
        Returns: {
          registration_id: string;
          ref: string;
          last_name: string;
          first_name: string;
          age: number | null;
          sex: Database["public"]["Enums"]["sex"];
          category: string;
          status: Database["public"]["Enums"]["registration_status"];
          phone_masked: string | null;
          total: number;
        }[];
      };
      event_registration_rows: {
        Args: { p_event_id: string };
        Returns: { status: Database["public"]["Enums"]["registration_status"]; created_at: Timestamp }[];
      };
      participants_statistics: {
        Args: { p_event_id: string };
        Returns: {
          category: string;
          status: Database["public"]["Enums"]["registration_status"] | null;
          sex: string;
          age_band: string;
          n: number;
        }[];
      };
      log_export: { Args: { p_event_id: string; p_type: string; p_rows: number }; Returns: undefined };
      platform_health: { Args: Record<string, never>; Returns: Json };
      audit_search: {
        Args: {
          p_category?: Database["public"]["Enums"]["audit_category"];
          p_action?: string;
          p_actor?: string;
          p_from?: string;
          p_to?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: {
          id: number;
          at: Timestamp;
          category: Database["public"]["Enums"]["audit_category"];
          action: string;
          actor_id: string | null;
          actor_role: string | null;
          target_type: string | null;
          target_id: string | null;
          meta: Json | null;
          total: number;
        }[];
      };
      my_email_status: {
        Args: Record<never, never>;
        Returns: {
          email: string | null;
          verified: boolean;
          grace_until: string | null;
          pending_email: string | null;
          staff: boolean;
        }[];
      };
      record_organizer_application: {
        Args: { p_profile_id: string; p_organization_name: string };
        Returns: undefined;
      };
      decide_organizer_application: {
        Args: { p_id: string; p_approve: boolean; p_note?: string };
        Returns: { ok: boolean; code: string; organization_id: string | null }[];
      };
      staff_accounts_list: {
        Args: { p_search?: string; p_limit?: number; p_offset?: number };
        Returns: {
          profile_id: string;
          first_name: string | null;
          last_name: string | null;
          email: string | null;
          phone_masked: string | null;
          roles: Json;
          suspended: boolean;
          last_sign_in_at: Timestamp | null;
          total: number;
        }[];
      };
      staff_account_grant: {
        Args: { p_identifier: string; p_organization_id: string; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: string;
      };
      staff_account_change_role: {
        Args: { p_member_id: string; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      staff_account_revoke: { Args: { p_member_id: string }; Returns: undefined };
      org_team_list: {
        Args: { p_organization_id: string };
        Returns: {
          profile_id: string;
          first_name: string | null;
          last_name: string | null;
          email: string | null;
          email_confirmed: boolean;
          roles: Json;
          suspended: boolean;
        }[];
      };
      org_team_grant: {
        Args: { p_organization_id: string; p_identifier: string; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: string;
      };
      org_team_change_role: {
        Args: { p_member_id: string; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      org_team_revoke: { Args: { p_member_id: string }; Returns: undefined };
      staff_account_set_suspended: {
        Args: { p_profile_id: string; p_suspended: boolean; p_reason?: string };
        Returns: undefined;
      };
      log_payments_export: { Args: { p_event_id: string; p_rows: number }; Returns: undefined };
      desk_lookup: {
        Args: { p_event_id: string; p_query: string };
        Returns: {
          registration_id: string;
          desk_code: string;
          participant_label: string;
          category_label: string;
          amount_fcfa: number;
          status: Database["public"]["Enums"]["registration_status"];
          reserved_until: Timestamp | null;
        }[];
      };
      open_cash_session: {
        Args: { p_event_id: string };
        Returns: { ok: boolean; code: string; session_id: string }[];
      };
      record_cash_payment: {
        Args: { p_registration_id: string };
        Returns: {
          ok: boolean;
          code: string;
          payment_id: string | null;
          receipt_number: number | null;
          amount_fcfa: number | null;
        }[];
      };
      cash_session_book: {
        Args: { p_session_id: string };
        Returns: {
          receipt_number: number;
          payment_id: string;
          amount_fcfa: number;
          collected_at: Timestamp;
          participant_label: string;
          desk_code: string;
        }[];
      };
      set_payment_method: {
        Args: {
          p_event_id: string;
          p_operator: "airtel" | "moov";
          p_phone_e164: string;
          p_beneficiary: string;
          p_instructions: string | null;
          p_active: boolean;
        };
        Returns: string;
      };
      set_receipt_mentions: { Args: { p_event_id: string; p_mentions: string | null }; Returns: undefined };
      start_manual_payment: {
        Args: { p_registration_id: string };
        Returns: { ok: boolean; code: string; payment_id: string | null }[];
      };
      declare_manual_payment: {
        Args: {
          p_payment_id: string;
          p_operator: "airtel" | "moov";
          p_sender_masked: string;
          p_sender_hash: string;
          p_transaction_id: string;
          p_paid_at: Timestamp;
        };
        Returns: { ok: boolean; code: string }[];
      };
      verify_manual_payment: {
        Args: {
          p_payment_id: string;
          p_decision: "confirm" | "reject" | "needs_info";
          p_received?: number | null;
          p_note?: string | null;
          p_accept_difference?: boolean;
        };
        Returns: { ok: boolean; code: string; decision: string | null }[];
      };
      manual_payments_to_verify: {
        Args: { p_event_id?: string | null; p_operator?: string | null; p_limit?: number };
        Returns: {
          payment_id: string;
          event_id: string;
          event_name: string;
          registration_id: string;
          participant_name: string;
          registration_status: string;
          documents_ok: boolean;
          amount_fcfa: number;
          operator: "airtel" | "moov";
          payer_masked: string | null;
          transaction_id: string;
          declared_paid_at: Timestamp;
          declared_at: Timestamp;
          declaration_count: number;
          unique_reference: string;
          has_proof: boolean;
          same_sender: number;
          self_file: boolean;
        }[];
      };
      record_payment_proof: {
        Args: { p_payment_id: string; p_user_id: string; p_path: string; p_content_type: string; p_size: number };
        Returns: string;
      };
      void_receipt: { Args: { p_receipt_id: string; p_reason: string }; Returns: { ok: boolean; code: string }[] };
      verify_receipt: {
        Args: { p_code: string };
        Returns: {
          valid: boolean;
          number: number;
          amount_fcfa: number;
          event_name: string;
          issued_at: Timestamp;
          voided: boolean;
        }[];
      };
      receipt_for_print: {
        Args: { p_payment_id: string };
        Returns: {
          number: number;
          event_name: string;
          amount_fcfa: number;
          issued_at: Timestamp;
          mode: Database["public"]["Enums"]["payment_mode"];
          unique_reference: string;
          participant_label: string;
          category_label: string;
          desk_code: string;
        }[];
      };
      close_cash_session: {
        Args: { p_session_id: string; p_counted_fcfa: number; p_note?: string | null };
        Returns: {
          ok: boolean;
          code: string;
          expected_fcfa: number | null;
          counted_fcfa: number | null;
          gap_fcfa: number | null;
        }[];
      };
      finance_settle_payment: {
        Args: { p_payment_id: string; p_action: string; p_reason: string; p_provider_ref?: string | null };
        Returns: { ok: boolean; code: string; decision: string | null }[];
      };
      request_refund: {
        Args: {
          p_payment_id: string;
          p_reason: Database["public"]["Enums"]["refund_reason"];
          p_note?: string | null;
          p_amount?: number | null;
        };
        Returns: { ok: boolean; code: string; refund_id: string | null }[];
      };
      approve_refund: {
        Args: { p_refund_id: string };
        Returns: { ok: boolean; code: string; status: Database["public"]["Enums"]["refund_status"] | null }[];
      };
      reissue_ticket: {
        Args: { p_registration_id: string };
        Returns: { ok: boolean; code: string; ticket_id: string | null }[];
      };
      revoke_ticket: {
        Args: {
          p_ticket_id: string;
          p_reason: Database["public"]["Enums"]["ticket_revocation_reason"];
          p_note: string;
        };
        Returns: { ok: boolean; code: string }[];
      };
      checkin_overview: { Args: { p_event_id: string }; Returns: Json };
      checkin_attendance_sheet: {
        Args: { p_event_id: string };
        Returns: {
          category: string;
          last_name: string;
          first_name: string;
          age: number | null;
          ref: string;
          session_name: string;
          status: Database["public"]["Enums"]["ticket_status"];
          first_at: Timestamp | null;
        }[];
      };
      checkin_enroll_device: { Args: { p_event_id: string; p_label: string }; Returns: string };
      revoke_checkin_device: { Args: { p_device_id: string }; Returns: undefined };
      set_checkin_supervisor_pin: {
        Args: { p_event_id: string; p_hash: string; p_salt: string; p_iterations: number };
        Returns: undefined;
      };
      checkin_manifest: { Args: { p_device_id: string }; Returns: Json };
      checkin_sync: {
        Args: { p_device_id: string; p_scans: Json; p_clock_offset_ms?: number | null };
        Returns: Json;
      };
      resolve_checkin_incident: { Args: { p_incident_id: string; p_resolution: string }; Returns: undefined };
      notifications_queue_reminders: { Args: { p_at?: string }; Returns: number };
      notifications_claim: {
        Args: { p_limit?: number };
        Returns: {
          id: string;
          kind: string;
          channel: "sms" | "email";
          audience: "self" | "guardian";
          registration_id: string | null;
          event_id: string | null;
          vars: Json;
          attempts: number;
          phone: string | null;
          email: string | null;
        }[];
      };
      notifications_mark: { Args: { p_id: string; p_result: string; p_error?: string | null }; Returns: string };
      notifications_housekeeping: { Args: Record<string, never>; Returns: number };
      notification_journal: {
        Args: { p_event_id: string; p_limit?: number };
        Returns: {
          id: string;
          kind: string;
          channel: "sms" | "email";
          status: "queued" | "sent" | "failed" | "skipped";
          attempts: number;
          created_at: Timestamp;
          sent_at: Timestamp | null;
          error_code: string | null;
          skipped_reason: string | null;
        }[];
      };
      set_promotional_consent: { Args: { p_granted: boolean }; Returns: undefined };
      set_notification_preference: {
        Args: { p_category: string; p_in_app: boolean; p_email: boolean };
        Returns: undefined;
      };
      notify_profile: {
        Args: { p_profile_id: string; p_kind: string; p_object_key: string; p_payload?: Json };
        Returns: undefined;
      };
      record_ticket_token: { Args: { p_ticket_id: string; p_token_hash: string }; Returns: undefined };
      ticket_check: {
        Args: { p_ticket_id: string; p_session_id: string };
        Returns: {
          found: boolean;
          status: Database["public"]["Enums"]["ticket_status"] | null;
          session_matches: boolean | null;
          event_id: string | null;
          registration_status: Database["public"]["Enums"]["registration_status"] | null;
        }[];
      };
      reject_refund: { Args: { p_refund_id: string; p_note: string }; Returns: { ok: boolean; code: string }[] };
      mark_refunded: {
        Args: { p_refund_id: string; p_reference: string };
        Returns: { ok: boolean; code: string }[];
      };
    };
    Enums: {
      organizer_application_status: "pending" | "approved" | "rejected";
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
      payment_status:
        | "pending"
        | "confirmed"
        | "failed"
        | "expired"
        | "mismatch"
        | "awaiting_payment"
        | "declared"
        | "needs_info"
        | "rejected";
      payment_mode: "mobile_money" | "cash" | "free" | "manual";
      ticket_status: "pending" | "active" | "used" | "revoked";
      checkin_outcome: "accepted" | "duplicate" | "refused" | "pending" | "override";
      risk_status: "open" | "mitigating" | "accepted" | "closed";
      incident_severity: "low" | "medium" | "high" | "critical";
      incident_status: "open" | "resolved";
      checkin_incident_kind: "double_pass" | "override" | "unknown_ticket" | "clock_skew";
      ticket_revocation_reason: "reissued" | "refunded" | "cancelled" | "fraud" | "correction";
      refund_status: "requested" | "awaiting_second" | "approved" | "rejected" | "refunded";
      refund_reason:
        | "late_no_seat"
        | "double_payment"
        | "registration_closed"
        | "amount_mismatch"
        | "event_cancelled"
        | "medical"
        | "error"
        | "other";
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

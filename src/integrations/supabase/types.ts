export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      admin_impersonation_log: {
        Row: {
          admin_user_id: string
          ended_at: string | null
          host_user_id: string
          id: string
          ip_address: string | null
          started_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          ended_at?: string | null
          host_user_id: string
          id?: string
          ip_address?: string | null
          started_at?: string
          user_agent?: string | null
        }
        Update: {
          admin_user_id?: string
          ended_at?: string | null
          host_user_id?: string
          id?: string
          ip_address?: string | null
          started_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      booking_host_audit: {
        Row: {
          action: string
          booking_id: string
          created_at: string
          details: string | null
          host_id: string
          id: string
          performed_by: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          booking_id: string
          created_at?: string
          details?: string | null
          host_id: string
          id?: string
          performed_by?: string | null
        }
        Update: {
          action?: string
          booking_id?: string
          created_at?: string
          details?: string | null
          host_id?: string
          id?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_host_audit_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_hosts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assigned_at: string | null
          booking_id: string
          created_at: string | null
          host_id: string
          id: string
          locked_bonus_per_night: number | null
          locked_rate: number | null
          paid_amount: number | null
          paid_at: string | null
          paid_by: string | null
          responded_at: string | null
          response: Database["public"]["Enums"]["booking_response"] | null
          students_assigned: number | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_at?: string | null
          booking_id: string
          created_at?: string | null
          host_id: string
          id?: string
          locked_bonus_per_night?: number | null
          locked_rate?: number | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          responded_at?: string | null
          response?: Database["public"]["Enums"]["booking_response"] | null
          students_assigned?: number | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_at?: string | null
          booking_id?: string
          created_at?: string | null
          host_id?: string
          id?: string
          locked_bonus_per_night?: number | null
          locked_rate?: number | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          responded_at?: string | null
          response?: Database["public"]["Enums"]["booking_response"] | null
          students_assigned?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_hosts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_hosts_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      bookings: {
        Row: {
          arrival_date: string
          bed_type: Database["public"]["Enums"]["bed_type"] | null
          booking_reference: string
          country_of_students: string
          created_at: string | null
          created_by: string
          departure_date: string
          id: string
          location: string
          notes: string | null
          number_of_nights: number | null
          number_of_students: number | null
          status: Database["public"]["Enums"]["booking_status"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          arrival_date: string
          bed_type?: Database["public"]["Enums"]["bed_type"] | null
          booking_reference: string
          country_of_students: string
          created_at?: string | null
          created_by: string
          departure_date: string
          id?: string
          location: string
          notes?: string | null
          number_of_nights?: never
          number_of_students?: number | null
          status?: Database["public"]["Enums"]["booking_status"] | null
          updated_at?: string | null
        }
        Update: {
          arrival_date?: string
          bed_type?: Database["public"]["Enums"]["bed_type"] | null
          booking_reference?: string
          country_of_students?: string
          created_at?: string | null
          created_by?: string
          departure_date?: string
          id?: string
          location?: string
          notes?: string | null
          number_of_nights?: never
          number_of_students?: number | null
          status?: Database["public"]["Enums"]["booking_status"] | null
          updated_at?: string | null
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          booking_id: string | null
          email_type: string
          error_message: string | null
          id: string
          recipient_email: string
          sent_at: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          email_type: string
          error_message?: string | null
          id?: string
          recipient_email: string
          sent_at?: string
          status: string
          subject: string
        }
        Update: {
          booking_id?: string | null
          email_type?: string
          error_message?: string | null
          id?: string
          recipient_email?: string
          sent_at?: string
          status?: string
          subject?: string
        }
        Relationships: []
      }
      host_away_dates: {
        Row: {
          created_at: string
          end_date: string
          host_id: string
          id: string
          note: string | null
          start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          host_id: string
          id?: string
          note?: string | null
          start_date: string
        }
        Update: {
          created_at?: string
          end_date?: string
          host_id?: string
          id?: string
          note?: string | null
          start_date?: string
        }
        Relationships: []
      }
      host_location_bonuses: {
        Row: {
          bonus_per_night: number
          created_at: string | null
          host_id: string
          id: string
          location: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          bonus_per_night?: number
          created_at?: string | null
          host_id: string
          id?: string
          location: string
          updated_at?: string | null
        }
        Update: {
          bonus_per_night?: number
          created_at?: string | null
          host_id?: string
          id?: string
          location?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "host_location_bonuses_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      locations: {
        Row: {
          code: string | null
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          booking_id: string | null
          created_at: string | null
          id: string
          message: string
          read: boolean | null
          title: string
          type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string | null
          id?: string
          message: string
          read?: boolean | null
          title: string
          type?: string | null
          user_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string | null
          id?: string
          message?: string
          read?: boolean | null
          title?: string
          type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          created_at: string | null
          email: string
          full_name: string
          handbook_downloaded: boolean | null
          has_completed_tour: boolean | null
          id: string
          is_active: boolean | null
          max_students_capacity: number | null
          must_reset_password: boolean | null
          pets: string | null
          phone: string | null
          preferred_gender: Database["public"]["Enums"]["preferred_gender"]
          preferred_locations: string[] | null
          rate_per_student_per_night: number | null
          role: Database["public"]["Enums"]["user_role"]
          shared_bed_capacity: number | null
          single_bed_capacity: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string | null
          email: string
          full_name: string
          handbook_downloaded?: boolean | null
          has_completed_tour?: boolean | null
          id?: string
          is_active?: boolean | null
          max_students_capacity?: number | null
          must_reset_password?: boolean | null
          pets?: string | null
          phone?: string | null
          preferred_gender?: Database["public"]["Enums"]["preferred_gender"]
          preferred_locations?: string[] | null
          rate_per_student_per_night?: number | null
          role?: Database["public"]["Enums"]["user_role"]
          shared_bed_capacity?: number | null
          single_bed_capacity?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          address?: string | null
          created_at?: string | null
          email?: string
          full_name?: string
          handbook_downloaded?: boolean | null
          has_completed_tour?: boolean | null
          id?: string
          is_active?: boolean | null
          max_students_capacity?: number | null
          must_reset_password?: boolean | null
          pets?: string | null
          phone?: string | null
          preferred_gender?: Database["public"]["Enums"]["preferred_gender"]
          preferred_locations?: string[] | null
          rate_per_student_per_night?: number | null
          role?: Database["public"]["Enums"]["user_role"]
          shared_bed_capacity?: number | null
          single_bed_capacity?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      host_bonus_for: {
        Args: { _host_id: string; _location: string }
        Returns: number
      }
      rename_location: {
        Args: { _id: string; _new_name: string }
        Returns: undefined
      }
      get_hosts_last_sign_in: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_sign_in_at: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      restore_host_last_sign_in: {
        Args: { _last_sign_in_at: string; _user_id: string }
        Returns: undefined
      }
      update_own_profile: {
        Args: {
          _address?: string
          _full_name?: string
          _handbook_downloaded?: boolean
          _has_completed_tour?: boolean
          _pets?: string
          _phone?: string
          _preferred_locations?: string[]
          _shared_bed_capacity?: number
          _single_bed_capacity?: number
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "host"
      bed_type: "single_beds_only" | "shared_beds"
      booking_response: "pending" | "accepted" | "declined"
      booking_status: "pending" | "confirmed" | "cancelled" | "completed"
      preferred_gender: "boys" | "girls" | "either"
      user_role: "admin" | "host"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "host"],
      bed_type: ["single_beds_only", "shared_beds"],
      booking_response: ["pending", "accepted", "declined"],
      booking_status: ["pending", "confirmed", "cancelled", "completed"],
      preferred_gender: ["boys", "girls", "either"],
      user_role: ["admin", "host"],
    },
  },
} as const

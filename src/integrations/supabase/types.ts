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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      derivations: {
        Row: {
          chapter: string
          chapter_no: number | null
          class_level: number
          created_at: string
          file_path: string
          id: string
          position: number | null
          subject: string
          title: string
        }
        Insert: {
          chapter: string
          chapter_no?: number | null
          class_level: number
          created_at?: string
          file_path: string
          id?: string
          position?: number | null
          subject: string
          title: string
        }
        Update: {
          chapter?: string
          chapter_no?: number | null
          class_level?: number
          created_at?: string
          file_path?: string
          id?: string
          position?: number | null
          subject?: string
          title?: string
        }
        Relationships: []
      }
      narrated_solutions: {
        Row: {
          chapter: string
          chapter_no: number | null
          class_level: number
          created_at: string
          id: string
          subject: string
          title: string
          youtube_id: string
        }
        Insert: {
          chapter: string
          chapter_no?: number | null
          class_level: number
          created_at?: string
          id?: string
          subject: string
          title: string
          youtube_id: string
        }
        Update: {
          chapter?: string
          chapter_no?: number | null
          class_level?: number
          created_at?: string
          id?: string
          subject?: string
          title?: string
          youtube_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          class_level: string | null
          created_at: string
          full_name: string
          id: string
          photo_url: string | null
          school: string | null
          streak_days: number
          subjects: string[]
          target_score: number
          updated_at: string
        }
        Insert: {
          class_level?: string | null
          created_at?: string
          full_name?: string
          id: string
          photo_url?: string | null
          school?: string | null
          streak_days?: number
          subjects?: string[]
          target_score?: number
          updated_at?: string
        }
        Update: {
          class_level?: string | null
          created_at?: string
          full_name?: string
          id?: string
          photo_url?: string | null
          school?: string | null
          streak_days?: number
          subjects?: string[]
          target_score?: number
          updated_at?: string
        }
        Relationships: []
      }
      pyq_papers: {
        Row: {
          chapter: string | null
          class_level: number
          created_at: string
          exam: string
          id: string
          paper_path: string
          solution_path: string | null
          subject: string
          title: string | null
          year: string
        }
        Insert: {
          chapter?: string | null
          class_level: number
          created_at?: string
          exam: string
          id?: string
          paper_path: string
          solution_path?: string | null
          subject: string
          title?: string | null
          year: string
        }
        Update: {
          chapter?: string | null
          class_level?: number
          created_at?: string
          exam?: string
          id?: string
          paper_path?: string
          solution_path?: string | null
          subject?: string
          title?: string | null
          year?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      viva_answers: {
        Row: {
          answered_at: string
          chapter: string | null
          feedback: string | null
          follow_up_answer: string | null
          follow_up_question: string | null
          grader: string | null
          id: string
          is_correct: boolean | null
          question: string
          question_id: number
          question_number: number | null
          score: number | null
          score_before_follow_up: number | null
          score_before_teacher: number | null
          session_id: string
          student_answer: string
          teacher_reason: string | null
          topic: string | null
          user_id: string
        }
        Insert: {
          answered_at?: string
          chapter?: string | null
          feedback?: string | null
          follow_up_answer?: string | null
          follow_up_question?: string | null
          grader?: string | null
          id?: string
          is_correct?: boolean | null
          question: string
          question_id: number
          question_number?: number | null
          score?: number | null
          score_before_follow_up?: number | null
          score_before_teacher?: number | null
          session_id: string
          student_answer: string
          teacher_reason?: string | null
          topic?: string | null
          user_id: string
        }
        Update: {
          answered_at?: string
          chapter?: string | null
          feedback?: string | null
          follow_up_answer?: string | null
          follow_up_question?: string | null
          grader?: string | null
          id?: string
          is_correct?: boolean | null
          question?: string
          question_id?: number
          question_number?: number | null
          score?: number | null
          score_before_follow_up?: number | null
          score_before_teacher?: number | null
          session_id?: string
          student_answer?: string
          teacher_reason?: string | null
          topic?: string | null
          user_id?: string
        }
        Relationships: []
      }
      viva_flags: {
        Row: {
          at: string
          detail: string | null
          id: number
          kind: string
          question_number: number | null
          session_id: string
          user_id: string
        }
        Insert: {
          at?: string
          detail?: string | null
          id?: never
          kind: string
          question_number?: number | null
          session_id: string
          user_id: string
        }
        Update: {
          at?: string
          detail?: string | null
          id?: never
          kind?: string
          question_number?: number | null
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      viva_mark_changes: {
        Row: {
          answer_id: string
          changed_at: string
          changed_by: string
          id: string
          new_score: number
          old_score: number | null
          question: string
          reason: string
          session_id: string
          student_id: string
        }
        Insert: {
          answer_id: string
          changed_at?: string
          changed_by: string
          id?: string
          new_score: number
          old_score?: number | null
          question: string
          reason: string
          session_id: string
          student_id: string
        }
        Update: {
          answer_id?: string
          changed_at?: string
          changed_by?: string
          id?: string
          new_score?: number
          old_score?: number | null
          question?: string
          reason?: string
          session_id?: string
          student_id?: string
        }
        Relationships: []
      }
      viva_questions: {
        Row: {
          active: boolean
          answer: string
          chapter: string
          chapter_no: number
          concept: string | null
          created_at: string
          diagram_required: boolean
          id: number
          question: string
          source: string
          topic: string
        }
        Insert: {
          active?: boolean
          answer: string
          chapter: string
          chapter_no: number
          concept?: string | null
          created_at?: string
          diagram_required?: boolean
          id?: number
          question: string
          source?: string
          topic: string
        }
        Update: {
          active?: boolean
          answer?: string
          chapter?: string
          chapter_no?: number
          concept?: string | null
          created_at?: string
          diagram_required?: boolean
          id?: number
          question?: string
          source?: string
          topic?: string
        }
        Relationships: []
      }
      viva_sessions: {
        Row: {
          chapters: number[]
          completed_at: string | null
          current_index: number
          correct_count: number | null
          id: string
          overall_feedback: string | null
          overall_score: number | null
          pending: Json | null
          question_ids: number[] | null
          session_id: string
          started_at: string
          status: string
          topics: string[]
          total_questions: number | null
          user_id: string
        }
        Insert: {
          chapters?: number[]
          completed_at?: string | null
          current_index?: number
          correct_count?: number | null
          id?: string
          overall_feedback?: string | null
          overall_score?: number | null
          pending?: Json | null
          question_ids?: number[] | null
          session_id: string
          started_at?: string
          status?: string
          topics?: string[]
          total_questions?: number | null
          user_id: string
        }
        Update: {
          chapters?: number[]
          completed_at?: string | null
          current_index?: number
          correct_count?: number | null
          id?: string
          overall_feedback?: string | null
          overall_score?: number | null
          pending?: Json | null
          question_ids?: number[] | null
          session_id?: string
          started_at?: string
          status?: string
          topics?: string[]
          total_questions?: number | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      viva_change_mark: {
        Args: { p_answer_id: string; p_reason: string; p_score: number }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "student"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "student"],
    },
  },
} as const

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      daily_focus: {
        Row: {
          completed_count: number
          created_at: string
          focus_date: string
          id: string
          needs_update: boolean
          task_id_1: string | null
          task_id_2: string | null
          task_id_3: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_count?: number
          created_at?: string
          focus_date?: string
          id?: string
          needs_update?: boolean
          task_id_1?: string | null
          task_id_2?: string | null
          task_id_3?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_count?: number
          created_at?: string
          focus_date?: string
          id?: string
          needs_update?: boolean
          task_id_1?: string | null
          task_id_2?: string | null
          task_id_3?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      knowledge_items: {
        Row: {
          created_at: string
          id: string
          stage: string
          title: string
          updated_at: string
          url: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          stage?: string
          title: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          stage?: string
          title?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      knowledge_tags: {
        Row: {
          knowledge_id: string
          tag_id: string
        }
        Insert: {
          knowledge_id: string
          tag_id: string
        }
        Update: {
          knowledge_id?: string
          tag_id?: string
        }
        Relationships: []
      }
      memos: {
        Row: {
          created_at: string
          id: string
          sorted: string
          unsorted: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          sorted?: string
          unsorted?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          sorted?: string
          unsorted?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sorting_candidates: {
        Row: {
          applied_at: string | null
          created_at: string
          due_type: string | null
          id: string
          kind: string
          status: string
          suggested_type: string
          title: string
          user_id: string
        }
        Insert: {
          applied_at?: string | null
          created_at?: string
          due_type?: string | null
          id?: string
          kind: string
          status?: string
          suggested_type: string
          title: string
          user_id: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          due_type?: string | null
          id?: string
          kind?: string
          status?: string
          suggested_type?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      task_scores: {
        Row: {
          created_at: string
          dislike_score: number | null
          evaluated_at: string
          focus_needed: string | null
          id: string
          impact_score: number
          priority_score: number
          task_id: string
          urgency_score: number
          user_id: string
        }
        Insert: {
          created_at?: string
          dislike_score?: number | null
          evaluated_at?: string
          focus_needed?: string | null
          id?: string
          impact_score?: number
          priority_score?: number
          task_id: string
          urgency_score?: number
          user_id: string
        }
        Update: {
          created_at?: string
          dislike_score?: number | null
          evaluated_at?: string
          focus_needed?: string | null
          id?: string
          impact_score?: number
          priority_score?: number
          task_id?: string
          urgency_score?: number
          user_id?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          category: string
          completed_at: string | null
          completed_next_steps: Json
          completion_criteria: string | null
          created_at: string
          due_at: string | null
          due_type: string
          estimate_min: number | null
          id: string
          last_touched_at: string | null
          next_step: string | null
          priority_score: number | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: string
          completed_at?: string | null
          completed_next_steps?: Json
          completion_criteria?: string | null
          created_at?: string
          due_at?: string | null
          due_type?: string
          estimate_min?: number | null
          id?: string
          last_touched_at?: string | null
          next_step?: string | null
          priority_score?: number | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          completed_at?: string | null
          completed_next_steps?: Json
          completion_criteria?: string | null
          created_at?: string
          due_at?: string | null
          due_type?: string
          estimate_min?: number | null
          id?: string
          last_touched_at?: string | null
          next_step?: string | null
          priority_score?: number | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      today_schedules: {
        Row: {
          created_at: string
          id: string
          schedule_date: string
          time_slot: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          schedule_date?: string
          time_slot: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          schedule_date?: string
          time_slot?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string
          id: string
          profile_memo: string
          profile_summary: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_memo?: string
          profile_summary?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_memo?: string
          profile_summary?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          created_at: string
          google_account_id: string | null
          google_access_token: string | null
          google_refresh_token: string | null
          google_token_expires_at: string | null
          id: string
          name: string
          settings: Json | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          google_account_id?: string | null
          google_access_token?: string | null
          google_refresh_token?: string | null
          google_token_expires_at?: string | null
          id?: string
          name?: string
          settings?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          google_account_id?: string | null
          google_access_token?: string | null
          google_refresh_token?: string | null
          google_token_expires_at?: string | null
          id?: string
          name?: string
          settings?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

// ヘルパー型
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"]
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"]

// よく使う型のエイリアス
export type Task = Tables<"tasks">
export type TaskInsert = TablesInsert<"tasks">
export type TaskUpdate = TablesUpdate<"tasks">

export type DailyFocus = Tables<"daily_focus">
export type User = Tables<"users">
export type KnowledgeItem = Tables<"knowledge_items">
export type Memo = Tables<"memos">
export type Tag = Tables<"tags">

// 完了した次の一手の型
export interface CompletedNextStep {
  step: string
  completed_at: string
}

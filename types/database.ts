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
          ai_organized_profile: string
          scoring_prompt: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_memo?: string
          ai_organized_profile?: string
          scoring_prompt?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_memo?: string
          ai_organized_profile?: string
          scoring_prompt?: string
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
      // Phase 2: 新しいテーブル
      todos: {
        Row: {
          id: string
          user_id: string
          title: string
          status: string
          due_date: string | null
          estimate_min: number | null
          next_step: string | null
          priority_score: number | null
          score_breakdown: Json
          created_at: string
          updated_at: string
          last_action_at: string
          completed_at: string | null
          deleted_at: string | null
          project_tag_id: string | null
          reason: string | null
          elapsed_seconds: number
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          status?: string
          due_date?: string | null
          estimate_min?: number | null
          next_step?: string | null
          priority_score?: number | null
          score_breakdown?: Json
          created_at?: string
          updated_at?: string
          last_action_at?: string
          completed_at?: string | null
          deleted_at?: string | null
          project_tag_id?: string | null
          reason?: string | null
          elapsed_seconds?: number
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          status?: string
          due_date?: string | null
          estimate_min?: number | null
          next_step?: string | null
          priority_score?: number | null
          score_breakdown?: Json
          created_at?: string
          updated_at?: string
          last_action_at?: string
          completed_at?: string | null
          deleted_at?: string | null
          project_tag_id?: string | null
          reason?: string | null
          elapsed_seconds?: number
        }
        Relationships: []
      }
      daily_focus_v2: {
        Row: {
          id: string
          user_id: string
          date: string
          todo_ids: string[]
          completed_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          todo_ids: string[]
          completed_count?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          todo_ids?: string[]
          completed_count?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      sorting_candidates_v2: {
        Row: {
          id: string
          user_id: string
          session_id: string | null
          original_text: string
          kind: string
          title: string
          suggested_due_date: string | null
          status: string
          created_at: string
          applied_at: string | null
          project_tag_id: string | null
        }
        Insert: {
          id?: string
          user_id: string
          session_id?: string | null
          original_text: string
          kind: string
          title: string
          suggested_due_date?: string | null
          status?: string
          created_at?: string
          applied_at?: string | null
          project_tag_id?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          session_id?: string | null
          original_text?: string
          kind?: string
          title?: string
          suggested_due_date?: string | null
          status?: string
          created_at?: string
          applied_at?: string | null
          project_tag_id?: string | null
        }
        Relationships: []
      }
      notes: {
        Row: {
          id: string
          user_id: string
          content: string
          pinned: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          content: string
          pinned?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          content?: string
          pinned?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      note_tags: {
        Row: {
          id: string
          user_id: string
          name: string
          color: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          color?: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          color?: string
          created_at?: string
        }
        Relationships: []
      }
      note_tag_links: {
        Row: {
          note_id: string
          tag_id: string
        }
        Insert: {
          note_id: string
          tag_id: string
        }
        Update: {
          note_id?: string
          tag_id?: string
        }
        Relationships: []
      }
      note_project_tag_links: {
        Row: {
          note_id: string
          project_tag_id: string
        }
        Insert: {
          note_id: string
          project_tag_id: string
        }
        Update: {
          note_id?: string
          project_tag_id?: string
        }
        Relationships: []
      }
      raw_memos: {
        Row: {
          id: string
          user_id: string
          content: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          content?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          content?: string
          updated_at?: string
        }
        Relationships: []
      }
      archives: {
        Row: {
          id: string
          user_id: string
          source_type: string
          source_id: string
          title: string
          archive_reason: string
          archived_at: string
          project_tag_id: string | null
          next_step: string | null
          due_date: string | null
          estimate_min: number | null
        }
        Insert: {
          id?: string
          user_id: string
          source_type: string
          source_id: string
          title: string
          archive_reason: string
          archived_at?: string
          project_tag_id?: string | null
          next_step?: string | null
          due_date?: string | null
          estimate_min?: number | null
        }
        Update: {
          id?: string
          user_id?: string
          source_type?: string
          source_id?: string
          title?: string
          archive_reason?: string
          archived_at?: string
          project_tag_id?: string | null
          next_step?: string | null
          due_date?: string | null
          estimate_min?: number | null
        }
        Relationships: []
      }
      project_tags: {
        Row: {
          id: string
          user_id: string
          name: string
          color: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          color?: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          color?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      operation_logs: {
        Row: {
          id: string
          operation_id: string
          user_id: string
          endpoint: string
          method: string
          status_code: number
          response_body: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          operation_id: string
          user_id: string
          endpoint: string
          method: string
          status_code: number
          response_body?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          operation_id?: string
          user_id?: string
          endpoint?: string
          method?: string
          status_code?: number
          response_body?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      google_calendars: {
        Row: {
          id: string
          user_id: string
          calendar_id: string
          name: string
          color: string
          enabled: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          calendar_id: string
          name: string
          color?: string
          enabled?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          calendar_id?: string
          name?: string
          color?: string
          enabled?: boolean
          created_at?: string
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

// ============================================
// Phase 2: New Types (todos, notes, archives)
// ============================================

// Score Breakdown (6-axis scoring)
export interface ScoreBreakdown {
  [key: string]: number  // Json互換インデックスシグネチャ
  due: number
  impact: number
  urgency: number
  ease: number
  project_priority: number
  independence: number
}

export const DEFAULT_SCORE_BREAKDOWN: ScoreBreakdown = {
  due: 0,
  impact: 0,
  urgency: 0,
  ease: 0,
  project_priority: 0,
  independence: 0,
}

// Todo (やるかも)
export type TodoStatus = 'active' | 'waiting' | 'completed' | 'deleted'

export interface Todo {
  id: string
  user_id: string
  title: string
  status: TodoStatus
  due_date: string | null
  estimate_min: number | null
  next_step: string | null
  priority_score: number | null
  score_breakdown: ScoreBreakdown
  created_at: string
  updated_at: string
  last_action_at: string
  completed_at: string | null
  deleted_at: string | null
  project_tag_id: string | null
  reason: string | null
  elapsed_seconds: number
}

export interface TodoInsert {
  id?: string
  user_id: string
  title: string
  status?: TodoStatus
  due_date?: string | null
  estimate_min?: number | null
  next_step?: string | null
  priority_score?: number | null
  score_breakdown?: ScoreBreakdown
  project_tag_id?: string | null
}

export interface TodoUpdate {
  title?: string
  status?: TodoStatus
  due_date?: string | null
  estimate_min?: number | null
  next_step?: string | null
  priority_score?: number | null
  score_breakdown?: ScoreBreakdown
  last_action_at?: string
  completed_at?: string | null
  deleted_at?: string | null
  project_tag_id?: string | null
  reason?: string | null
}

// DailyFocusV2 (3つだけ)
export interface DailyFocusV2 {
  id: string
  user_id: string
  date: string
  todo_ids: string[]
  completed_count: number
  created_at: string
  updated_at: string
}

// Note (ノート)
export interface Note {
  id: string
  user_id: string
  content: string
  pinned: boolean
  created_at: string
  updated_at: string
  // Joined fields (populated by API)
  project_tag_ids?: string[]
  tag_ids?: string[]
}

export interface NoteInsert {
  id?: string
  user_id: string
  content: string
  pinned?: boolean
  project_tag_ids?: string[]
  tag_ids?: string[]
}

export interface NoteUpdate {
  content?: string
  pinned?: boolean
  project_tag_ids?: string[]
  tag_ids?: string[]
}

// NoteTag (ノート専用タグ)
export interface NoteTag {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
}

export interface NoteTagInsert {
  id?: string
  user_id: string
  name: string
  color?: string
}

export interface NoteTagUpdate {
  name?: string
  color?: string
}

// NoteTagLink (ノートとタグの紐付け)
export interface NoteTagLink {
  note_id: string
  tag_id: string
}

// RawMemo (新コンセプト: 雑メモ)
export interface RawMemo {
  id: string
  user_id: string
  content: string
  updated_at: string
}

// Archive (アーカイブ)
export type ArchiveSourceType = 'todo' | 'note' | 'candidate'
export type ArchiveReason = 'completed' | 'forgotten'

export interface Archive {
  id: string
  user_id: string
  source_type: ArchiveSourceType
  source_id: string
  title: string
  archive_reason: ArchiveReason
  archived_at: string
  project_tag_id: string | null
  next_step: string | null
  due_date: string | null
  estimate_min: number | null
}

export interface ArchiveInsert {
  id?: string
  user_id: string
  source_type: ArchiveSourceType
  source_id: string
  title: string
  archive_reason: ArchiveReason
  project_tag_id?: string | null
  next_step?: string | null
  due_date?: string | null
  estimate_min?: number | null
}

// SortingCandidateV2 (新コンセプト: 整理候補)
export interface SortingCandidateV2 {
  id: string
  user_id: string
  session_id: string | null // Phase 3追加: AI整理セッションID
  original_text: string
  kind: 'todo' | 'note'
  title: string
  suggested_due_date: string | null
  status: 'pending' | 'applied' | 'skipped' // Phase 3変更: discarded/restored → skipped
  created_at: string
  applied_at: string | null
  // Phase 5追加
  project_tag_id: string | null // AI提案タグ
}

// ApplyCandidateResponse (Phase 3追加)
export interface ApplyCandidateResponse {
  success: boolean
  data?: {
    created_id?: string
    pending_todo_count: number
    pending_note_count: number
    should_prompt_daily_focus_update: boolean
  }
  error?: {
    code: string
    message: string
  }
}

// NoteProjectTagLink (ノート案件タグリンク)
export interface NoteProjectTagLink {
  note_id: string
  project_tag_id: string
}

// UserProfile
export interface UserProfile {
  id: string
  user_id: string
  profile_memo: string
  ai_organized_profile: string
  scoring_prompt: string
  created_at: string
  updated_at: string
}

export interface UserProfileUpdate {
  profile_memo?: string
  ai_organized_profile?: string
  scoring_prompt?: string
}

// ============================================
// Phase 5: New Types (project_tags, google_calendars)
// ============================================

// ProjectTag (案件タグ)
export interface ProjectTag {
  id: string
  user_id: string
  name: string
  color: string
  sort_order: number
  created_at: string
}

export interface ProjectTagInsert {
  id?: string
  user_id: string
  name: string
  color?: string
  sort_order?: number
}

export interface ProjectTagUpdate {
  name?: string
  color?: string
  sort_order?: number
}

// GoogleCalendar (複数Googleカレンダー)
export interface GoogleCalendar {
  id: string
  user_id: string
  calendar_id: string
  name: string
  color: string
  enabled: boolean
  created_at: string
}

export interface GoogleCalendarInsert {
  id?: string
  user_id: string
  calendar_id: string
  name: string
  color?: string
  enabled?: boolean
}

export interface GoogleCalendarUpdate {
  name?: string
  color?: string
  enabled?: boolean
}

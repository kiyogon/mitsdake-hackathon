/**
 * API Response Types
 * Phase 36: API統一方針
 *
 * このファイルはAPI応答の型定義を集約します。
 * DB型（database.ts）とは別管理し、フロントエンドとバックエンド間の契約を明確にします。
 *
 * 命名規則:
 * - V1*Response: レガシーAPI（/api/*）の応答型
 * - V2*Response: 新API（/api/v2/*）の応答型
 *
 * 注意:
 * - V1 APIは互換性のために残されていますが、新規開発ではV2 APIを使用してください
 * - V1 APIは将来的に非推奨となる予定です
 */

// ==================== Generic Response ====================

/**
 * V2 API の標準応答形式
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

// ==================== V1 API Response Types (Legacy) ====================

/**
 * @deprecated V1 API - 互換性のため残されています。新規開発では V2 API を使用してください。
 * V1 Daily Focus API (/api/daily-focus) の応答型
 */
export interface V1DailyFocusResponse {
  daily_focus: {
    id: string;
    user_id: string;
    date: string;
    task_id_1: string | null;
    task_id_2: string | null;
    task_id_3: string | null;
    todo_ids?: string[];
    created_at: string;
    updated_at: string;
  } | null;
  tasks: V1Task[];
}

/**
 * @deprecated V1 API - 互換性のため残されています。
 * V1 Task 型（/api/tasks の応答で使用）
 */
export interface V1Task {
  id: string;
  user_id: string;
  title: string;
  status: string;
  next_step: string | null;
  due_type: string;
  due_at: string | null;
  due_date?: string | null;
  estimate_min: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  category: string;
  completed_next_steps: string[] | null;
  completion_criteria: string | null;
  last_touched_at: string | null;
  last_action_at?: string;
  priority_score: number | null;
  project_tag_id?: string | null;
  reason?: string | null;
}

/**
 * @deprecated V1 API - 互換性のため残されています。
 * V1 Tasks API (/api/tasks) の応答型
 */
export interface V1TasksResponse {
  tasks: V1Task[];
}

/**
 * V1 Calendar Event 型
 */
export interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

/**
 * @deprecated V1 API - 互換性のため残されています。
 * V1 Calendar Events API (/api/calendar/events) の応答型
 */
export interface V1CalendarResponse {
  events: CalendarEvent[];
  source: "google" | "mock";
}

/**
 * @deprecated V1 API - 互換性のため残されています。
 * V1 Memo API (/api/memo) の応答型
 */
export interface V1MemoResponse {
  unsorted: string;
}

/**
 * V1 Note 型
 */
export interface V1Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * @deprecated V1 API - 互換性のため残されています。
 * V1 Notes API (/api/notes) の応答型
 */
export interface V1NotesResponse {
  notes: V1Note[];
}

/**
 * V1 Knowledge Item 型
 */
export interface V1KnowledgeItem {
  id: string;
  user_id?: string;
  title: string;
  url?: string | null;
  content?: string | null;
  stage: "trial" | "proved";
  pinned?: boolean;
  tags: Array<{ id: string; name: string }>;
  created_at: string;
  updated_at?: string;
}

/**
 * V1 Tag 型
 */
export interface V1Tag {
  id: string;
  name: string;
}

// ==================== V2 API Response Types (Recommended) ====================

/**
 * V2 Todos API (/api/v2/todos) の応答型
 */
export interface V2TodosResponse {
  todos: import("./database").Todo[];
}

/**
 * V2 Todo API (/api/v2/todos/:id) の応答型
 */
export interface V2TodoResponse {
  todo: import("./database").Todo;
}

/**
 * V2 Daily Focus API (/api/v2/daily-focus) の応答型
 */
export interface V2DailyFocusResponse {
  daily_focus: import("./database").DailyFocusV2 | null;
  todos: import("./database").Todo[];
}

/**
 * V2 Notes API (/api/v2/notes) の応答型
 */
export interface V2NotesResponse {
  notes: import("./database").Note[];
}

/**
 * V2 Note API (/api/v2/notes/:id) の応答型
 */
export interface V2NoteResponse {
  note: import("./database").Note;
}

/**
 * V2 Memo API (/api/v2/memo) の応答型
 */
export interface V2MemoResponse {
  memo: import("./database").RawMemo;
}

/**
 * V2 Archives API (/api/v2/archives) の応答型
 */
export interface V2ArchivesResponse {
  archives: import("./database").Archive[];
}

/**
 * V2 Project Tags API (/api/v2/project-tags) の応答型
 */
export interface V2ProjectTagsResponse {
  project_tags: import("./database").ProjectTag[];
}

/**
 * V2 Google Calendars API (/api/v2/google-calendars) の応答型
 */
export interface V2GoogleCalendarsResponse {
  calendars: import("./database").GoogleCalendar[];
}

// ==================== Internal API Response Types ====================

/**
 * Sort Memo API (/api/internal/sort-memo) の応答型
 */
export interface SortMemoResponse {
  candidates: SortingCandidate[];
}

/**
 * Sorting Candidate 型
 */
export interface SortingCandidate {
  id: string;
  kind: "todo" | "note";
  title: string;
  suggested_type: string;
  due_type: string;
  status: "pending" | "applied" | "skipped";
  project_tag_id?: string | null;
}

/**
 * Apply Candidate API (/api/internal/apply-candidate) の応答型
 */
export interface ApplyCandidateResponse {
  action: "todo" | "note" | "forgotten" | "skipped";
  todoId?: string;
  todo?: import("./database").Todo;
  noteId?: string;
  note?: import("./database").Note;
  candidateId?: string;
  pending_todo_count: number;
  pending_note_count: number;
  should_prompt_daily_focus_update: boolean;
}

/**
 * Calc Today Focus API (/api/internal/calc-today-focus) の応答型
 */
export interface CalcTodayFocusResponse {
  message: string;
  date: string;
  focus: Array<{
    id: string;
    title: string;
    score: number;
    nextStep: string | null;
  }>;
  generatedNextSteps: number;
}

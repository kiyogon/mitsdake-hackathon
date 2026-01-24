/**
 * Task/Todo 変換ユーティリティ
 * Phase 34: Task/Todo型統一
 *
 * 以前は以下のファイルに重複実装されていた:
 * - /app/api/tasks/route.ts
 * - /app/api/tasks/[id]/route.ts
 * - /app/api/daily-focus/route.ts
 * - /app/api/internal/calc-today-focus/route.ts
 */

import { Task, Todo } from "@/types/database";
import { computeDueType } from "./due-date";

/**
 * DBのtodosテーブルの行型
 */
export interface TodoRow {
  id: string;
  user_id: string;
  title: string;
  status: string;
  due_date: string | null;
  next_step: string | null;
  elapsed_seconds: number;
  created_at: string;
  updated_at: string;
  last_action_at: string;
  project_tag_id?: string | null;
  reason?: string | null;
  estimate_min?: number | null;
}

/**
 * API応答用のTask形式（旧フォーマット互換）
 */
export interface TaskResponse {
  id: string;
  user_id: string;
  title: string;
  status: string;
  due_date: string | null;
  due_type: string;
  next_step: string | null;
  elapsed_seconds: number;
  created_at: string;
  updated_at: string;
  last_action_at: string;
  last_touched_at: string;
  estimate_min: number | null;
  category: string;
  completion_criteria: string | null;
  project_tag_id?: string | null;
  reason?: string | null;
}

/**
 * TodoステータスをDBのステータスに正規化
 * - フロントエンドは "done" を送信するが、DBは "completed" を使用
 * - todosテーブルは 'active' | 'completed' | 'deleted' のみサポート
 * - V1 APIの 'waiting' と 'someday' は 'active' にマッピング
 *
 * @param status - フロントエンドからのステータス
 * @returns DBで使用するステータス（todosテーブル互換）
 */
export function normalizeStatus(
  status: string
): "active" | "completed" | "deleted" {
  if (status === "done") {
    return "completed";
  }
  // todosテーブルでサポートされるステータス
  const validStatuses = ["active", "completed", "deleted"] as const;
  if (validStatuses.includes(status as (typeof validStatuses)[number])) {
    return status as (typeof validStatuses)[number];
  }
  // V1 APIの 'waiting' と 'someday' は 'active' にマッピング
  // その他の無効なステータスも 'active' にフォールバック
  return "active";
}

/**
 * DBのステータスをフロントエンド用に逆変換
 * DBは "completed" を使用するが、フロントエンドは "done" を期待する場合がある
 *
 * @param status - DBからのステータス
 * @returns フロントエンド用のステータス
 */
export function denormalizeStatus(status: string): string {
  // 現在は変換不要（フロントエンドもcompletedを理解する）
  // 将来的に必要になった場合はここで変換
  return status;
}

/**
 * TodoからTask形式（API応答用）に変換
 *
 * @param todo - todosテーブルの行またはRecord形式
 * @returns API応答用のTask形式
 */
export function convertTodoToTask(
  todo: TodoRow | Record<string, unknown>
): TaskResponse {
  const row = todo as TodoRow;
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    status: row.status,
    due_date: row.due_date,
    due_type: computeDueType(row.due_date),
    next_step: row.next_step,
    elapsed_seconds: row.elapsed_seconds ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_action_at: row.last_action_at,
    last_touched_at: row.last_action_at, // 互換性のためのエイリアス
    estimate_min: row.estimate_min ?? null,
    category: "その他", // todosテーブルにはカテゴリがないためデフォルト値
    completion_criteria: null, // todosテーブルにはないためnull
    project_tag_id: row.project_tag_id ?? null,
    reason: row.reason ?? null,
  };
}

/**
 * TodoからtodayScore用のTask形式に変換
 *
 * @param todo - todosテーブルの行またはRecord形式
 * @returns todayScore.tsが期待するTask形式
 */
export function convertTodoToScoreTask(
  todo: TodoRow | Record<string, unknown>
): Task {
  const row = todo as TodoRow;
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    status: row.status as "active" | "waiting" | "someday" | "done",
    due_at: row.due_date, // due_date → due_at
    last_touched_at: row.last_action_at, // last_action_at → last_touched_at
    estimate_min: row.estimate_min ?? null,
    next_step: row.next_step,
    // 以下はtodayScoreで使用されないがTask型に必要
    category: "その他",
    due_type: computeDueType(row.due_date),
    completion_criteria: null,
    completed_next_steps: null,
    completed_at: null,
    priority_score: null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Task形式からTodo更新用データに変換
 *
 * @param task - フロントエンドからのTask形式（部分更新）
 * @returns todosテーブル更新用のデータ
 */
export function convertTaskToTodoUpdate(
  task: Partial<{
    title: string;
    status: string;
    due_type: string;
    due_at: string | null;
    due_date: string | null;
    next_step: string | null;
    estimate_min: number | null;
    project_tag_id: string | null;
    reason: string | null;
  }>
): Partial<TodoRow> {
  const update: Partial<TodoRow> = {};

  if (task.title !== undefined) {
    update.title = task.title;
  }

  if (task.status !== undefined) {
    update.status = normalizeStatus(task.status);
  }

  // due_dateが直接指定された場合
  if (task.due_date !== undefined) {
    update.due_date = task.due_date;
  }

  // due_atが指定された場合（レガシーフィールド名）
  if (task.due_at !== undefined) {
    update.due_date = task.due_at;
  }

  if (task.next_step !== undefined) {
    update.next_step = task.next_step;
  }

  if (task.estimate_min !== undefined) {
    update.estimate_min = task.estimate_min;
  }

  if (task.project_tag_id !== undefined) {
    update.project_tag_id = task.project_tag_id;
  }

  if (task.reason !== undefined) {
    update.reason = task.reason;
  }

  return update;
}

/**
 * ステータスが有効かどうかをチェック
 * V1 API互換: 'waiting', 'someday', 'done' も許容（normalizeStatusで変換される）
 *
 * @param status - チェックするステータス
 * @returns 有効なステータスかどうか
 */
export function isValidStatus(status: string): boolean {
  const validStatuses = [
    "active",
    "waiting", // V1互換: normalizeStatusで 'active' に変換
    "someday", // V1互換: normalizeStatusで 'active' に変換
    "done", // V1互換: normalizeStatusで 'completed' に変換
    "completed",
    "deleted",
  ];
  return validStatuses.includes(status);
}

/**
 * POSTリクエスト用の有効なステータスかどうかをチェック
 * V1 API互換: 'waiting', 'someday' も許容（normalizeStatusで 'active' に変換される）
 *
 * @param status - チェックするステータス
 * @returns 新規作成用の有効なステータスかどうか
 */
export function isValidCreateStatus(status: string): boolean {
  const validStatuses = [
    "active",
    "waiting", // V1互換: normalizeStatusで 'active' に変換
    "someday", // V1互換: normalizeStatusで 'active' に変換
  ];
  return validStatuses.includes(status);
}

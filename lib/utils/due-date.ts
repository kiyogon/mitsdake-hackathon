/**
 * 期限日付ユーティリティ
 * Phase 33: 日付ユーティリティ統一
 *
 * 以前は以下の4ファイルに重複実装されていた:
 * - /app/api/tasks/route.ts
 * - /app/api/tasks/[id]/route.ts
 * - /app/api/internal/sort-memo/route.ts
 * - /app/page.tsx (getDueTypeFromDate)
 */

import { nowTokyo, formatDate, toDate, addDays } from "./date";

/**
 * 期限タイプ
 */
export type DueType = "overdue" | "today" | "tomorrow" | "week" | "someday";

/**
 * 日付文字列から期限タイプを計算
 * @param dueDate - 期限日（YYYY-MM-DD形式）
 * @returns 期限タイプ
 */
export function computeDueType(
  dueDate: string | null | undefined
): DueType {
  if (!dueDate) return "someday";

  const today = nowTokyo();
  today.setHours(0, 0, 0, 0);

  const due = toDate(dueDate);
  if (!due) return "someday";
  due.setHours(0, 0, 0, 0);

  const diffDays = Math.floor(
    (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) return "overdue";
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "tomorrow";
  if (diffDays <= 7) return "week";
  return "someday";
}

/**
 * 期限タイプから日付文字列を計算
 * @param dueType - 期限タイプ
 * @returns 期限日（YYYY-MM-DD形式）またはnull
 */
export function computeDueDate(dueType: DueType | string): string | null {
  const today = nowTokyo();
  today.setHours(0, 0, 0, 0);

  switch (dueType) {
    case "today":
      return formatDate(today);
    case "tomorrow":
      return formatDate(addDays(today, 1));
    case "week":
      return formatDate(addDays(today, 7));
    case "overdue":
      // overdueは既存の日付を維持するため、nullを返さない
      // 呼び出し側で適切に処理する
      return formatDate(today);
    case "someday":
    default:
      return null;
  }
}

/**
 * 期限タイプから表示用ラベルを取得
 * @param dueType - 期限タイプ
 * @returns 表示用ラベル（日本語）
 */
export function getDueLabel(dueType: DueType | string): string {
  switch (dueType) {
    case "overdue":
      return "期限切れ";
    case "today":
      return "今日";
    case "tomorrow":
      return "明日";
    case "week":
      return "来週";
    case "someday":
    default:
      return "いつか";
  }
}

/**
 * 期限タイプからCSSクラス名を取得
 * UI Constraints (REQ-001): Red is for overdue only
 * @param dueType - 期限タイプ
 * @returns CSSクラス名
 */
export function getDueClass(dueType: DueType | string): string {
  switch (dueType) {
    case "overdue":
      return "text-red-600 font-bold"; // REQ-001: Red for overdue only
    case "today":
      return "text-blue-600 font-semibold";
    case "tomorrow":
      return "text-blue-500";
    case "week":
      return "text-gray-700";
    case "someday":
    default:
      return "text-gray-500";
  }
}

/**
 * 期限タイプからバッジ用CSSクラス名を取得
 * @param dueType - 期限タイプ
 * @returns バッジ用CSSクラス名
 */
export function getDueBadgeClass(dueType: DueType | string): string {
  switch (dueType) {
    case "overdue":
      return "bg-red-100 text-red-700 border-red-200";
    case "today":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "tomorrow":
      return "bg-blue-50 text-blue-600 border-blue-100";
    case "week":
      return "bg-gray-100 text-gray-700 border-gray-200";
    case "someday":
    default:
      return "bg-gray-50 text-gray-500 border-gray-100";
  }
}

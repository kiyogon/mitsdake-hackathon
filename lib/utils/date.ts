/**
 * 日付ユーティリティ
 * タイムゾーン: Asia/Tokyo
 */

const TOKYO_TZ = "Asia/Tokyo";

/**
 * 現在の日時を Asia/Tokyo で取得
 */
export function nowTokyo(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: TOKYO_TZ })
  );
}

/**
 * 今日の日付を YYYY-MM-DD 形式で取得
 */
export function todayString(): string {
  return formatDate(nowTokyo());
}

/**
 * Date を YYYY-MM-DD 形式にフォーマット
 */
export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * ISO文字列または Date から Date オブジェクトを取得
 */
export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * 2つの日時間の時間差をミリ秒で取得
 */
export function diffMs(from: Date, to: Date): number {
  return to.getTime() - from.getTime();
}

/**
 * 2つの日時間の時間差を時間で取得
 */
export function diffHours(from: Date, to: Date): number {
  return diffMs(from, to) / (1000 * 60 * 60);
}

/**
 * 2つの日時間の日数差を取得（小数点以下含む）
 */
export function diffDays(from: Date, to: Date): number {
  return diffMs(from, to) / (1000 * 60 * 60 * 24);
}

/**
 * 指定した時間後の Date を取得
 */
export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

/**
 * 指定した日数後の Date を取得
 */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * 値を min〜max の範囲にクランプ
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 期限までの残り時間（時間）を取得
 * @returns 期限切れの場合は負の値、期限がない場合は null
 */
export function hoursUntilDue(
  dueAt: string | Date | null | undefined,
  now: Date = nowTokyo()
): number | null {
  const due = toDate(dueAt);
  if (!due) return null;
  return diffHours(now, due);
}

/**
 * 最後に触れてからの日数を取得
 */
export function daysSinceTouched(
  lastTouchedAt: string | Date | null | undefined,
  now: Date = nowTokyo()
): number {
  const touched = toDate(lastTouchedAt);
  if (!touched) return 14; // 未設定の場合は最大値
  return Math.max(0, diffDays(touched, now));
}

/**
 * タイミング定数
 * Phase 40: デバウンス・キャッシュ戦略統一
 *
 * 全てのタイミング関連の定数をここに集約
 */

// ==================== デバウンス ====================

/** メモ保存のデバウンス遅延（ms） */
export const MEMO_SAVE_DEBOUNCE_MS = 1000;

/** タスク編集のデバウンス遅延（ms） */
export const TASK_EDIT_DEBOUNCE_MS = 500;

/** Realtime購読のデバウンス遅延（ms） */
export const REALTIME_DEBOUNCE_MS = 500;

/** フォーカス遅延（エディタなど）（ms） */
export const FOCUS_DELAY_MS = 100;

// ==================== 自動リセット ====================

/** 完了/成功表示の自動リセット時間（ms） */
export const AUTO_RESET_DELAY_MS = 3000;

// ==================== React Query キャッシュ ====================

/** デフォルトのstaleTime（ms） - キャッシュが「新鮮」とみなされる時間 */
export const DEFAULT_STALE_TIME_MS = 30 * 1000; // 30秒

/** 長期キャッシュのstaleTime（ms） - 設定データなど */
export const LONG_STALE_TIME_MS = 60 * 1000; // 1分

/** プリフェッチのstaleTime（ms） */
export const PREFETCH_STALE_TIME_MS = 30 * 1000; // 30秒

// ==================== IndexedDB / 同期 ====================

/** IndexedDB バッチ書き込みのデバウンス遅延（ms） */
export const INDEXEDDB_FLUSH_DEBOUNCE_MS = 300;

/** Pending Queue 再送間隔（ms） */
export const SYNC_RETRY_INTERVAL_MS = 30 * 1000; // 30秒

/** Pending Queue 最大リトライ回数 */
export const SYNC_MAX_RETRIES = 10;

// ==================== API/ネットワーク ====================

/** APIリクエストのタイムアウト（ms） */
export const API_TIMEOUT_MS = 30 * 1000; // 30秒

/** リトライ間隔（ms） */
export const RETRY_DELAY_MS = 1000;

// ==================== 便利なエクスポート ====================

/** 全デバウンス定数 */
export const DEBOUNCE = {
  MEMO_SAVE: MEMO_SAVE_DEBOUNCE_MS,
  TASK_EDIT: TASK_EDIT_DEBOUNCE_MS,
  REALTIME: REALTIME_DEBOUNCE_MS,
  FOCUS: FOCUS_DELAY_MS,
  INDEXEDDB_FLUSH: INDEXEDDB_FLUSH_DEBOUNCE_MS,
} as const;

/** 全キャッシュ定数 */
export const CACHE = {
  DEFAULT_STALE_TIME: DEFAULT_STALE_TIME_MS,
  LONG_STALE_TIME: LONG_STALE_TIME_MS,
  PREFETCH_STALE_TIME: PREFETCH_STALE_TIME_MS,
} as const;

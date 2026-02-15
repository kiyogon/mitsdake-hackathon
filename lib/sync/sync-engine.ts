/**
 * Sync Engine
 * Phase 4.3 / 4.5: 再送トリガー + LWW競合解決
 *
 * 再送トリガー:
 * - online イベント（オフライン復帰時）
 * - visibilitychange イベント（画面復帰時）
 * - 定期間隔（30秒）
 *
 * LWW競合解決:
 * - Realtimeイベント受信時に updated_at を比較
 * - 新しい方を採用
 */

import { processQueue, getQueueSize } from '@/lib/storage/pending-queue';
import { flushPendingWrites } from '@/lib/storage/indexeddb';
import { SYNC_RETRY_INTERVAL_MS } from '@/lib/constants/timing';

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error';
type SyncStatusListener = (status: SyncStatus, pendingCount: number) => void;

let currentStatus: SyncStatus = 'synced';
let currentPendingCount = 0;
const listeners = new Set<SyncStatusListener>();
let retryTimer: ReturnType<typeof setInterval> | null = null;
let isSyncing = false;
let isInitialized = false;

/**
 * 同期ステータスの変更を通知
 */
function setStatus(status: SyncStatus, count: number): void {
  currentStatus = status;
  currentPendingCount = count;
  for (const listener of listeners) {
    listener(status, count);
  }
}

/**
 * 同期ステータスの変更を購読
 */
export function subscribeSyncStatus(listener: SyncStatusListener): () => void {
  listeners.add(listener);
  // 現在のステータスを即時通知
  listener(currentStatus, currentPendingCount);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 現在の同期ステータスを取得
 */
export function getSyncStatus(): { status: SyncStatus; pendingCount: number } {
  return { status: currentStatus, pendingCount: currentPendingCount };
}

/**
 * Pending Queue を処理（再送）
 */
async function syncNow(): Promise<void> {
  if (isSyncing) return;

  const count = await getQueueSize();
  if (count === 0) {
    setStatus('synced', 0);
    return;
  }

  isSyncing = true;
  setStatus('syncing', count);

  try {
    const allSuccess = await processQueue();
    const remaining = await getQueueSize();

    if (remaining === 0) {
      setStatus('synced', 0);
    } else {
      setStatus('pending', remaining);
    }
  } catch {
    const remaining = await getQueueSize();
    setStatus('error', remaining);
  } finally {
    isSyncing = false;
  }
}

/**
 * オンライン復帰ハンドラ
 */
function handleOnline(): void {
  syncNow();
}

/**
 * 画面復帰ハンドラ
 */
function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    syncNow();
  } else {
    // 画面離脱時: 未書き込みのデバウンスをフラッシュ
    flushPendingWrites();
  }
}

/**
 * ページ離脱ハンドラ（beforeunload）
 */
function handleBeforeUnload(): void {
  flushPendingWrites();
}

/**
 * Sync Engine を初期化
 * アプリケーション起動時に1回だけ呼び出す
 */
export function initSyncEngine(): void {
  if (isInitialized) return;
  if (typeof window === 'undefined') return;

  isInitialized = true;

  // イベントリスナー登録
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('beforeunload', handleBeforeUnload);

  // 定期再送タイマー
  retryTimer = setInterval(() => {
    if (navigator.onLine) {
      syncNow();
    }
  }, SYNC_RETRY_INTERVAL_MS);

  // 起動時に未同期があれば再送開始
  syncNow();
}

/**
 * Sync Engine を破棄
 */
export function destroySyncEngine(): void {
  if (!isInitialized) return;

  isInitialized = false;

  window.removeEventListener('online', handleOnline);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('beforeunload', handleBeforeUnload);

  if (retryTimer) {
    clearInterval(retryTimer);
    retryTimer = null;
  }

  listeners.clear();
}

/**
 * 未同期操作の追加を通知（pending状態に更新）
 * enqueue後に呼び出してUI更新をトリガー
 */
export async function notifyPendingAdded(): Promise<void> {
  const count = await getQueueSize();
  if (count > 0) {
    setStatus('pending', count);
  }
}

/**
 * 即時同期を手動トリガー（集中モード開始時など）
 */
export async function flushAndSync(): Promise<void> {
  await flushPendingWrites();
  await syncNow();
}

// ==================== LWW 競合解決 ====================

/**
 * LWW（Last Write Wins）で競合を解決
 * @param localUpdatedAt ローカルデータの更新日時
 * @param remoteUpdatedAt リモート（Realtimeイベント）のデータの更新日時
 * @returns true = リモートを採用、false = ローカルを維持
 */
export function resolveConflictLWW(
  localUpdatedAt: string | null | undefined,
  remoteUpdatedAt: string | null | undefined,
): boolean {
  if (!localUpdatedAt) return true; // ローカルにデータがなければリモート採用
  if (!remoteUpdatedAt) return false; // リモートにデータがなければローカル維持

  const localTime = new Date(localUpdatedAt).getTime();
  const remoteTime = new Date(remoteUpdatedAt).getTime();

  // 同じ場合もリモートを採用（サーバー側が権威を持つ）
  return remoteTime >= localTime;
}

/**
 * IndexedDB ストレージ層
 * Phase 4.1 / 4.8: スナップショット保存 + デバウンス書き込み + stale-while-revalidate
 *
 * 2つのストアを管理:
 * - cache: React Queryのクエリデータをキャッシュ（起動時の高速表示用）
 * - pendingOps: 未同期の操作キュー
 */

import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'mitsdake';
const DB_VERSION = 1;

interface CacheEntry {
  /** React Queryのクエリキー（JSON文字列化） */
  key: string;
  /** キャッシュされたデータ */
  data: unknown;
  /** 保存時刻（ms） */
  savedAt: number;
}

export interface PendingOperation {
  /** 操作固有のID（冪等化用） */
  operationId: string;
  /** APIエンドポイントURL */
  url: string;
  /** HTTPメソッド */
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  /** リクエストボディ */
  body?: string;
  /** 作成時刻（ms） */
  createdAt: number;
  /** リトライ回数 */
  retryCount: number;
  /** 最終リトライ時刻（ms） */
  lastRetryAt: number | null;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('pendingOps')) {
          db.createObjectStore('pendingOps', { keyPath: 'operationId' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * SSR環境ではIndexedDBが利用できないためスキップ
 */
function isClientSide(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

// ==================== キャッシュ操作 ====================

/**
 * クエリデータをIndexedDBに保存
 */
export async function saveQueryCache(queryKey: readonly unknown[], data: unknown): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    const entry: CacheEntry = {
      key: JSON.stringify(queryKey),
      data,
      savedAt: Date.now(),
    };
    await db.put('cache', entry);
  } catch (e) {
    console.warn('[IndexedDB] キャッシュ保存失敗:', e);
  }
}

/**
 * IndexedDBからクエリデータを読み込み
 * @returns キャッシュが存在すればデータと保存時刻、なければnull
 */
export async function loadQueryCache<T>(queryKey: readonly unknown[]): Promise<{ data: T; savedAt: number } | null> {
  if (!isClientSide()) return null;
  try {
    const db = await getDB();
    const entry = await db.get('cache', JSON.stringify(queryKey)) as CacheEntry | undefined;
    if (!entry) return null;
    return { data: entry.data as T, savedAt: entry.savedAt };
  } catch (e) {
    console.warn('[IndexedDB] キャッシュ読み込み失敗:', e);
    return null;
  }
}

/**
 * 特定のキャッシュを削除
 */
export async function deleteQueryCache(queryKey: readonly unknown[]): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    await db.delete('cache', JSON.stringify(queryKey));
  } catch (e) {
    console.warn('[IndexedDB] キャッシュ削除失敗:', e);
  }
}

/**
 * 全キャッシュをクリア
 */
export async function clearAllCache(): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    await db.clear('cache');
  } catch (e) {
    console.warn('[IndexedDB] キャッシュクリア失敗:', e);
  }
}

// ==================== Pending Operations ====================

/**
 * 未同期操作を追加
 */
export async function addPendingOperation(op: PendingOperation): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    await db.put('pendingOps', op);
  } catch (e) {
    console.warn('[IndexedDB] pending操作追加失敗:', e);
  }
}

/**
 * 未同期操作を取得（古い順）
 */
export async function getAllPendingOperations(): Promise<PendingOperation[]> {
  if (!isClientSide()) return [];
  try {
    const db = await getDB();
    const ops = await db.getAll('pendingOps') as PendingOperation[];
    return ops.sort((a, b) => a.createdAt - b.createdAt);
  } catch (e) {
    console.warn('[IndexedDB] pending操作取得失敗:', e);
    return [];
  }
}

/**
 * 特定の未同期操作を削除（同期成功時）
 */
export async function removePendingOperation(operationId: string): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    await db.delete('pendingOps', operationId);
  } catch (e) {
    console.warn('[IndexedDB] pending操作削除失敗:', e);
  }
}

/**
 * 未同期操作のリトライ情報を更新
 */
export async function updatePendingRetry(operationId: string, retryCount: number): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    const op = await db.get('pendingOps', operationId) as PendingOperation | undefined;
    if (op) {
      op.retryCount = retryCount;
      op.lastRetryAt = Date.now();
      await db.put('pendingOps', op);
    }
  } catch (e) {
    console.warn('[IndexedDB] pending操作更新失敗:', e);
  }
}

/**
 * 全未同期操作をクリア
 */
export async function clearAllPendingOperations(): Promise<void> {
  if (!isClientSide()) return;
  try {
    const db = await getDB();
    await db.clear('pendingOps');
  } catch (e) {
    console.warn('[IndexedDB] pending操作クリア失敗:', e);
  }
}

/**
 * 未同期操作の件数を取得
 */
export async function getPendingOperationCount(): Promise<number> {
  if (!isClientSide()) return 0;
  try {
    const db = await getDB();
    return await db.count('pendingOps');
  } catch (e) {
    console.warn('[IndexedDB] pending操作カウント失敗:', e);
    return 0;
  }
}

// ==================== デバウンス書き込み ====================

const flushCallbacks = new Set<() => Promise<void>>();
let flushDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * デバウンスされたキャッシュ書き込みをスケジュール
 * INDEXEDDB_FLUSH_DEBOUNCE_MS (300ms) 後に実行
 */
export function scheduleCacheFlush(callback: () => Promise<void>, debounceMs: number = 300): void {
  flushCallbacks.add(callback);
  if (flushDebounceTimer) {
    clearTimeout(flushDebounceTimer);
  }
  flushDebounceTimer = setTimeout(async () => {
    const callbacks = [...flushCallbacks];
    flushCallbacks.clear();
    flushDebounceTimer = null;
    await Promise.allSettled(callbacks.map(cb => cb()));
  }, debounceMs);
}

/**
 * 未実行のデバウンスされた書き込みを即時実行（離脱時フラッシュ）
 */
export async function flushPendingWrites(): Promise<void> {
  if (flushDebounceTimer) {
    clearTimeout(flushDebounceTimer);
    flushDebounceTimer = null;
  }
  if (flushCallbacks.size > 0) {
    const callbacks = [...flushCallbacks];
    flushCallbacks.clear();
    await Promise.allSettled(callbacks.map(cb => cb()));
  }
}

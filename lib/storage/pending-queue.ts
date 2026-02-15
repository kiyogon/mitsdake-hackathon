/**
 * Pending Queue 管理
 * Phase 4.2 / 4.4: 未同期操作の永続化 + X-Operation-Id 冪等化
 *
 * 操作フロー:
 * 1. enqueue() で未同期操作をIndexedDBに永続化
 * 2. SyncEngine が定期的に processQueue() を呼び出し
 * 3. 成功 → dequeue() で削除、失敗 → retryCount更新で保持
 */

import {
  addPendingOperation,
  getAllPendingOperations,
  removePendingOperation,
  updatePendingRetry,
  getPendingOperationCount,
  type PendingOperation,
} from './indexeddb';
import { SYNC_MAX_RETRIES } from '@/lib/constants/timing';

/**
 * UUID v4 を生成（X-Operation-Id用）
 */
export function generateOperationId(): string {
  return crypto.randomUUID();
}

/**
 * 未同期操作をキューに追加
 */
export async function enqueue(params: {
  url: string;
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  /** 初回リクエストで使用したoperationIdを引き継ぐ（冪等化のため） */
  operationId?: string;
}): Promise<string> {
  const operationId = params.operationId || generateOperationId();
  const op: PendingOperation = {
    operationId,
    url: params.url,
    method: params.method,
    body: params.body ? JSON.stringify(params.body) : undefined,
    createdAt: Date.now(),
    retryCount: 0,
    lastRetryAt: null,
  };
  await addPendingOperation(op);
  return operationId;
}

/**
 * 同期成功した操作をキューから削除
 */
export async function dequeue(operationId: string): Promise<void> {
  await removePendingOperation(operationId);
}

/**
 * キュー内の全操作を取得（古い順）
 */
export async function getQueue(): Promise<PendingOperation[]> {
  return getAllPendingOperations();
}

/**
 * キューの件数を取得
 */
export async function getQueueSize(): Promise<number> {
  return getPendingOperationCount();
}

/**
 * 単一の操作を実行
 * X-Operation-Id ヘッダーを付与して送信
 * @returns true = 成功（または永久失敗で破棄）, false = リトライ可能な失敗
 */
export async function executeOperation(op: PendingOperation): Promise<boolean> {
  // リトライ上限を超えた場合は破棄
  if (op.retryCount >= SYNC_MAX_RETRIES) {
    console.warn(`[PendingQueue] 操作 ${op.operationId} はリトライ上限(${SYNC_MAX_RETRIES})に達したため破棄`);
    await dequeue(op.operationId);
    return true;
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Operation-Id': op.operationId,
    };

    const res = await fetch(op.url, {
      method: op.method,
      headers,
      body: op.body,
    });

    if (res.ok) {
      // 成功 → キューから削除
      await dequeue(op.operationId);
      return true;
    }

    if (res.status === 409) {
      // 冪等409: code を見て処理済み/処理中を判別
      try {
        const body = await res.json();
        if (body.code === 'ALREADY_PROCESSED') {
          // 既に完了済み → dequeue
          await dequeue(op.operationId);
          return true;
        }
        // PROCESSING（処理中）→ リトライに回す
      } catch {
        // JSON parse失敗 → 安全側でリトライ
      }
      await updatePendingRetry(op.operationId, op.retryCount + 1);
      return false;
    }

    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
      // クライアントエラー（リトライしても意味がない）→ 破棄
      console.warn(`[PendingQueue] 操作 ${op.operationId} はクライアントエラー(${res.status})のため破棄`);
      await dequeue(op.operationId);
      return true;
    }

    // サーバーエラー or タイムアウト or レートリミット → リトライ
    await updatePendingRetry(op.operationId, op.retryCount + 1);
    return false;
  } catch {
    // ネットワークエラー → リトライ
    await updatePendingRetry(op.operationId, op.retryCount + 1);
    return false;
  }
}

/**
 * キュー内の全操作を順次実行
 * @returns 全操作が成功したか
 */
export async function processQueue(): Promise<boolean> {
  const ops = await getQueue();
  if (ops.length === 0) return true;

  let allSuccess = true;
  for (const op of ops) {
    const success = await executeOperation(op);
    if (!success) {
      allSuccess = false;
      // ネットワークエラーの可能性 → 残りはスキップ
      break;
    }
  }
  return allSuccess;
}

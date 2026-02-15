/**
 * synced-fetch - Pending Queue統合のfetchラッパー
 * Phase 4.2 / 4.4: 失敗時にPending Queueへ追加（ロールバックしない）
 *
 * 使い方:
 * const result = await syncedFetch('/api/tasks/123', {
 *   method: 'PUT',
 *   body: JSON.stringify({ status: 'done' }),
 * });
 * if (result.ok) { ... }
 * // result.ok === false の場合: 操作はPending Queueに保存済み
 */

import { enqueue } from '@/lib/storage/pending-queue';
import { notifyPendingAdded } from '@/lib/sync/sync-engine';
import { generateOperationId } from '@/lib/storage/pending-queue';

interface SyncedFetchResult {
  /** リクエストが即時成功したか */
  ok: boolean;
  /** HTTPレスポンス（成功時のみ） */
  response?: Response;
  /** Pending Queueに追加されたか */
  queued: boolean;
  /** 操作ID */
  operationId: string;
}

/**
 * Pending Queue対応のfetch
 * - 成功時: { ok: true, response, queued: false }
 * - 失敗時: Pending Queueに追加し { ok: false, queued: true }（ロールバックしない）
 *
 * @param url APIエンドポイント
 * @param init fetchのオプション（method, body, headersなど）
 * @param options.skipQueue trueの場合、失敗時にキューイングしない（破壊的操作用）
 */
export async function syncedFetch(
  url: string,
  init: RequestInit & { method: 'POST' | 'PUT' | 'DELETE' | 'PATCH' },
  options?: { skipQueue?: boolean },
): Promise<SyncedFetchResult> {
  const operationId = generateOperationId();

  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init.headers,
        'X-Operation-Id': operationId,
      },
    });

    if (res.ok) {
      return { ok: true, response: res, queued: false, operationId };
    }

    // クライアントエラー（4xx）はキューイングしても無駄
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
      return { ok: false, queued: false, operationId };
    }

    // サーバーエラー / タイムアウト / レートリミット → キューに追加
    if (!options?.skipQueue) {
      await enqueue({
        url,
        method: init.method,
        body: init.body ? JSON.parse(init.body as string) : undefined,
        operationId, // 初回と同じIDを引き継ぎ、再送時の冪等性を保証
      });
      await notifyPendingAdded();
      return { ok: false, queued: true, operationId };
    }

    return { ok: false, queued: false, operationId };
  } catch {
    // ネットワークエラー → キューに追加
    if (!options?.skipQueue) {
      await enqueue({
        url,
        method: init.method,
        body: init.body ? JSON.parse(init.body as string) : undefined,
        operationId, // 初回と同じIDを引き継ぎ、再送時の冪等性を保証
      });
      await notifyPendingAdded();
      return { ok: false, queued: true, operationId };
    }

    return { ok: false, queued: false, operationId };
  }
}

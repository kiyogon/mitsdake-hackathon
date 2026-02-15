/**
 * useQueryPersistence - React Query キャッシュのIndexedDB永続化
 * Phase 4.1: 起動時ポリシー（IndexedDB優先表示→裏でサーバ再検証）
 * Phase 4.8: デバウンス書き込み
 *
 * stale-while-revalidate パターン:
 * 1. 起動時: IndexedDB からキャッシュを読み込んでReact Queryに注入
 * 2. 通常時: React Queryのキャッシュ更新をデバウンスしてIndexedDBに書き戻し
 */

"use client";

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { loadQueryCache, saveQueryCache, scheduleCacheFlush } from '@/lib/storage/indexeddb';
import { INDEXEDDB_FLUSH_DEBOUNCE_MS } from '@/lib/constants/timing';
import { queryKeys } from '@/lib/hooks/use-queries-v2';

/** 永続化対象のクエリキー一覧 */
const PERSIST_KEYS: readonly (readonly unknown[])[] = [
  queryKeys.todos,
  queryKeys.dailyFocus,
  queryKeys.notes,
  queryKeys.memo,
  queryKeys.projectTags,
];

/**
 * 起動時にIndexedDBからキャッシュを復元するフック
 * QueryClientProvider内で1回だけ使用する
 */
export function useQueryPersistence(): void {
  const queryClient = useQueryClient();
  const initialized = useRef(false);

  // 起動時: IndexedDBからキャッシュ復元
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    (async () => {
      for (const key of PERSIST_KEYS) {
        const cached = await loadQueryCache(key);
        if (cached) {
          // IndexedDBのデータをReact Queryに注入（staleとしてマーク）
          queryClient.setQueryData(key, cached.data, {
            updatedAt: cached.savedAt,
          });
        }
      }
    })();
  }, [queryClient]);

  // キャッシュ更新時: IndexedDBに書き戻し（デバウンス）
  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;

      const queryKey = event.query.queryKey;
      const isPersistTarget = PERSIST_KEYS.some(
        (key) => JSON.stringify(key) === JSON.stringify(queryKey)
      );
      if (!isPersistTarget) return;

      const data = event.query.state.data;
      scheduleCacheFlush(
        () => saveQueryCache(queryKey, data),
        INDEXEDDB_FLUSH_DEBOUNCE_MS
      );
    });

    return unsubscribe;
  }, [queryClient]);
}

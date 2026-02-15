/**
 * useSyncEngine - Sync Engineの初期化とステータス購読フック
 * Phase 4.6: 同期状態のReactブリッジ
 */

"use client";

import { useEffect, useState, useCallback } from 'react';
import {
  initSyncEngine,
  destroySyncEngine,
  subscribeSyncStatus,
  flushAndSync,
} from '@/lib/sync/sync-engine';

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error';

interface UseSyncEngineReturn {
  /** 現在の同期ステータス */
  syncStatus: SyncStatus;
  /** 未同期の操作件数 */
  pendingCount: number;
  /** 手動同期トリガー（集中モード開始時などに使用） */
  flushAndSync: () => Promise<void>;
}

/**
 * Sync Engineを初期化し、同期ステータスを購読するフック
 * Providersコンポーネント内で1回だけ使用する
 */
export function useSyncEngine(): UseSyncEngineReturn {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    initSyncEngine();

    const unsubscribe = subscribeSyncStatus((status, count) => {
      setSyncStatus(status);
      setPendingCount(count);
    });

    return () => {
      unsubscribe();
      destroySyncEngine();
    };
  }, []);

  const handleFlushAndSync = useCallback(async () => {
    await flushAndSync();
  }, []);

  return {
    syncStatus,
    pendingCount,
    flushAndSync: handleFlushAndSync,
  };
}

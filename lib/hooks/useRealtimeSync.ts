"use client";

import { useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/lib/supabase/client";
import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";

/**
 * デバウンス付きコールバックを作成するフック
 * 連続したRealtime イベントを統合して、一定時間後に1回だけ実行
 */
function useDebouncedCallback(callback: () => void, delay: number = 500) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(callback);

  // コールバックを最新に保つ
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const debouncedFn = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      callbackRef.current();
    }, delay);
  }, [delay]);

  // クリーンアップ
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return debouncedFn;
}

type TableName = "todos" | "daily_focus_v2" | "raw_memos" | "notes";

interface UseRealtimeSyncOptions {
  tables: TableName[];
  /** user_idでフィルタ（指定時はそのユーザーの変更のみ購読） */
  userId?: string;
  onInsert?: (table: TableName, payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
  onUpdate?: (table: TableName, payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
  onDelete?: (table: TableName, payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
  onAnyChange?: (table: TableName, eventType: "INSERT" | "UPDATE" | "DELETE") => void;
  enabled?: boolean;
}

/**
 * Supabase Realtime でテーブル変更を購読するフック
 * 複数テーブルを一度に購読し、変更があったらコールバックを呼び出す
 */
export function useRealtimeSync({
  tables,
  userId,
  onInsert,
  onUpdate,
  onDelete,
  onAnyChange,
  enabled = true,
}: UseRealtimeSyncOptions) {
  // コールバックをRefで保持して安定化（依存配列から除外可能に）
  const onInsertRef = useRef(onInsert);
  const onUpdateRef = useRef(onUpdate);
  const onDeleteRef = useRef(onDelete);
  const onAnyChangeRef = useRef(onAnyChange);

  // コールバックを最新に保つ
  useEffect(() => {
    onInsertRef.current = onInsert;
    onUpdateRef.current = onUpdate;
    onDeleteRef.current = onDelete;
    onAnyChangeRef.current = onAnyChange;
  }, [onInsert, onUpdate, onDelete, onAnyChange]);

  // tables配列を文字列化して安定した依存値に
  const tablesKey = tables.join(",");

  useEffect(() => {
    if (!enabled) return;

    const channels: RealtimeChannel[] = [];
    const tableList = tablesKey.split(",") as TableName[];

    // 各テーブルに対してチャンネルを作成
    for (const table of tableList) {
      // user_idフィルタを構築（指定時のみフィルタを適用）
      const filter = userId ? `user_id=eq.${userId}` : undefined;

      const channel = supabase
        .channel(`realtime-${table}${userId ? `-${userId.slice(0, 8)}` : ""}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter },
          (payload) => {
            const eventType = payload.eventType as "INSERT" | "UPDATE" | "DELETE";

            // Refから最新のコールバックを取得
            onAnyChangeRef.current?.(table, eventType);

            switch (eventType) {
              case "INSERT":
                onInsertRef.current?.(table, payload);
                break;
              case "UPDATE":
                onUpdateRef.current?.(table, payload);
                break;
              case "DELETE":
                onDeleteRef.current?.(table, payload);
                break;
            }
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            console.log(`Realtime: ${table} チャンネルに接続しました${userId ? ` (user: ${userId.slice(0, 8)}...)` : ""}`);
          }
        });

      channels.push(channel);
    }

    // クリーンアップ
    return () => {
      for (const channel of channels) {
        supabase.removeChannel(channel);
      }
    };
  }, [tablesKey, userId, enabled]); // コールバックを依存配列から除外
}

/**
 * メイン画面用のRealtime購読フック
 * タスクとdaily_focusの変更を監視し、データを再取得
 * デバウンス付き（500ms）で連続イベントを統合
 * @param onRefresh 更新時に呼び出すコールバック
 * @param userId フィルタ用のユーザーID（指定時はそのユーザーの変更のみ購読）
 *
 * NOTE: userIdが未確定の場合は購読しない（全テーブル購読による負荷を防止）
 */
export function useMainPageRealtime(onRefresh: () => void, userId?: string) {
  const debouncedRefresh = useDebouncedCallback(onRefresh, 500);

  // tables配列を安定化（毎レンダーで新しい配列参照を生成しない）
  const tables = useMemo<TableName[]>(() => ["todos", "daily_focus_v2"], []);

  // onAnyChangeコールバックを安定化
  const onAnyChange = useCallback(() => {
    debouncedRefresh();
  }, [debouncedRefresh]);

  useRealtimeSync({
    tables,
    userId,
    enabled: !!userId, // userIdが確定してから購読開始
    onAnyChange,
  });
}

/**
 * タスク一覧画面用のRealtime購読フック
 * デバウンス付き（500ms）で連続イベントを統合
 * @param onRefresh 更新時に呼び出すコールバック
 * @param userId フィルタ用のユーザーID
 *
 * NOTE: userIdが未確定の場合は購読しない（全テーブル購読による負荷を防止）
 */
export function useTasksPageRealtime(onRefresh: () => void, userId?: string) {
  const debouncedRefresh = useDebouncedCallback(onRefresh, 500);

  // tables配列を安定化
  const tables = useMemo<TableName[]>(() => ["todos"], []);

  // onAnyChangeコールバックを安定化
  const onAnyChange = useCallback(() => {
    debouncedRefresh();
  }, [debouncedRefresh]);

  useRealtimeSync({
    tables,
    userId,
    enabled: !!userId, // userIdが確定してから購読開始
    onAnyChange,
  });
}

/**
 * ナレッジ画面用のRealtime購読フック
 * デバウンス付き（500ms）で連続イベントを統合
 * @param onRefresh 更新時に呼び出すコールバック
 * @param userId フィルタ用のユーザーID
 *
 * NOTE: userIdが未確定の場合は購読しない（全テーブル購読による負荷を防止）
 */
export function useKnowledgePageRealtime(onRefresh: () => void, userId?: string) {
  const debouncedRefresh = useDebouncedCallback(onRefresh, 500);

  // tables配列を安定化
  const tables = useMemo<TableName[]>(() => ["notes"], []);

  // onAnyChangeコールバックを安定化
  const onAnyChange = useCallback(() => {
    debouncedRefresh();
  }, [debouncedRefresh]);

  useRealtimeSync({
    tables,
    userId,
    enabled: !!userId, // userIdが確定してから購読開始
    onAnyChange,
  });
}

/**
 * メモ画面用のRealtime購読フック
 * デバウンス付き（500ms）で連続イベントを統合
 * @param onRefresh 更新時に呼び出すコールバック
 * @param userId フィルタ用のユーザーID
 *
 * NOTE: userIdが未確定の場合は購読しない（全テーブル購読による負荷を防止）
 */
export function useMemoPageRealtime(onRefresh: () => void, userId?: string) {
  const debouncedRefresh = useDebouncedCallback(onRefresh, 500);

  // tables配列を安定化
  const tables = useMemo<TableName[]>(() => ["raw_memos"], []);

  // onAnyChangeコールバックを安定化
  const onAnyChange = useCallback(() => {
    debouncedRefresh();
  }, [debouncedRefresh]);

  useRealtimeSync({
    tables,
    userId,
    enabled: !!userId, // userIdが確定してから購読開始
    onAnyChange,
  });
}

"use client";

import { useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase/client";
import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";

type TableName = "tasks" | "daily_focus" | "memos" | "knowledge_items" | "task_scores";

interface UseRealtimeSyncOptions {
  tables: TableName[];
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
  onInsert,
  onUpdate,
  onDelete,
  onAnyChange,
  enabled = true,
}: UseRealtimeSyncOptions) {
  const handleChange = useCallback(
    (
      table: TableName,
      eventType: "INSERT" | "UPDATE" | "DELETE",
      payload: RealtimePostgresChangesPayload<Record<string, unknown>>
    ) => {
      // 汎用コールバック
      onAnyChange?.(table, eventType);

      // イベント別コールバック
      switch (eventType) {
        case "INSERT":
          onInsert?.(table, payload);
          break;
        case "UPDATE":
          onUpdate?.(table, payload);
          break;
        case "DELETE":
          onDelete?.(table, payload);
          break;
      }
    },
    [onInsert, onUpdate, onDelete, onAnyChange]
  );

  useEffect(() => {
    if (!enabled) return;

    const channels: RealtimeChannel[] = [];

    // 各テーブルに対してチャンネルを作成
    for (const table of tables) {
      const channel = supabase
        .channel(`realtime-${table}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          (payload) => {
            const eventType = payload.eventType as "INSERT" | "UPDATE" | "DELETE";
            handleChange(table, eventType, payload);
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            console.log(`Realtime: ${table} チャンネルに接続しました`);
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
  }, [tables, enabled, handleChange]);
}

/**
 * メイン画面用のRealtime購読フック
 * タスクとdaily_focusの変更を監視し、データを再取得
 */
export function useMainPageRealtime(onRefresh: () => void) {
  useRealtimeSync({
    tables: ["tasks", "daily_focus", "task_scores"],
    onAnyChange: (_table, _eventType) => {
      // 変更があったらデータを再取得
      onRefresh();
    },
  });
}

/**
 * タスク一覧画面用のRealtime購読フック
 */
export function useTasksPageRealtime(onRefresh: () => void) {
  useRealtimeSync({
    tables: ["tasks", "task_scores"],
    onAnyChange: () => {
      onRefresh();
    },
  });
}

/**
 * ナレッジ画面用のRealtime購読フック
 */
export function useKnowledgePageRealtime(onRefresh: () => void) {
  useRealtimeSync({
    tables: ["knowledge_items"],
    onAnyChange: () => {
      onRefresh();
    },
  });
}

/**
 * メモ画面用のRealtime購読フック
 */
export function useMemoPageRealtime(onRefresh: () => void) {
  useRealtimeSync({
    tables: ["memos"],
    onAnyChange: () => {
      onRefresh();
    },
  });
}

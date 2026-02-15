"use client";

import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TaskCard } from "@/components/task/TaskCard";
import { useTasksPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useTodos, useWaitingTodos, queryKeys } from "@/lib/hooks/use-queries-v2";
import { syncedFetch } from "@/lib/sync/synced-fetch";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function TasksPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showConfirm, ConfirmDialogElement } = useConfirmDialog();

  // React Query hooks (active + waiting を取得)
  const { data: activeTodos, isLoading: activeLoading, error: activeError } = useTodos();
  const { data: waitingTodos, isLoading: waitingLoading, error: waitingError } = useWaitingTodos();

  // Derived state: active + waiting を結合
  const todos = [...(activeTodos || []), ...(waitingTodos || [])];
  const loading = activeLoading || waitingLoading;
  const queryError = activeError || waitingError;
  const error = queryError ? (queryError instanceof Error ? queryError.message : "エラーが発生しました") : null;

  const [statusFilter, setStatusFilter] = useState("すべて");
  const statuses = ["すべて", "active", "waiting"];

  // Invalidate queries (used for refetch after mutations)
  const fetchTasks = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    queryClient.invalidateQueries({ queryKey: ['todos', 'waiting'] });
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読（user_idでフィルタ）
  useTasksPageRealtime(fetchTasks, user?.id);

  const handleComplete = async (id: string) => {
    try {
      const { ok } = await syncedFetch(`/api/v2/todos/${id}/complete`, {
        method: "POST",
      });
      if (!ok) throw new Error("更新に失敗しました");
      fetchTasks();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await showConfirm({ message: "このタスクを削除しますか？", variant: "danger" });
    if (!confirmed) return;
    try {
      const { ok } = await syncedFetch(`/api/v2/todos/${id}`, { method: "DELETE" });
      if (!ok) throw new Error("削除に失敗しました");
      fetchTasks();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredTodos = todos.filter((todo) => {
    if (statusFilter === "すべて") return true;
    return todo.status === statusFilter;
  });

  if (loading) {
    return (
      <div className="p-4">
        <div className="animate-pulse">
          <div className="h-8 bg-surface rounded mb-4 w-24" />
          <div className="h-24 bg-surface rounded mb-3" />
          <div className="h-24 bg-surface rounded mb-3" />
          <div className="h-24 bg-surface rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4">
        <div className="card text-dusty">{error}</div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8">
      {ConfirmDialogElement}
      {/* ヘッダー + ステータスフィルター */}
      <div className="flex items-center gap-4 mb-4 lg:mb-6 flex-wrap">
        <h1 className="text-xl lg:text-[28px] font-bold text-text-primary">タスク</h1>
        <div className="flex gap-2 overflow-x-auto lg:overflow-visible">
          {statuses.map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`chip whitespace-nowrap ${
                statusFilter === st ? "chip-active" : "chip-default"
              }`}
            >
              {st === "すべて" ? st : st === "active" ? "アクティブ" : "待ち"}
            </button>
          ))}
        </div>
      </div>

      {/* タスクリスト */}
      {filteredTodos.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-text-secondary">タスクがありません</p>
          <p className="text-sm text-text-secondary mt-2">
            メモから追加するか、新規作成してください
          </p>
        </div>
      ) : (
        <div>
          {filteredTodos.map((todo) => (
            <TaskCard
              key={todo.id}
              task={todo}
              onComplete={handleComplete}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* スワイプヒント */}
      <div className="swipe-hint mt-4">
        ← 左スワイプ: 完了 / 右スワイプ: 削除 →
      </div>
    </div>
  );
}

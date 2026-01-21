"use client";

import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TaskCard } from "@/components/task/TaskCard";
import { Task } from "@/types/database";
import { useTasksPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useV1AllTasks } from "@/lib/hooks/use-queries-v2";

const categories = ["すべて", "仕事", "プライベート", "その他"];

export default function TasksPage() {
  const queryClient = useQueryClient();

  // React Query hook (with staleTime caching)
  const { data: tasksData, isLoading: loading, error: queryError } = useV1AllTasks();

  // Derived state from React Query
  const tasks = (tasksData?.tasks || []) as unknown as Task[];
  const error = queryError ? (queryError instanceof Error ? queryError.message : "エラーが発生しました") : null;

  const [categoryFilter, setCategoryFilter] = useState("すべて");

  // Invalidate queries (used for refetch after mutations)
  // await を除去してバックグラウンドで再フェッチ（UI即時更新）
  const fetchTasks = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['v1'] });
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読
  useTasksPageRealtime(fetchTasks);

  const handleComplete = async (id: string) => {
    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done" }),
      });
      if (!res.ok) throw new Error("更新に失敗しました");
      fetchTasks();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("このタスクを削除しますか？")) return;
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("削除に失敗しました");
      fetchTasks();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredTasks = tasks.filter((task) => {
    if (categoryFilter === "すべて") return true;
    return task.category === categoryFilter;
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
      {/* ヘッダー + カテゴリフィルター */}
      <div className="flex items-center gap-4 mb-4 lg:mb-6 flex-wrap">
        <h1 className="text-xl lg:text-[28px] font-bold text-text-primary">タスク</h1>
        <div className="flex gap-2 overflow-x-auto lg:overflow-visible">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`chip whitespace-nowrap ${
                categoryFilter === cat ? "chip-active" : "chip-default"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* タスクリスト */}
      {filteredTasks.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-text-secondary">タスクがありません</p>
          <p className="text-sm text-text-secondary mt-2">
            メモから追加するか、新規作成してください
          </p>
        </div>
      ) : (
        <div>
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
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

"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { Todo, TodoStatus } from "@/types/database";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { computeDueType, computeDueDate, getDueLabel, DueType } from "@/lib/utils/due-date";

const statuses: { value: TodoStatus; label: string }[] = [
  { value: "active", label: "アクティブ" },
  { value: "waiting", label: "待ち" },
];

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function TaskDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const [todo, setTodo] = useState<Todo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showConfirm, ConfirmDialogElement } = useConfirmDialog();

  // フォーム状態
  const [title, setTitle] = useState("");
  const [estimateMin, setEstimateMin] = useState<number | "">("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<TodoStatus>("active");

  useEffect(() => {
    fetchTodo();
  }, [id]);

  const fetchTodo = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/v2/todos/${id}`);
      if (!res.ok) {
        if (res.status === 404) {
          setError("やることが見つかりません");
          return;
        }
        throw new Error("やることの取得に失敗しました");
      }
      const json = await res.json();
      if (!json.success || !json.data?.todo) {
        throw new Error("やることの取得に失敗しました");
      }
      const t: Todo = json.data.todo;
      setTodo(t);
      setTitle(t.title);
      setEstimateMin(t.estimate_min || "");
      setDueDate(t.due_date || "");
      setStatus(t.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      alert("タイトルは必須です");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(`/api/v2/todos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          estimate_min: estimateMin === "" ? null : estimateMin,
          due_date: dueDate || null,
          status,
        }),
      });

      if (!res.ok) throw new Error("保存に失敗しました");
      router.push("/tasks");
    } catch (err) {
      alert(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await showConfirm({ message: "このやることを忘れますか？", variant: "danger" });
    if (!ok) return;

    try {
      setSaving(true);
      const res = await fetch(`/api/v2/todos/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("削除に失敗しました");
      router.push("/tasks");
    } catch (err) {
      alert(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4">
        <div className="animate-pulse">
          <div className="h-6 bg-surface rounded mb-6 w-32" />
          <div className="h-12 bg-surface rounded mb-4" />
          <div className="h-12 bg-surface rounded mb-4" />
          <div className="h-12 bg-surface rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4">
        <button
          onClick={() => router.back()}
          className="flex items-center text-terracotta mb-4"
        >
          &larr; 戻る
        </button>
        <div className="card text-dusty">{error}</div>
      </div>
    );
  }

  return (
    <div className="p-4">
      {ConfirmDialogElement}
      {/* ヘッダー */}
      <div className="flex items-center mb-6">
        <button
          onClick={() => router.back()}
          className="flex items-center text-terracotta mr-4"
        >
          &larr; 戻る
        </button>
        <h1 className="text-xl font-bold text-text-primary">やること詳細</h1>
      </div>

      {/* フォーム */}
      <div className="space-y-4">
        {/* タイトル */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            タイトル
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="やることのタイトル"
          />
        </div>

        {/* 見積もり */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            見積もり（分）
          </label>
          <input
            type="number"
            value={estimateMin}
            onChange={(e) =>
              setEstimateMin(e.target.value === "" ? "" : Number(e.target.value))
            }
            placeholder="30"
            min="1"
          />
        </div>

        {/* T12-09: 期限4択チップ */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">期限</label>
          <div className="flex flex-wrap gap-2">
            {(["today", "tomorrow", "week", "someday"] as DueType[]).map((dt) => {
              const currentType = dueDate ? computeDueType(dueDate) : "someday";
              const isActive = currentType === dt || (dt === "someday" && !dueDate);
              return (
                <button
                  key={dt}
                  type="button"
                  onClick={() => setDueDate(computeDueDate(dt) || "")}
                  className={`text-sm px-4 py-2 rounded-full transition-colors ${
                    isActive
                      ? "bg-terracotta text-white"
                      : "bg-gray-100 text-text-secondary hover:bg-gray-200"
                  }`}
                >
                  {getDueLabel(dt)}
                </button>
              );
            })}
          </div>
        </div>

        {/* ステータス */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            ステータス
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value as TodoStatus)}>
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* 次の一手（読み取り専用） */}
        {todo?.next_step && (
          <div className="card">
            <label className="block text-sm text-terracotta mb-2">
              次の一手
            </label>
            <p className="text-text-primary">{todo.next_step}</p>
          </div>
        )}

        {/* 理由（読み取り専用） */}
        {todo?.reason && (
          <div className="card">
            <label className="block text-sm text-terracotta mb-2">
              理由
            </label>
            <p className="text-text-primary">{todo.reason}</p>
          </div>
        )}
      </div>

      {/* ボタン */}
      <div className="flex gap-3 mt-8">
        <button
          onClick={handleDelete}
          disabled={saving}
          className="btn btn-danger flex-1"
        >
          忘れる
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary flex-1"
        >
          {saving ? "保存中..." : "保存"}
        </button>
      </div>
    </div>
  );
}

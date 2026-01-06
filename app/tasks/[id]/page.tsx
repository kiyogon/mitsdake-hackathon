"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { Task } from "@/types/database";

const categories = ["仕事", "プライベート", "その他"];
const dueTypes = [
  { value: "today", label: "今日" },
  { value: "tomorrow", label: "明日" },
  { value: "week", label: "今週" },
  { value: "someday", label: "いつか" },
];
const statuses = [
  { value: "active", label: "アクティブ" },
  { value: "waiting", label: "待ち" },
  { value: "someday", label: "いつか" },
  { value: "done", label: "完了" },
];

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function TaskDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // フォーム状態
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("仕事");
  const [estimateMin, setEstimateMin] = useState<number | "">("");
  const [dueType, setDueType] = useState("someday");
  const [status, setStatus] = useState("active");

  useEffect(() => {
    fetchTask();
  }, [id]);

  const fetchTask = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/tasks/${id}`);
      if (!res.ok) {
        if (res.status === 404) {
          setError("タスクが見つかりません");
          return;
        }
        throw new Error("タスクの取得に失敗しました");
      }
      const data = await res.json();
      const t = data.task;
      setTask(t);
      setTitle(t.title);
      setCategory(t.category);
      setEstimateMin(t.estimate_min || "");
      setDueType(t.due_type);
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
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          estimate_min: estimateMin === "" ? null : estimateMin,
          due_type: dueType,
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
    if (!confirm("このタスクを削除しますか？")) return;

    try {
      setSaving(true);
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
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
          ← 戻る
        </button>
        <div className="card text-dusty">{error}</div>
      </div>
    );
  }

  return (
    <div className="p-4">
      {/* ヘッダー */}
      <div className="flex items-center mb-6">
        <button
          onClick={() => router.back()}
          className="flex items-center text-terracotta mr-4"
        >
          ← 戻る
        </button>
        <h1 className="text-xl font-bold text-text-primary">タスク詳細</h1>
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
            placeholder="タスクのタイトル"
          />
        </div>

        {/* カテゴリ */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            カテゴリ
          </label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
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

        {/* 期限 */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">期限</label>
          <select value={dueType} onChange={(e) => setDueType(e.target.value)}>
            {dueTypes.map((dt) => (
              <option key={dt.value} value={dt.value}>
                {dt.label}
              </option>
            ))}
          </select>
        </div>

        {/* ステータス */}
        <div>
          <label className="block text-sm text-text-secondary mb-2">
            ステータス
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* AI生成項目（読み取り専用） */}
        {task?.next_step && (
          <div className="card">
            <label className="block text-sm text-terracotta mb-2">
              次の一手（AI生成）
            </label>
            <p className="text-text-primary">{task.next_step}</p>
          </div>
        )}

        {task?.completion_criteria && (
          <div className="card">
            <label className="block text-sm text-terracotta mb-2">
              完了条件（AI生成）
            </label>
            <p className="text-text-primary">{task.completion_criteria}</p>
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
          削除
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

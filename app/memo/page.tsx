"use client";

import { useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";
import { useV1Memo, useV1ActiveTasks } from "@/lib/hooks/use-queries-v2";

interface SortingCandidate {
  id: string;
  kind: string;
  title: string;
  suggested_type: string;
  due_type: string;
  status: string;
}

interface Todo {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  next_step: string | null;
  created_at: string;
  updated_at?: string;
  last_action_at?: string;
}

// 期限タイプを計算
function getDueType(dueDate: string | null): string {
  if (!dueDate) return "someday";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);

  const diffDays = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "overdue";
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "tomorrow";
  if (diffDays <= 7) return "week";
  return "someday";
}

// 期限バッジのスタイル
function getDueBadgeClass(dueType: string): string {
  switch (dueType) {
    case "overdue":
      return "bg-red-100 text-red-700";
    case "today":
      return "bg-terracotta/20 text-terracotta";
    case "tomorrow":
      return "bg-mustard/20 text-mustard";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

function getDueBadgeLabel(dueType: string): string {
  switch (dueType) {
    case "overdue":
      return "期限超過";
    case "today":
      return "今日";
    case "tomorrow":
      return "明日";
    case "week":
      return "今週";
    case "someday":
      return "いつか";
    default:
      return "";
  }
}

export default function MemoPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // React Query hooks (with staleTime caching)
  const { data: memoData, isLoading: isMemoLoading } = useV1Memo();
  const { data: todosData, isLoading: isTodosLoading } = useV1ActiveTasks();

  // Derived state from React Query
  const todos = todosData?.tasks || [];
  const isLoading = isMemoLoading || isTodosLoading;

  // Phase 2: サブタブ - 未整理 / やること
  const [subTab, setSubTab] = useState<"unsorted" | "todo">("unsorted");
  const [unsortedText, setUnsortedText] = useState("");
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  // Phase 3追加: 3つだけ更新ダイアログ
  const [showUpdateDailyFocusDialog, setShowUpdateDailyFocusDialog] = useState(false);
  const [isUpdatingDailyFocus, setIsUpdatingDailyFocus] = useState(false);
  // やること詳細モーダル
  const [selectedTodo, setSelectedTodo] = useState<Todo | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingDueDate, setEditingDueDate] = useState("");
  const [editingNextStep, setEditingNextStep] = useState("");
  // やることリストスワイプ用
  const [swipingTodoId, setSwipingTodoId] = useState<string | null>(null);
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [todoSwipeX, setTodoSwipeX] = useState<number>(0);

  // Sync memo data from query to local state for editing
  useEffect(() => {
    if (memoData?.unsorted !== undefined) {
      setUnsortedText(memoData.unsorted);
    }
  }, [memoData?.unsorted]);

  // Invalidate all v1 queries (used for refetch after mutations)
  // await を除去してバックグラウンドで再フェッチ（UI即時更新）
  const fetchData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['v1'] });
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読
  useMemoPageRealtime(fetchData);

  // メモ保存（デバウンス）- 初回ロード時は保存しない
  const [memoInitialized, setMemoInitialized] = useState(false);
  useEffect(() => {
    if (memoData?.unsorted !== undefined && !memoInitialized) {
      setMemoInitialized(true);
    }
  }, [memoData?.unsorted, memoInitialized]);

  useEffect(() => {
    // 初回ロード完了前、またはmemoDataがない場合は保存しない
    if (!memoInitialized || isLoading) return;

    const timer = setTimeout(async () => {
      try {
        await fetch("/api/memo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ unsorted: unsortedText }),
        });
      } catch (error) {
        console.error("Failed to save memo:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [unsortedText, isLoading, memoInitialized]);

  // AI整理提案
  const handleSort = async () => {
    if (!unsortedText.trim()) {
      showToast("未整理メモが空です", "warning");
      return;
    }

    setIsSorting(true);
    setSortDone(false);
    try {
      const res = await fetch("/api/internal/sort-memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unsortedText }),
      });
      const data = await res.json();

      showToast("メモを分類しました", "success");
      setSortDone(true);

      if (data.candidates && data.candidates.length > 0) {
        setCandidates(data.candidates);
        setShowPreview(true);
      } else {
        showToast("整理対象の項目がありません", "info");
      }

      setTimeout(() => setSortDone(false), 3000);
    } catch (error) {
      console.error("Failed to sort memo:", error);
      showToast("整理提案に失敗しました", "warning");
    } finally {
      setIsSorting(false);
    }
  };

  // 候補を適用
  const handleApply = async (candidate: SortingCandidate, action: string) => {
    try {
      const res = await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action }),
      });
      const result = await res.json();

      if (result.action === "todo") {
        showToast(`やること「${candidate.title}」を追加しました`, "success");
        // やることリストを再取得
        fetchData();
      } else if (result.action === "note") {
        showToast(`ノート「${candidate.title}」を追加しました`, "success");
      }

      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));

      // 未整理メモから該当行を削除
      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim()
      );
      setUnsortedText(newLines.join("\n"));

      // Phase 3追加: やること候補が全て処理されたら「3つだけを更新しますか？」ダイアログを表示
      if (result.should_prompt_daily_focus_update) {
        setShowUpdateDailyFocusDialog(true);
      }
    } catch (error) {
      console.error("Failed to apply candidate:", error);
      showToast("適用に失敗しました", "warning");
    }
  };

  // Phase 3追加: 3つだけを更新
  const handleUpdateDailyFocus = async () => {
    setIsUpdatingDailyFocus(true);
    try {
      await fetch('/api/internal/calc-today-focus', { method: 'POST' });
      showToast("3つだけを更新しました", "success");
      setShowUpdateDailyFocusDialog(false);
    } catch (error) {
      console.error("Failed to update daily focus:", error);
      showToast("更新に失敗しました", "warning");
    } finally {
      setIsUpdatingDailyFocus(false);
    }
  };

  // 候補をスキップ
  const handleSkip = async (candidate: SortingCandidate) => {
    try {
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "skip" }),
      });
      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));
    } catch (error) {
      console.error("Failed to skip candidate:", error);
    }
  };

  // やること詳細を開く
  const handleOpenTodoDetail = (todo: Todo) => {
    setSelectedTodo(todo);
    setEditingTitle(todo.title);
    setEditingDueDate(todo.due_date || "");
    setEditingNextStep(todo.next_step || "");
  };

  // やること詳細を閉じる
  const handleCloseTodoDetail = () => {
    setSelectedTodo(null);
    setEditingTitle("");
    setEditingDueDate("");
    setEditingNextStep("");
  };

  // やることを更新（デバウンス保存）
  useEffect(() => {
    if (!selectedTodo) return;

    const timer = setTimeout(async () => {
      try {
        await fetch(`/api/tasks/${selectedTodo.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editingTitle,
            due_date: editingDueDate || null,
            next_step: editingNextStep || null,
          }),
        });
        // React Query will be invalidated on next fetchData call
      } catch (error) {
        console.error("Failed to update todo:", error);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [editingTitle, editingDueDate, editingNextStep, selectedTodo]);

  // やることを完了
  const handleCompleteTodo = async (todoId: string) => {
    try {
      await fetch(`/api/tasks/${todoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done", completed_at: new Date().toISOString() }),
      });
      showToast("完了しました", "success");
      handleCloseTodoDetail();
      fetchData();
    } catch (error) {
      console.error("Failed to complete todo:", error);
      showToast("完了に失敗しました", "warning");
    }
  };

  // やることを削除
  const handleDeleteTodo = async (todoId: string) => {
    try {
      await fetch(`/api/tasks/${todoId}`, {
        method: "DELETE",
      });
      showToast("削除しました", "success");
      handleCloseTodoDetail();
      fetchData();
    } catch (error) {
      console.error("Failed to delete todo:", error);
      showToast("削除に失敗しました", "warning");
    }
  };

  // やることリストのスワイプハンドラ
  const handleTodoSwipeStart = (todoId: string, clientX: number) => {
    setSwipingTodoId(todoId);
    setTodoSwipeX(0);
    setSwipeStartX(clientX);
  };

  const handleTodoSwipeMove = (clientX: number) => {
    if (swipeStartX === null || !swipingTodoId) return;
    const diff = clientX - swipeStartX;
    setTodoSwipeX(diff);
  };

  const handleTodoSwipeEnd = async () => {
    if (!swipingTodoId) return;
    const threshold = 100; // スワイプ閾値

    if (todoSwipeX > threshold) {
      // 右スワイプ → 完了
      await handleCompleteTodo(swipingTodoId);
    } else if (todoSwipeX < -threshold) {
      // 左スワイプ → 削除
      await handleDeleteTodo(swipingTodoId);
    }

    // 状態リセット
    setSwipingTodoId(null);
    setTodoSwipeX(0);
    setSwipeStartX(null);
  };

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 h-[calc(100vh-56px)] flex flex-col">
      {/* ヘッダー: スマホ版はタイトル+AIボタンを横並び */}
      <div className="flex items-center gap-3 mb-3">
        <h1 className="text-2xl lg:text-[28px] font-bold text-text-primary">雑メモ</h1>
        {subTab === "unsorted" && (
          <AIButton
            onClick={handleSort}
            disabled={isSorting || sortDone || !unsortedText.trim()}
            size="sm"
          >
            {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理提案"}
          </AIButton>
        )}
      </div>

      {/* サブタブ: 未整理 / やること */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setSubTab("unsorted")}
          className={`chip ${subTab === "unsorted" ? "chip-active" : "chip-default"}`}
        >
          未整理
          {unsortedText.trim() && (
            <span className="ml-1 text-xs opacity-70">
              ({unsortedText.trim().split("\n").filter(line => line.trim()).length})
            </span>
          )}
        </button>
        <button
          onClick={() => setSubTab("todo")}
          className={`chip ${subTab === "todo" ? "chip-active" : "chip-default"}`}
        >
          やること
          {todos.length > 0 && (
            <span className="ml-1 text-xs opacity-70">
              ({todos.length})
            </span>
          )}
        </button>
      </div>

      {/* 整理提案プレビュー */}
      {showPreview && candidates.length > 0 && subTab === "unsorted" && (
        <div className="mb-4 p-4 bg-cream rounded-lg border border-terracotta/30">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-bold text-text-primary">整理提案</h2>
            <button
              onClick={() => setShowPreview(false)}
              className="text-text-secondary text-sm"
            >
              閉じる
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-auto">
            {candidates.map((candidate) => (
              <div
                key={candidate.id}
                className="flex items-center justify-between bg-white p-3 rounded border"
              >
                <div className="flex-1">
                  <span
                    className={`text-xs px-2 py-0.5 rounded mr-2 ${
                      candidate.kind === "todo"
                        ? "bg-terracotta/20 text-terracotta"
                        : "bg-mustard/20 text-mustard"
                    }`}
                  >
                    {candidate.kind === "todo" ? "やること" : "ノート"}
                  </span>
                  <span className="text-sm">{candidate.title}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleApply(candidate, candidate.kind === "todo" ? "task" : "note")}
                    className="text-xs px-2 py-1 bg-terracotta text-white rounded"
                  >
                    {candidate.kind === "todo" ? "タスクへ" : "ノートへ"}
                  </button>
                  <button
                    onClick={() => handleSkip(candidate)}
                    className="text-xs px-2 py-1 bg-gray-300 text-gray-700 rounded"
                  >
                    スキップ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* コンテンツ */}
      {subTab === "unsorted" ? (
        <textarea
          value={unsortedText}
          onChange={(e) => setUnsortedText(e.target.value)}
          placeholder="思いついたことを書き留めましょう..."
          className="flex-1 resize-none p-4 rounded border border-divider bg-white text-base focus:border-terracotta focus:outline-none"
        />
      ) : (
        <div className="flex-1 overflow-auto space-y-2">
          {todos.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-text-secondary">やることがありません</p>
            </div>
          ) : (
            todos.map((todo) => {
              const dueType = getDueType(todo.due_date);
              const isCurrentSwiping = swipingTodoId === todo.id;
              const swipeOffset = isCurrentSwiping ? todoSwipeX : 0;
              const showCompleteHint = swipeOffset > 50;
              const showDeleteHint = swipeOffset < -50;

              return (
                <div
                  key={todo.id}
                  className="relative overflow-hidden rounded-lg"
                >
                  {/* スワイプ背景（完了: 右スワイプ） */}
                  <div className={`absolute inset-0 flex items-center justify-start pl-4 bg-green-500 transition-opacity ${showCompleteHint ? 'opacity-100' : 'opacity-0'}`}>
                    <span className="text-white font-medium">完了</span>
                  </div>
                  {/* スワイプ背景（削除: 左スワイプ） */}
                  <div className={`absolute inset-0 flex items-center justify-end pr-4 bg-red-500 transition-opacity ${showDeleteHint ? 'opacity-100' : 'opacity-0'}`}>
                    <span className="text-white font-medium">削除</span>
                  </div>
                  {/* カード本体 */}
                  <div
                    className="card p-4 cursor-pointer hover:bg-gray-50 transition-colors relative bg-white"
                    style={{
                      transform: `translateX(${swipeOffset}px)`,
                      transition: isCurrentSwiping ? 'none' : 'transform 0.3s ease-out',
                    }}
                    onClick={() => handleOpenTodoDetail(todo)}
                    onTouchStart={(e) => handleTodoSwipeStart(todo.id, e.touches[0].clientX)}
                    onTouchMove={(e) => handleTodoSwipeMove(e.touches[0].clientX)}
                    onTouchEnd={handleTodoSwipeEnd}
                  >
                    {/* タイトル */}
                    <p className="text-base text-text-primary font-medium line-clamp-2">
                      {todo.title}
                    </p>

                    {/* 次の一手 */}
                    {todo.next_step && (
                      <p className="text-sm text-terracotta mt-1 line-clamp-1">
                        → {todo.next_step}
                      </p>
                    )}

                    {/* メタ情報 */}
                    <div className="flex gap-2 mt-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${getDueBadgeClass(dueType)}`}>
                        {getDueBadgeLabel(dueType)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* やること詳細モーダル */}
      {selectedTodo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={handleCloseTodoDetail}>
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-text-primary">やること詳細</h3>
              <button
                onClick={handleCloseTodoDetail}
                className="text-text-secondary hover:text-text-primary"
              >
                ✕
              </button>
            </div>

            {/* やること名 */}
            <div className="mb-4">
              <label className="block text-sm text-text-secondary mb-1">やること名</label>
              <input
                type="text"
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none"
              />
            </div>

            {/* 期限 */}
            <div className="mb-4">
              <label className="block text-sm text-text-secondary mb-1">期限</label>
              <input
                type="date"
                value={editingDueDate}
                onChange={(e) => setEditingDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none"
              />
            </div>

            {/* 次の一手 */}
            <div className="mb-6">
              <label className="block text-sm text-text-secondary mb-1">次の一手</label>
              <textarea
                value={editingNextStep}
                onChange={(e) => setEditingNextStep(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none resize-none"
              />
            </div>

            {/* アクションボタン */}
            <div className="flex gap-3">
              <button
                onClick={() => handleDeleteTodo(selectedTodo.id)}
                className="flex-1 px-4 py-3 bg-gray-100 text-red-600 rounded-lg font-medium hover:bg-red-100"
              >
                削除
              </button>
              <button
                onClick={() => handleCompleteTodo(selectedTodo.id)}
                className="flex-1 px-4 py-3 bg-terracotta text-white rounded-lg font-medium hover:bg-terracotta/90"
              >
                完了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Phase 3追加: 3つだけを更新しますか？ダイアログ */}
      {showUpdateDailyFocusDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg p-6 max-w-sm mx-4 shadow-xl">
            <h3 className="text-lg font-bold text-text-primary mb-4">
              3つだけを更新しますか？
            </h3>
            <p className="text-sm text-text-secondary mb-6">
              やることが追加されました。AIで「3つだけ」を再選定しますか？
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowUpdateDailyFocusDialog(false)}
                disabled={isUpdatingDailyFocus}
                className="flex-1 px-4 py-3 bg-surface text-text-primary rounded-lg font-medium disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                onClick={handleUpdateDailyFocus}
                disabled={isUpdatingDailyFocus}
                className="flex-1 px-4 py-3 bg-terracotta text-white rounded-lg font-medium disabled:opacity-50"
              >
                {isUpdatingDailyFocus ? '更新中...' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

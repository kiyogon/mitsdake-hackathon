"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
// import { useRouter } from "next/navigation"; // 将来の画面遷移用に残す
import { Task as BaseTask, DailyFocus, ProjectTag } from "@/types/database";

// Task型を拡張（Phase 5で追加されるフィールド対応）
interface Task extends BaseTask {
  project_tag_id?: string | null;
  reason?: string | null;
}
// WaitingReleaseDialog は新コンセプトでは不要
import { FocusMode } from "@/components/focus/FocusMode";
import { useMainPageRealtime, useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";
import {
  useV1DailyFocus,
  useV1CalendarEvents,
  useV1Memo,
  useV1ActiveTasks,
  useV1WaitingTasks,
  useProjectTags,
  v1QueryKeys,
} from "@/lib/hooks/use-queries-v2";

interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

interface FocusCardProps {
  task: Task | null;
  position: number;
  onFocusClick: (task: Task) => void;
  onCardClick: (task: Task) => void;
  projectTag?: ProjectTag | null;
}

function FocusCard({ task, position: _position, onFocusClick, onCardClick, projectTag }: FocusCardProps) {
  if (!task) {
    return (
      <div className="card p-3 flex items-center justify-center h-20 border-2 border-dashed border-divider">
        <p className="text-text-secondary text-sm">未設定</p>
      </div>
    );
  }

  const getDueClass = (dueType: string) => {
    switch (dueType) {
      case "overdue":
        return "due-badge due-overdue";
      case "today":
        return "due-badge due-today";
      default:
        return "due-badge due-default";
    }
  };

  const getDueLabel = (dueType: string) => {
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
  };

  // 根拠を生成（ルールベース）
  const generateReason = (task: Task): string | null => {
    // 既にreasonがあれば使用
    if (task.reason) return task.reason;

    // ルールベースで生成
    if (task.due_type === "overdue") return "期限を過ぎています";
    if (task.due_type === "today") return "今日が期限です";
    if (task.due_type === "tomorrow") return "明日が期限です";

    // 放置日数チェック
    if (task.last_touched_at) {
      const lastTouched = new Date(task.last_touched_at);
      const now = new Date();
      const daysSince = Math.floor((now.getTime() - lastTouched.getTime()) / (1000 * 60 * 60 * 24));
      if (daysSince >= 14) return `${daysSince}日間触れていません`;
    }

    // 見積もり時間
    if (task.estimate_min && task.estimate_min <= 15) return `${task.estimate_min}分で終わります`;

    return null;
  };

  const reason = generateReason(task);

  // コンパクト版カード (PC/モバイル共通)
  return (
    <div
      className="card p-3 cursor-pointer hover:bg-gray-50 transition-colors"
      onClick={() => onCardClick(task)}
    >
      <div className="flex justify-between items-start gap-2">
        <div className="flex-1 min-w-0">
          {/* タグバッジ + タスク名 */}
          <div className="flex items-center gap-2 mb-1">
            {projectTag && (
              <span
                className="text-xs px-1.5 py-0.5 rounded flex-shrink-0"
                style={{ backgroundColor: `${projectTag.color}20`, color: projectTag.color }}
              >
                {projectTag.name}
              </span>
            )}
            <p className="text-sm text-text-secondary line-clamp-1 flex-1">
              {task.title}
            </p>
          </div>

          {/* 次の一手 */}
          <p className="text-xs text-terracotta font-medium mb-0.5">
            次の一手
          </p>
          <p className="text-xl font-medium text-terracotta mb-2 line-clamp-2">
            {task.next_step || task.title}
          </p>

          {/* メタ情報 */}
          <div className="flex gap-2 items-center text-xs flex-wrap">
            {task.estimate_min && (
              <span className="text-text-secondary">
                {task.estimate_min}分
              </span>
            )}
            <span className={getDueClass(task.due_type)}>
              {getDueLabel(task.due_type)}
            </span>
          </div>

          {/* 根拠 */}
          {reason && (
            <p className="text-xs text-dusty mt-1 line-clamp-1">
              💡 {reason}
            </p>
          )}
        </div>

        {/* 集中するボタン */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFocusClick(task);
          }}
          className="bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white text-xs px-3 py-2 rounded-2xl font-medium flex-shrink-0 hover:opacity-90 transition-all text-center leading-tight"
        >
          集中<br />する
        </button>
      </div>
    </div>
  );
}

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
}

// 期限タイプを計算
function getDueTypeFromDate(dueDate: string | null): string {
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

export default function MainPage() {
  // const router = useRouter(); // 将来の画面遷移用に残す
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // React Query hooks (with staleTime caching)
  const { data: dailyFocusData, isLoading: isFocusLoading } = useV1DailyFocus();
  const { data: calendarData, isLoading: isCalendarLoading } = useV1CalendarEvents();
  const { data: memoData, isLoading: isMemoLoading } = useV1Memo();
  const { data: todosData, isLoading: isTodosLoading } = useV1ActiveTasks();
  const { data: waitingData, isLoading: isWaitingLoading } = useV1WaitingTasks();
  const { data: projectTagsData, isLoading: isProjectTagsLoading } = useProjectTags();

  // Derived state from React Query
  const dailyFocus = dailyFocusData?.daily_focus || null;
  const tasks = (dailyFocusData?.tasks || []) as Task[];
  const calendarEvents = calendarData?.events || [];
  const calendarSource = calendarData?.source || "mock";
  const [unsortedText, setUnsortedText] = useState("");
  const todos = todosData?.tasks || [];
  const waitingTasks = (waitingData?.tasks || []) as unknown as Task[];
  const projectTags = projectTagsData || [];
  const loading = isFocusLoading || isCalendarLoading || isMemoLoading || isTodosLoading || isWaitingLoading || isProjectTagsLoading;

  // 案件タグフィルタ状態（null = All）
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);

  // プロジェクトタグのマッピング（ID -> ProjectTag）
  const projectTagMap = useMemo(() => {
    const map = new Map<string, ProjectTag>();
    projectTags.forEach((tag) => map.set(tag.id, tag));
    return map;
  }, [projectTags]);

  // Sync memo data from query to local state for editing
  useEffect(() => {
    if (memoData?.unsorted !== undefined) {
      setUnsortedText(memoData.unsorted);
    }
  }, [memoData?.unsorted]);

  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [isFocusModeOpen, setIsFocusModeOpen] = useState(false);

  // Memo state (for PC integrated view) - Phase 2: 未整理 / やること
  const [memoTab, setMemoTab] = useState<"unsorted" | "todo">("unsorted");
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  // 候補処理中のID（ローディング表示用）
  const [processingCandidateId, setProcessingCandidateId] = useState<string | null>(null);
  // Phase 3追加: 3つだけ更新ダイアログ
  const [showUpdateDailyFocusDialog, setShowUpdateDailyFocusDialog] = useState(false);
  const [isUpdatingDailyFocus, setIsUpdatingDailyFocus] = useState(false);

  // やること詳細モーダル用
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<Task | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [editingTaskDueDate, setEditingTaskDueDate] = useState("");
  const [editingTaskNextStep, setEditingTaskNextStep] = useState("");
  // スワイプ検出用
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [swipeCurrentX, setSwipeCurrentX] = useState<number | null>(null);
  // やることリストスワイプ用
  const [swipingTodoId, setSwipingTodoId] = useState<string | null>(null);
  const [todoSwipeX, setTodoSwipeX] = useState<number>(0);

  // Invalidate all v1 queries (used for refetch after mutations)
  // await を除去してバックグラウンドで再フェッチ（UI即時更新）
  const fetchData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['v1'] });
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読
  useMainPageRealtime(fetchData);
  useMemoPageRealtime(fetchData);

  // プリフェッチ: メインページ表示中に他ページのデータを事前取得
  useEffect(() => {
    // tasks ページ用データをバックグラウンドでプリフェッチ
    queryClient.prefetchQuery({
      queryKey: ['v1', 'tasks', 'all'],
      queryFn: async () => {
        const res = await fetch('/api/tasks?status=active,waiting,someday');
        if (!res.ok) throw new Error('Failed to prefetch tasks');
        return res.json();
      },
      staleTime: 30 * 1000,
    });
  }, [queryClient]);

  // メモ保存（デバウンス）- 初回ロード時は保存しない
  const [memoInitialized, setMemoInitialized] = useState(false);
  useEffect(() => {
    if (memoData?.unsorted !== undefined && !memoInitialized) {
      setMemoInitialized(true);
    }
  }, [memoData?.unsorted, memoInitialized]);

  useEffect(() => {
    // 初回ロード完了前、またはmemoDataがない場合は保存しない
    if (!memoInitialized || loading) return;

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
  }, [unsortedText, loading, memoInitialized]);

  const handleFocusClick = (task: Task) => {
    setFocusTask(task);
    setIsFocusModeOpen(true);
  };

  const handleCloseFocusMode = () => {
    setIsFocusModeOpen(false);
    setFocusTask(null);
  };

  const handleCompleteTask = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done", completed_at: new Date().toISOString() }),
    });

    if (!res.ok) {
      throw new Error("タスク完了に失敗しました");
    }

    showToast("タスクを完了しました", "success");
    await fetchData();
  };

  const handleWaitingTask = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "waiting" }),
    });

    if (!res.ok) {
      throw new Error("タスクの待ち設定に失敗しました");
    }

    showToast("タスクを待ちに設定しました", "success");
    await fetchData();
  };

  // 待ち中タスクをアクティブに戻す
  const handleReleaseWaiting = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });

    if (!res.ok) {
      throw new Error("タスクの解除に失敗しました");
    }

    showToast("タスクをアクティブに戻しました", "success");
    await fetchData();
  };

  const [isReproposing, setIsReproposing] = useState(false);
  const [reproposeDone, setReproposeDone] = useState(false);

  const handleRepropose = async () => {
    setIsReproposing(true);
    setReproposeDone(false);
    try {
      const res = await fetch("/api/internal/calc-today-focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error("再提案に失敗しました");
      }

      // Toast通知を表示
      showToast("今日の3つを再計算しました", "success");

      // ボタンの状態を更新
      setReproposeDone(true);

      // データを再取得
      await fetchData();

      // 3秒後にボタンを元に戻す
      setTimeout(() => setReproposeDone(false), 3000);
    } catch (error) {
      console.error("再提案エラー:", error);
      showToast("再提案に失敗しました", "warning");
    } finally {
      setIsReproposing(false);
    }
  };

  // メモ整理提案
  const handleMemoSort = async () => {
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
  const handleApplyCandidate = async (candidate: SortingCandidate, action: string) => {
    setProcessingCandidateId(candidate.id);
    try {
      const res = await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action }),
      });
      const result = await res.json();

      if (result.action === "todo") {
        showToast(`やること「${candidate.title}」を追加しました`, "success");
      } else if (result.action === "note") {
        showToast(`ノート「${candidate.title}」を追加しました`, "success");
      }

      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));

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
    } finally {
      setProcessingCandidateId(null);
    }
  };

  // Phase 3追加: 3つだけを更新
  const handleUpdateDailyFocusFromDialog = async () => {
    setIsUpdatingDailyFocus(true);
    try {
      await fetch('/api/internal/calc-today-focus', { method: 'POST' });
      showToast("3つだけを更新しました", "success");
      setShowUpdateDailyFocusDialog(false);
      await fetchData();
    } catch (error) {
      console.error("Failed to update daily focus:", error);
      showToast("更新に失敗しました", "warning");
    } finally {
      setIsUpdatingDailyFocus(false);
    }
  };

  // 候補をスキップ
  const handleSkipCandidate = async (candidate: SortingCandidate) => {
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

  // やること詳細モーダルを開く
  const handleOpenTaskDetail = (task: Task) => {
    setSelectedTaskForDetail(task);
    setEditingTaskTitle(task.title);
    // due_typeからdue_dateを推測（簡易対応）
    const today = new Date();
    if (task.due_type === "today") {
      setEditingTaskDueDate(today.toISOString().split("T")[0]);
    } else if (task.due_type === "tomorrow") {
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      setEditingTaskDueDate(tomorrow.toISOString().split("T")[0]);
    } else {
      setEditingTaskDueDate("");
    }
    setEditingTaskNextStep(task.next_step || "");
  };

  // やること詳細モーダルを閉じる
  const handleCloseTaskDetail = () => {
    setSelectedTaskForDetail(null);
    setEditingTaskTitle("");
    setEditingTaskDueDate("");
    setEditingTaskNextStep("");
    setSwipeStartX(null);
    setSwipeCurrentX(null);
  };

  // やることを更新（デバウンス）
  useEffect(() => {
    if (!selectedTaskForDetail) return;

    const timer = setTimeout(async () => {
      try {
        await fetch(`/api/tasks/${selectedTaskForDetail.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editingTaskTitle,
            next_step: editingTaskNextStep || null,
          }),
        });
      } catch (error) {
        console.error("Failed to update task:", error);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [editingTaskTitle, editingTaskNextStep, selectedTaskForDetail]);

  // やることを完了（詳細モーダルから）
  const handleCompleteTaskFromDetail = async () => {
    if (!selectedTaskForDetail) return;
    try {
      await fetch(`/api/tasks/${selectedTaskForDetail.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done", completed_at: new Date().toISOString() }),
      });
      showToast("完了しました", "success");
      handleCloseTaskDetail();
      fetchData();
    } catch (error) {
      console.error("Failed to complete task:", error);
      showToast("完了に失敗しました", "warning");
    }
  };

  // やることを削除（詳細モーダルから）
  const handleDeleteTaskFromDetail = async () => {
    if (!selectedTaskForDetail) return;
    try {
      await fetch(`/api/tasks/${selectedTaskForDetail.id}`, {
        method: "DELETE",
      });
      showToast("削除しました", "success");
      handleCloseTaskDetail();
      fetchData();
    } catch (error) {
      console.error("Failed to delete task:", error);
      showToast("削除に失敗しました", "warning");
    }
  };

  // スワイプ開始
  const handleTouchStart = (e: React.TouchEvent) => {
    setSwipeStartX(e.touches[0].clientX);
    setSwipeCurrentX(e.touches[0].clientX);
  };

  // スワイプ中
  const handleTouchMove = (e: React.TouchEvent) => {
    if (swipeStartX === null) return;
    setSwipeCurrentX(e.touches[0].clientX);
  };

  // スワイプ終了
  const handleTouchEnd = () => {
    if (swipeStartX === null || swipeCurrentX === null) return;

    const diff = swipeCurrentX - swipeStartX;
    const threshold = 100; // スワイプ判定閾値

    if (diff > threshold) {
      // 右スワイプ → 完了
      handleCompleteTaskFromDetail();
    } else if (diff < -threshold) {
      // 左スワイプ → 削除
      handleDeleteTaskFromDetail();
    }

    setSwipeStartX(null);
    setSwipeCurrentX(null);
  };

  // スワイプのオフセット計算
  const getSwipeOffset = () => {
    if (swipeStartX === null || swipeCurrentX === null) return 0;
    return swipeCurrentX - swipeStartX;
  };

  // やること完了（左側パネル用）
  const handleCompleteTodoInPanel = async (todoId: string) => {
    try {
      await fetch(`/api/tasks/${todoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done", completed_at: new Date().toISOString() }),
      });
      showToast("完了しました", "success");
      // データ再取得（3つだけも更新されるため）
      fetchData();
    } catch (error) {
      console.error("Failed to complete todo:", error);
      showToast("完了に失敗しました", "warning");
    }
  };

  // やること削除（左側パネル用）
  const handleDeleteTodoInPanel = async (todoId: string) => {
    try {
      await fetch(`/api/tasks/${todoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "deleted" }),
      });
      showToast("削除しました", "success");
      // データ再取得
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
      await handleCompleteTodoInPanel(swipingTodoId);
    } else if (todoSwipeX < -threshold) {
      // 左スワイプ → 削除
      await handleDeleteTodoInPanel(swipingTodoId);
    }

    // 状態リセット
    setSwipingTodoId(null);
    setTodoSwipeX(0);
    setSwipeStartX(null);
  };

  // 3つのスロットを作成（空の場合は null）
  // タグでフィルタリング
  const focusSlotsUnfiltered: (Task | null)[] = [
    tasks.find((t) => t.id === dailyFocus?.task_id_1) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_2) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_3) || null,
  ];

  // 選択されたタグでフィルタリング
  const focusSlots = useMemo(() => {
    if (!selectedTagId) return focusSlotsUnfiltered;
    return focusSlotsUnfiltered.map((task) => {
      if (!task) return null;
      // project_tag_idがタスクにあるかチェック
      const taskTagId = task?.project_tag_id;
      if (selectedTagId === 'untagged') {
        return !taskTagId ? task : null;
      }
      return taskTagId === selectedTagId ? task : null;
    });
  }, [focusSlotsUnfiltered, selectedTagId]);

  // 有効なスロット数をカウント（フィルタリング後）
  const activeFocusCount = focusSlots.filter((t) => t !== null).length;

  // 現在時刻以降のスケジュールのみ表示（終日イベントは常に表示）
  const upcomingEvents = calendarEvents.filter((event) => {
    if (event.isAllDay) return true;
    const now = new Date();
    const eventEnd = new Date(event.end);
    return eventEnd > now;
  });

  if (loading) {
    return (
      <div className="p-4">
        <div className="animate-pulse">
          <div className="h-8 bg-surface rounded mb-6 w-48" />
          <div className="h-32 bg-surface rounded mb-3" />
          <div className="h-32 bg-surface rounded mb-3" />
          <div className="h-32 bg-surface rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-56px)] lg:gap-6 lg:p-8">
      {/* ===== PC版: 左側メモ (74%) / 右側メイン情報 (26%) ===== */}
      {/* ===== モバイル: 今日の3つのみ表示 ===== */}

      {/* 左側: 雑メモエリア (PCのみ表示、74%) - Phase 2: 未整理 / やること */}
      <div className="hidden lg:flex lg:w-[74%] flex-col">
        {/* 雑メモヘッダー: PC版はタイトルの下にサブタブを配置 */}
        <div className="mb-4">
          <h1 className="text-[28px] font-bold text-text-primary mb-3">雑メモ</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMemoTab("unsorted")}
              className={`chip ${memoTab === "unsorted" ? "chip-active" : "chip-default"}`}
            >
              未整理
              {unsortedText.trim() && (
                <span className="ml-1 text-xs opacity-70">
                  ({unsortedText.trim().split("\n").filter(line => line.trim()).length})
                </span>
              )}
            </button>
            <button
              onClick={() => setMemoTab("todo")}
              className={`chip ${memoTab === "todo" ? "chip-active" : "chip-default"}`}
            >
              やること
              {todos.length > 0 && (
                <span className="ml-1 text-xs opacity-70">
                  ({todos.length})
                </span>
              )}
            </button>
            {memoTab === "unsorted" && (
              <AIButton
                onClick={handleMemoSort}
                disabled={isSorting || sortDone || !unsortedText.trim()}
                size="sm"
              >
                {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理提案"}
              </AIButton>
            )}
          </div>
        </div>

        {/* 整理提案プレビュー */}
        {showPreview && candidates.length > 0 && (
          <div className="mx-4 mt-4 p-4 bg-cream rounded-lg border border-terracotta/30">
            <div className="flex justify-between items-center mb-3">
              <h2 className="font-bold text-text-primary">整理提案</h2>
              <button
                onClick={() => setShowPreview(false)}
                className="text-text-secondary text-sm"
              >
                閉じる
              </button>
            </div>
            <div className="space-y-2 max-h-40 overflow-auto">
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
                      onClick={() => handleApplyCandidate(candidate, candidate.kind === "todo" ? "task" : "note")}
                      disabled={processingCandidateId === candidate.id}
                      className="text-xs px-2 py-1 bg-terracotta text-white rounded disabled:opacity-50"
                    >
                      {processingCandidateId === candidate.id ? "処理中..." : (candidate.kind === "todo" ? "タスクへ" : "ノートへ")}
                    </button>
                    <button
                      onClick={() => handleSkipCandidate(candidate)}
                      disabled={processingCandidateId === candidate.id}
                      className="text-xs px-2 py-1 bg-gray-300 text-gray-700 rounded disabled:opacity-50"
                    >
                      スキップ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* コンテンツエリア */}
        <div className="flex-1 p-4 overflow-hidden">
          {memoTab === "unsorted" ? (
            <textarea
              value={unsortedText}
              onChange={(e) => setUnsortedText(e.target.value)}
              placeholder="思いついたことを書き留めましょう..."
              className="w-full h-full resize-none p-4 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none text-base lg:text-lg"
            />
          ) : (
            /* やることリスト */
            <div className="h-full overflow-auto space-y-2">
              {todos.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <p className="text-text-secondary">やることがありません</p>
                </div>
              ) : (
                todos.map((todo) => {
                  const dueType = getDueTypeFromDate(todo.due_date);
                  // TodoをTask形式に変換してモーダルを開く
                  const handleTodoClick = () => {
                    const taskLike: Task = {
                      id: todo.id,
                      user_id: "",
                      title: todo.title,
                      status: "active",
                      next_step: todo.next_step,
                      due_type: dueType,
                      due_at: todo.due_date,
                      estimate_min: null,
                      created_at: todo.created_at,
                      updated_at: todo.created_at,
                      completed_at: null,
                      category: "",
                      completed_next_steps: [],
                      completion_criteria: null,
                      last_touched_at: null,
                      priority_score: null,
                    };
                    handleOpenTaskDetail(taskLike);
                  };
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
                        onClick={handleTodoClick}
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
                          <span className={`text-xs px-2 py-0.5 rounded ${
                            dueType === "overdue" ? "bg-red-100 text-red-700" :
                            dueType === "today" ? "bg-terracotta/20 text-terracotta" :
                            dueType === "tomorrow" ? "bg-mustard/20 text-mustard" :
                            "bg-gray-100 text-gray-600"
                          }`}>
                            {dueType === "overdue" ? "期限超過" :
                             dueType === "today" ? "今日" :
                             dueType === "tomorrow" ? "明日" :
                             dueType === "week" ? "今週" : "いつか"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* 右側: 今日の3つ + 待ち中 + スケジュール (固定幅・PC/モバイル共通) */}
      <div className="w-full lg:w-[360px] lg:min-w-[360px] lg:flex-shrink-0 p-4 lg:pt-0 lg:pb-8 lg:pl-0 lg:pr-0 overflow-y-auto">
        {/* 今やる3つだけ */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-3 gap-2">
            <h3 className="text-2xl font-bold text-text-primary leading-tight whitespace-nowrap">
              今やる3つだけ
            </h3>
            <AIButton
              onClick={handleRepropose}
              disabled={isReproposing || reproposeDone}
              size="sm"
              className="flex-shrink-0"
            >
              {isReproposing ? "提案中..." : reproposeDone ? "更新完了" : "AIで再提案"}
            </AIButton>
          </div>

          {/* 案件タグチップ */}
          {projectTags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              <button
                onClick={() => setSelectedTagId(null)}
                className={`text-xs px-3 py-1 rounded-full transition-colors ${
                  selectedTagId === null
                    ? 'bg-terracotta text-white'
                    : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
                }`}
              >
                All
              </button>
              {projectTags.map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => setSelectedTagId(tag.id)}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${
                    selectedTagId === tag.id
                      ? 'text-white'
                      : 'hover:opacity-80'
                  }`}
                  style={{
                    backgroundColor: selectedTagId === tag.id ? tag.color : `${tag.color}20`,
                    color: selectedTagId === tag.id ? 'white' : tag.color,
                  }}
                >
                  {tag.name}
                </button>
              ))}
              <button
                onClick={() => setSelectedTagId('untagged')}
                className={`text-xs px-3 py-1 rounded-full transition-colors ${
                  selectedTagId === 'untagged'
                    ? 'bg-gray-500 text-white'
                    : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
                }`}
              >
                未分類
              </button>
            </div>
          )}

          {/* 3枚カード (コンパクト版) */}
          <div className="space-y-2">
            {focusSlots.map((task, index) => {
              const taskTagId = task?.project_tag_id;
              const projectTag = taskTagId ? projectTagMap.get(taskTagId) : null;
              return (
                <FocusCard
                  key={index}
                  task={task}
                  position={index + 1}
                  onFocusClick={handleFocusClick}
                  onCardClick={handleOpenTaskDetail}
                  projectTag={projectTag}
                />
              );
            })}
          </div>

          {/* フィルタリング時のヒント */}
          {selectedTagId && activeFocusCount === 0 && (
            <p className="text-sm text-text-secondary text-center py-4">
              このタグのやることがありません
            </p>
          )}
        </div>

        {/* 待ち中 & スケジュール（2カラム） */}
        <div className="grid grid-cols-2 gap-3">
          {/* 待ち中 */}
          <div>
            <h3 className="text-base font-medium text-text-primary mb-2">
              待ち中
              {waitingTasks.length > 0 && (
                <span className="ml-1 text-xs text-text-secondary">({waitingTasks.length})</span>
              )}
            </h3>
            {waitingTasks.length > 0 ? (
              <div className="space-y-2">
                {waitingTasks.slice(0, 3).map((task) => {
                  const taskTagId = task?.project_tag_id;
                  const taskTag = taskTagId ? projectTagMap.get(taskTagId) : null;
                  return (
                    <div key={task.id} className="card py-2 px-3">
                      {/* タグバッジ */}
                      {taskTag && (
                        <span
                          className="text-xs px-1.5 py-0.5 rounded mb-1 inline-block"
                          style={{ backgroundColor: `${taskTag.color}20`, color: taskTag.color }}
                        >
                          {taskTag.name}
                        </span>
                      )}
                      <p className="text-sm text-text-primary line-clamp-2 mb-1">
                        {task.title}
                      </p>
                      <button
                        onClick={() => handleReleaseWaiting(task.id)}
                        className="text-xs text-dusty hover:text-dusty/80"
                      >
                        Todayへ戻す
                      </button>
                    </div>
                  );
                })}
                {waitingTasks.length > 3 && (
                  <p className="text-xs text-text-secondary text-center">
                    +{waitingTasks.length - 3}件
                  </p>
                )}
              </div>
            ) : (
              <div className="card py-3 px-3">
                <p className="text-sm text-text-secondary">なし</p>
              </div>
            )}
          </div>

          {/* スケジュール */}
          {upcomingEvents.length > 0 && (
            <div>
              <h3 className="text-base font-medium text-text-primary mb-2">
                スケジュール
                {calendarSource === "google" && (
                  <span className="ml-2 text-terracotta text-xs">●連携中</span>
                )}
              </h3>
              <div className="space-y-2">
                {upcomingEvents.slice(0, 2).map((event) => (
                  <div key={event.id} className="card py-2 px-3">
                    <div className="text-xs text-text-secondary mb-1">
                      {event.isAllDay
                        ? "終日"
                        : new Date(event.start).toLocaleTimeString("ja-JP", {
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: false,
                          })}
                    </div>
                    <p className="text-sm text-text-primary line-clamp-2">
                      {event.summary}
                    </p>
                  </div>
                ))}
                {upcomingEvents.length > 2 && (
                  <p className="text-xs text-text-secondary text-center">
                    +{upcomingEvents.length - 2}件
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 集中モード */}
      {focusTask && (
        <FocusMode
          task={focusTask}
          isOpen={isFocusModeOpen}
          onClose={handleCloseFocusMode}
          onComplete={handleCompleteTask}
          onWaiting={handleWaitingTask}
          onRefresh={fetchData}
        />
      )}

      {/* やること詳細モーダル */}
      {selectedTaskForDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={handleCloseTaskDetail}
        >
          <div
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            style={{
              transform: `translateX(${getSwipeOffset()}px)`,
              transition: swipeStartX ? "none" : "transform 0.3s ease-out",
            }}
          >
            {/* スワイプ背景インジケーター */}
            {getSwipeOffset() > 50 && (
              <div className="absolute inset-y-0 left-0 w-20 bg-green-500/20 flex items-center justify-center">
                <span className="text-green-600 font-bold">完了</span>
              </div>
            )}
            {getSwipeOffset() < -50 && (
              <div className="absolute inset-y-0 right-0 w-20 bg-red-500/20 flex items-center justify-center">
                <span className="text-red-600 font-bold">削除</span>
              </div>
            )}

            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-text-primary">やること詳細</h3>
              <button
                onClick={handleCloseTaskDetail}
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
                value={editingTaskTitle}
                onChange={(e) => setEditingTaskTitle(e.target.value)}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none"
              />
            </div>

            {/* 期限 */}
            <div className="mb-4">
              <label className="block text-sm text-text-secondary mb-1">期限</label>
              <input
                type="date"
                value={editingTaskDueDate}
                onChange={(e) => setEditingTaskDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none"
              />
            </div>

            {/* 次の一手 */}
            <div className="mb-6">
              <label className="block text-sm text-text-secondary mb-1">次の一手</label>
              <textarea
                value={editingTaskNextStep}
                onChange={(e) => setEditingTaskNextStep(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none resize-none"
              />
            </div>

            {/* 集中するボタン */}
            <button
              onClick={() => {
                handleCloseTaskDetail();
                handleFocusClick(selectedTaskForDetail);
              }}
              className="w-full mb-4 py-3 bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white rounded-lg font-medium hover:opacity-90 transition-all"
            >
              集中する
            </button>

            {/* スワイプヒント（モバイルのみ） */}
            <p className="text-xs text-text-secondary text-center mb-4 lg:hidden">
              ← 左スワイプで削除 / 右スワイプで完了 →
            </p>

            {/* アクションボタン（PC用） */}
            <div className="flex gap-3">
              <button
                onClick={handleDeleteTaskFromDetail}
                className="flex-1 px-4 py-3 bg-gray-100 text-red-600 rounded-lg font-medium hover:bg-red-100"
              >
                削除
              </button>
              <button
                onClick={handleCompleteTaskFromDetail}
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
                onClick={handleUpdateDailyFocusFromDialog}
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

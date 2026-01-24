"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { Task as BaseTask, ProjectTag } from "@/types/database";

// Task型を拡張（Phase 5で追加されるフィールド対応）
interface Task extends BaseTask {
  project_tag_id?: string | null;
  reason?: string | null;
}

// Components（重いコンポーネントは動的インポート）
const FocusMode = dynamic(() => import("@/components/focus/FocusMode").then(mod => ({ default: mod.FocusMode })), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-black/50 flex items-center justify-center"><div className="animate-pulse bg-surface w-96 h-64 rounded-lg" /></div>,
});
import { FocusCard } from "@/components/home/FocusCard";
import { TaskDetailModal, UpdateDailyFocusDialog } from "@/components/home/TaskDetailModal";
import { SortingCandidate as MemoSortingCandidate } from "@/components/home/MemoSortingUI";
import { TodoItem } from "@/components/home/TodoListPanel";
import { DailyFocusPanel, CalendarEvent as FocusPanelCalendarEvent } from "@/components/home/DailyFocusPanel";
import { MemoPanel } from "@/components/home/MemoPanel";

// Hooks
import { useMainPageRealtime, useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { useTodoSwipe } from "@/lib/hooks/useTodoSwipe";
import { useDebounce, useAutoResetFlag } from "@/lib/hooks/useDebounce";
import {
  MEMO_SAVE_DEBOUNCE_MS,
  TASK_EDIT_DEBOUNCE_MS,
  AUTO_RESET_DELAY_MS,
  PREFETCH_STALE_TIME_MS,
} from "@/lib/constants/timing";
import {
  useV1DailyFocus,
  useV1CalendarEvents,
  useV1Memo,
  useV1ActiveTasks,
  useV1WaitingTasks,
  useProjectTags,
  useInvalidateQueries,
} from "@/lib/hooks/use-queries-v2";
import { computeDueType } from "@/lib/utils/due-date";

// CalendarEvent型はDailyFocusPanelからFocusPanelCalendarEventとしてインポート
type CalendarEvent = FocusPanelCalendarEvent;

// SortingCandidate型はMemoSortingUIからインポート
// TodoItem型はTodoListPanelからインポート

// ローカルで使用するTodo型（TodoItemを拡張）
interface Todo extends TodoItem {
  status: string;
}

export default function MainPage() {
  // const router = useRouter(); // 将来の画面遷移用に残す
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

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
  // localStorage優先で即座に画面間同期
  useEffect(() => {
    // localStorageから最新値を取得（画面間同期用）
    const cached = localStorage.getItem('mitsudake_memo_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        // 5分以内のキャッシュを優先
        if (parsed.timestamp && Date.now() - parsed.timestamp < 5 * 60 * 1000) {
          setUnsortedText(parsed.unsorted ?? '');
          return;
        }
      } catch {
        // parse error, fall through to memoData
      }
    }
    // キャッシュがなければReact Queryデータを使用
    if (memoData?.unsorted !== undefined) {
      setUnsortedText(memoData.unsorted);
    }
  }, [memoData?.unsorted]);

  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [isFocusModeOpen, setIsFocusModeOpen] = useState(false);

  // Memo state (for PC integrated view) - Phase 2: 未整理 / やること
  const [memoTab, setMemoTab] = useState<"unsorted" | "todo">("unsorted");
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useAutoResetFlag(false, AUTO_RESET_DELAY_MS);
  const [candidates, setCandidates] = useState<MemoSortingCandidate[]>([]);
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

  // Phase 38.1.4: 精密なクエリ無効化
  const invalidate = useInvalidateQueries();

  // 全データを再取得（従来のfetchDataの代わり、フォールバック用）
  const fetchData = useCallback(() => {
    invalidate.all();
  }, [invalidate]);

  // Supabase Realtimeでデータ変更を購読（user_idでフィルタ）
  useMainPageRealtime(fetchData, user?.id);
  useMemoPageRealtime(fetchData, user?.id);

  // プリフェッチ: メインページ表示中に他ページのデータを事前取得
  useEffect(() => {
    // tasks ページ用データをバックグラウンドでプリフェッチ
    // 実際に使用されるqueryKeyに合わせる（'active'と'waiting'を個別に）
    queryClient.prefetchQuery({
      queryKey: ['v1', 'tasks', 'active'],
      queryFn: async () => {
        const res = await fetch('/api/tasks?status=active');
        if (!res.ok) throw new Error('Failed to prefetch active tasks');
        return res.json();
      },
      staleTime: PREFETCH_STALE_TIME_MS,
    });
    queryClient.prefetchQuery({
      queryKey: ['v1', 'tasks', 'waiting'],
      queryFn: async () => {
        const res = await fetch('/api/tasks?status=waiting');
        if (!res.ok) throw new Error('Failed to prefetch waiting tasks');
        return res.json();
      },
      staleTime: PREFETCH_STALE_TIME_MS,
    });
    // notes ページ用データもプリフェッチ
    queryClient.prefetchQuery({
      queryKey: ['v1', 'notes'],
      queryFn: async () => {
        const res = await fetch('/api/notes');
        if (!res.ok) throw new Error('Failed to prefetch notes');
        return res.json();
      },
      staleTime: PREFETCH_STALE_TIME_MS,
    });
  }, [queryClient]);

  // メモ保存（デバウンス）- 初回ロード時は保存しない
  const [memoInitialized, setMemoInitialized] = useState(false);
  const debouncedUnsortedText = useDebounce(unsortedText, MEMO_SAVE_DEBOUNCE_MS);

  useEffect(() => {
    if (memoData?.unsorted !== undefined && !memoInitialized) {
      setMemoInitialized(true);
    }
  }, [memoData?.unsorted, memoInitialized]);

  useEffect(() => {
    // 初回ロード完了前、またはmemoDataがない場合は保存しない
    if (!memoInitialized || loading) return;

    const saveMemo = async () => {
      try {
        await fetch("/api/memo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ unsorted: debouncedUnsortedText }),
        });
      } catch (error) {
        console.error("Failed to save memo:", error);
      }
    };

    saveMemo();
  }, [debouncedUnsortedText, loading, memoInitialized]);

  // メモ変更時に即座にlocalStorage + React Queryキャッシュを更新（画面間同期用）
  useEffect(() => {
    if (!memoInitialized) return;
    // localStorageに即座保存（画面間同期用）
    localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
      unsorted: unsortedText,
      timestamp: Date.now(),
    }));
    // React Queryキャッシュも更新
    queryClient.setQueryData(['v1', 'memo'], (old: { unsorted: string } | undefined) => ({
      ...old,
      unsorted: unsortedText,
    }));
  }, [unsortedText, memoInitialized, queryClient]);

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
    invalidate.allTasks(); // Phase 38.1.4: 完了時はタスク関連すべて更新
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
    // Phase 38.1.4: 待ち設定時は3つだけ + アクティブ + 待ち中を更新
    invalidate.dailyFocus();
    invalidate.waitingTasks();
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
    // Phase 38.1.4: アクティブ戻し時は3つだけ + アクティブ + 待ち中を更新
    invalidate.dailyFocus();
    invalidate.waitingTasks();
  };

  const [isReproposing, setIsReproposing] = useState(false);
  const [reproposeDone, setReproposeDone] = useAutoResetFlag(false, AUTO_RESET_DELAY_MS);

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

      // ボタンの状態を更新（3秒後に自動リセット）
      setReproposeDone(true);

      // Phase 38.1.4: 再提案時は3つだけのみ更新
      invalidate.dailyFocus();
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
      setSortDone(true); // 3秒後に自動リセット

      if (data.candidates && data.candidates.length > 0) {
        setCandidates(data.candidates);
        setShowPreview(true);
      } else {
        showToast("整理対象の項目がありません", "info");
      }
    } catch (error) {
      console.error("Failed to sort memo:", error);
      showToast("整理提案に失敗しました", "warning");
    } finally {
      setIsSorting(false);
    }
  };

  // 候補を適用
  const handleApplyCandidate = async (candidate: MemoSortingCandidate, action: "task" | "note") => {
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
      // Phase 38.1.4: 3つだけ更新時は dailyFocus のみ
      invalidate.dailyFocus();
    } catch (error) {
      console.error("Failed to update daily focus:", error);
      showToast("更新に失敗しました", "warning");
    } finally {
      setIsUpdatingDailyFocus(false);
    }
  };

  // 候補をスキップ
  const handleSkipCandidate = async (candidate: MemoSortingCandidate) => {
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
  const debouncedEditingTaskTitle = useDebounce(editingTaskTitle, TASK_EDIT_DEBOUNCE_MS);
  const debouncedEditingTaskNextStep = useDebounce(editingTaskNextStep, TASK_EDIT_DEBOUNCE_MS);

  useEffect(() => {
    if (!selectedTaskForDetail) return;

    const updateTask = async () => {
      try {
        await fetch(`/api/tasks/${selectedTaskForDetail.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: debouncedEditingTaskTitle,
            next_step: debouncedEditingTaskNextStep || null,
          }),
        });
      } catch (error) {
        console.error("Failed to update task:", error);
      }
    };

    updateTask();
  }, [debouncedEditingTaskTitle, debouncedEditingTaskNextStep, selectedTaskForDetail]);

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
      invalidate.allTasks(); // Phase 38.1.4: 完了時はタスク関連すべて更新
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
      invalidate.allTasks(); // Phase 38.1.4: 削除時はタスク関連すべて更新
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
      // Phase 38.1.4: 完了時はタスク関連すべて更新
      invalidate.allTasks();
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
      // Phase 38.1.4: 削除時はタスク関連すべて更新
      invalidate.allTasks();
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
      <MemoPanel
        memoTab={memoTab}
        onMemoTabChange={setMemoTab}
        unsortedText={unsortedText}
        onUnsortedTextChange={setUnsortedText}
        todos={todos}
        isSorting={isSorting}
        sortDone={sortDone}
        onMemoSort={handleMemoSort}
        showPreview={showPreview}
        candidates={candidates}
        processingCandidateId={processingCandidateId}
        onClosePreview={() => setShowPreview(false)}
        onApplyCandidate={handleApplyCandidate}
        onSkipCandidate={handleSkipCandidate}
        swipingTodoId={swipingTodoId}
        swipeOffset={todoSwipeX}
        onTodoClick={(todo) => {
          const dueType = computeDueType(todo.due_date);
          const taskLike: Task = {
            id: todo.id,
            user_id: "",
            title: todo.title,
            status: "active",
            next_step: todo.next_step ?? null,
            due_type: dueType,
            due_at: todo.due_date ?? null,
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
        }}
        onSwipeStart={handleTodoSwipeStart}
        onSwipeMove={handleTodoSwipeMove}
        onSwipeEnd={handleTodoSwipeEnd}
      />

      {/* 右側: 今日の3つ + 待ち中 + スケジュール (固定幅・PC/モバイル共通) */}
      <DailyFocusPanel<Task>
        focusSlots={focusSlots}
        waitingTasks={waitingTasks}
        upcomingEvents={upcomingEvents}
        calendarSource={calendarSource}
        projectTags={projectTags}
        projectTagMap={projectTagMap}
        selectedTagId={selectedTagId}
        activeFocusCount={activeFocusCount}
        isReproposing={isReproposing}
        reproposeDone={reproposeDone}
        onSelectTag={setSelectedTagId}
        onRepropose={handleRepropose}
        onFocusClick={handleFocusClick}
        onCardClick={handleOpenTaskDetail}
        onReleaseWaiting={handleReleaseWaiting}
      />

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
      <TaskDetailModal<Task>
        task={selectedTaskForDetail}
        editingTitle={editingTaskTitle}
        editingDueDate={editingTaskDueDate}
        editingNextStep={editingTaskNextStep}
        onTitleChange={setEditingTaskTitle}
        onDueDateChange={setEditingTaskDueDate}
        onNextStepChange={setEditingTaskNextStep}
        onClose={handleCloseTaskDetail}
        onComplete={handleCompleteTaskFromDetail}
        onDelete={handleDeleteTaskFromDetail}
        onFocus={handleFocusClick}
        swipe={{
          offset: getSwipeOffset(),
          startX: swipeStartX,
          handleTouchStart,
          handleTouchMove,
          handleTouchEnd,
        }}
      />

      {/* Phase 3追加: 3つだけを更新しますか？ダイアログ */}
      <UpdateDailyFocusDialog
        isOpen={showUpdateDailyFocusDialog}
        isUpdating={isUpdatingDailyFocus}
        onCancel={() => setShowUpdateDailyFocusDialog(false)}
        onConfirm={handleUpdateDailyFocusFromDialog}
      />
    </div>
  );
}

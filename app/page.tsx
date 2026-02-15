"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { Todo, DailyFocusV2, ProjectTag } from "@/types/database";

// Todo型を拡張（コンポーネントが要求するdue_type + last_touched_at対応）
type Task = Todo & { due_type: string; last_touched_at: string | null };

// Components（重いコンポーネントは動的インポート）
const FocusMode = dynamic(() => import("@/components/focus/FocusMode").then(mod => ({ default: mod.FocusMode })), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-black/50 flex items-center justify-center"><div className="animate-pulse bg-surface w-96 h-64 rounded-lg" /></div>,
});
import { TaskDetailModal, UpdateDailyFocusDialog } from "@/components/home/TaskDetailModal";
import { AILoadingOverlay } from "@/components/ui/AILoadingOverlay";
import { DailyFocusPanel, CalendarEvent as FocusPanelCalendarEvent } from "@/components/home/DailyFocusPanel";

// Hooks
import { useMainPageRealtime, useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { useDebounce, useAutoResetFlag } from "@/lib/hooks/useDebounce";
import {
  MEMO_SAVE_DEBOUNCE_MS,
  TASK_EDIT_DEBOUNCE_MS,
  AUTO_RESET_DELAY_MS,
} from "@/lib/constants/timing";
import {
  useDailyFocus,
  useCalendarEvents,
  useRawMemo,
  useTodos,
  useStaleTodos,
  useWaitingTodos,
  useProjectTags,
  useInvalidateQueries,
  queryKeys,
} from "@/lib/hooks/use-queries-v2";
import { computeDueType } from "@/lib/utils/due-date";
import { syncedFetch } from "@/lib/sync/synced-fetch";
import { useFocusContext } from "@/components/focus/FocusContext";
import { useAppStore, getProjectBgColor } from "@/lib/store/app-store";

// CalendarEvent型はDailyFocusPanelからFocusPanelCalendarEventとしてインポート
type CalendarEvent = FocusPanelCalendarEvent;

/** TodoをTask型（コンポーネント互換）に変換 */
function todoToTask(todo: Todo): Task {
  return {
    ...todo,
    due_type: computeDueType(todo.due_date),
    last_touched_at: todo.last_action_at,
  };
}

export default function MainPage() {
  // const router = useRouter(); // 将来の画面遷移用に残す
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const focusCtx = useFocusContext();

  // React Query hooks (with staleTime caching)
  const { data: dailyFocusData, isLoading: isFocusLoading } = useDailyFocus();
  const { data: calendarData, isLoading: isCalendarLoading } = useCalendarEvents();
  const { data: memoData, isLoading: isMemoLoading } = useRawMemo();
  const { data: todosData, isLoading: isTodosLoading } = useTodos();
  useStaleTodos(); // キャッシュ維持のみ
  const { data: waitingData, isLoading: isWaitingLoading } = useWaitingTodos();
  const { data: projectTagsData, isLoading: isProjectTagsLoading } = useProjectTags();

  // Derived state from React Query
  const dailyFocus = dailyFocusData?.daily_focus || null;
  const focusTodos = useMemo(() => (dailyFocusData?.todos || []).map(todoToTask), [dailyFocusData?.todos]);
  const calendarEvents = calendarData?.events || [];
  const calendarSource = calendarData?.source || "mock";
  const [unsortedText, setUnsortedText] = useState("");
  const waitingTasks = useMemo(() => (waitingData || []).map(todoToTask), [waitingData]);
  const projectTags = projectTagsData || [];
  const loading = isFocusLoading || isCalendarLoading || isMemoLoading || isTodosLoading || isWaitingLoading || isProjectTagsLoading;

  // 案件タグフィルタ状態（グローバル: /memo と共有）
  const selectedTagId = useAppStore((s) => s.selectedProjectTagId);
  const setSelectedTagId = useAppStore((s) => s.setSelectedProjectTagId);

  // プロジェクトタグのマッピング（ID -> ProjectTag）
  const projectTagMap = useMemo(() => {
    const map = new Map<string, ProjectTag>();
    projectTags.forEach((tag) => map.set(tag.id, tag));
    return map;
  }, [projectTags]);

  // Sync memo data from query to local state for editing
  // localStorage優先で即座に画面間同期
  useEffect(() => {
    const serverContent = memoData?.content;
    const serverUpdatedAt = memoData?.updated_at ? new Date(memoData.updated_at).getTime() : 0;

    // localStorageから最新値を取得（画面間同期用）
    const cached = localStorage.getItem('mitsudake_memo_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as { content?: string; unsorted?: string; timestamp?: number };
        const cacheTimestamp = parsed.timestamp ?? 0;

        // サーバーの方が新しい場合はサーバー値を優先
        if (serverContent !== undefined && serverUpdatedAt >= cacheTimestamp) {
          setUnsortedText(serverContent);
          localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
            content: serverContent,
            timestamp: serverUpdatedAt || Date.now(),
          }));
          return;
        }

        // 5分以内のキャッシュを優先
        if (cacheTimestamp && Date.now() - cacheTimestamp < 5 * 60 * 1000) {
          // C2修正: contentキーに統一（unsortedは互換読み取り）
          const cachedContent = parsed.content ?? parsed.unsorted;
          if (cachedContent !== undefined) {
            setUnsortedText(cachedContent);
            // 互換形式で読んだ場合はcontent形式で再保存
            if (parsed.unsorted !== undefined && parsed.content === undefined) {
              localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
                content: cachedContent,
                timestamp: parsed.timestamp,
              }));
            }
            return;
          }
        }
      } catch {
        // parse error, fall through to memoData
      }
    }
    // キャッシュがなければReact Queryデータを使用
    if (serverContent !== undefined) {
      setUnsortedText(serverContent);
    }
  }, [memoData?.content, memoData?.updated_at]);

  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [isFocusModeOpen, setIsFocusModeOpen] = useState(false);

  // FocusContext復帰: 他画面から戻った場合にFocusModeを再表示
  useEffect(() => {
    if (focusCtx.isOpen && focusCtx.todo && !focusTask) {
      const t = focusCtx.todo;
      setFocusTask({
        id: t.id,
        title: t.title,
        next_step: t.next_step,
        estimate_min: t.estimate_min,
        due_date: t.due_date ?? null,
        status: "active",
        user_id: "",
        priority_score: null,
        score_breakdown: { due: 0, impact: 0, urgency: 0, ease: 0, project_priority: 0, independence: 0 },
        created_at: "",
        updated_at: "",
        last_action_at: "",
        completed_at: null,
        deleted_at: null,
        project_tag_id: null,
        reason: null,
        elapsed_seconds: 0,
        due_type: "none",
        last_touched_at: null,
      });
      setIsFocusModeOpen(true);
    }
  }, [focusCtx.isOpen, focusCtx.todo, focusTask]);

  // Phase 3追加: 3つだけ更新ダイアログ
  const [showUpdateDailyFocusDialog, setShowUpdateDailyFocusDialog] = useState(false);
  const [isUpdatingDailyFocus, setIsUpdatingDailyFocus] = useState(false);

  // やること詳細モーダル用
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<Task | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [editingTaskDueDate, setEditingTaskDueDate] = useState("");
  const [editingTaskNextStep, setEditingTaskNextStep] = useState("");
  const [editingTaskEstimate, setEditingTaskEstimate] = useState("");
  const [editingTaskProjectTagId, setEditingTaskProjectTagId] = useState<string | null>(null);
  // スワイプ検出用
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [swipeCurrentX, setSwipeCurrentX] = useState<number | null>(null);
  // Phase 38.1.4: 精密なクエリ無効化
  const invalidate = useInvalidateQueries();

  // 全データを再取得（従来のfetchDataの代わり、フォールバック用）
  const fetchData = useCallback(() => {
    invalidate.all();
  }, [invalidate]);

  // ==================== Optimistic UI Helpers ====================

  type DailyFocusQueryData = { daily_focus: DailyFocusV2; todos: Todo[] };
  const waitingQueryKey = ['todos', 'waiting'] as const;

  /** タスクをキャッシュから即座に除去し、ロールバック関数を返す */
  const optimisticRemoveTask = useCallback((taskId: string) => {
    const prevActive = queryClient.getQueryData<Todo[]>(queryKeys.todos);
    const prevFocus = queryClient.getQueryData<DailyFocusQueryData>(queryKeys.dailyFocus);
    const prevWaiting = queryClient.getQueryData<Todo[]>(waitingQueryKey);

    if (prevActive) {
      queryClient.setQueryData(queryKeys.todos, prevActive.filter((t) => t.id !== taskId));
    }
    if (prevFocus) {
      queryClient.setQueryData(queryKeys.dailyFocus, {
        ...prevFocus,
        todos: prevFocus.todos.filter((t) => t.id !== taskId),
      });
    }
    if (prevWaiting) {
      queryClient.setQueryData(waitingQueryKey, prevWaiting.filter((t) => t.id !== taskId));
    }

    return () => {
      queryClient.setQueryData(queryKeys.todos, prevActive);
      queryClient.setQueryData(queryKeys.dailyFocus, prevFocus);
      queryClient.setQueryData(waitingQueryKey, prevWaiting);
    };
  }, [queryClient]);

  /** タスクを待ちリストに移動 */
  const optimisticMoveToWaiting = useCallback((taskId: string) => {
    const prevActive = queryClient.getQueryData<Todo[]>(queryKeys.todos);
    const prevFocus = queryClient.getQueryData<DailyFocusQueryData>(queryKeys.dailyFocus);
    const prevWaiting = queryClient.getQueryData<Todo[]>(waitingQueryKey);

    const movedTask = prevActive?.find((t) => t.id === taskId)
      || prevFocus?.todos.find((t) => t.id === taskId);

    if (prevActive) {
      queryClient.setQueryData(queryKeys.todos, prevActive.filter((t) => t.id !== taskId));
    }
    if (prevFocus) {
      queryClient.setQueryData(queryKeys.dailyFocus, {
        ...prevFocus,
        todos: prevFocus.todos.filter((t) => t.id !== taskId),
      });
    }
    if (movedTask && prevWaiting) {
      queryClient.setQueryData(waitingQueryKey, [...prevWaiting, { ...movedTask, status: 'waiting' as const }]);
    }

    return () => {
      queryClient.setQueryData(queryKeys.todos, prevActive);
      queryClient.setQueryData(queryKeys.dailyFocus, prevFocus);
      queryClient.setQueryData(waitingQueryKey, prevWaiting);
    };
  }, [queryClient]);

  /** 待ちタスクをアクティブに戻す */
  const optimisticMoveToActive = useCallback((taskId: string) => {
    const prevActive = queryClient.getQueryData<Todo[]>(queryKeys.todos);
    const prevWaiting = queryClient.getQueryData<Todo[]>(waitingQueryKey);

    const movedTask = prevWaiting?.find((t) => t.id === taskId);

    if (prevWaiting) {
      queryClient.setQueryData(waitingQueryKey, prevWaiting.filter((t) => t.id !== taskId));
    }
    if (movedTask && prevActive) {
      queryClient.setQueryData(queryKeys.todos, [...prevActive, { ...movedTask, status: 'active' as const }]);
    }

    return () => {
      queryClient.setQueryData(queryKeys.todos, prevActive);
      queryClient.setQueryData(waitingQueryKey, prevWaiting);
    };
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読（user_idでフィルタ）
  useMainPageRealtime(fetchData, user?.id);
  // C1修正: raw_memos変更時はmemoのみinvalidate（invalidate.all()だとloading変化→保存ループの原因）
  const handleMemoRealtimeUpdate = useCallback(() => {
    invalidate.memo();
  }, [invalidate]);
  useMemoPageRealtime(handleMemoRealtimeUpdate, user?.id);

  // メモ保存（デバウンス）- 初回ロード時は保存しない
  const [memoInitialized, setMemoInitialized] = useState(false);
  const debouncedUnsortedText = useDebounce(unsortedText, MEMO_SAVE_DEBOUNCE_MS);
  // C1修正: 同一内容の再PUTを抑止するref
  const lastSavedContentRef = useRef<string | null>(null);

  useEffect(() => {
    if (memoData?.content !== undefined && !memoInitialized) {
      setMemoInitialized(true);
      // 初期値をrefに記録（初回の不要な保存を防ぐ）
      lastSavedContentRef.current = memoData.content;
    }
  }, [memoData?.content, memoInitialized]);

  useEffect(() => {
    // C1修正: loading依存を排除（Realtime invalidate→loading変化→再保存ループを断ち切る）
    if (!memoInitialized) return;
    // 同一内容の再PUTを抑止
    if (lastSavedContentRef.current === debouncedUnsortedText) return;
    lastSavedContentRef.current = debouncedUnsortedText;

    const saveMemo = async () => {
      await syncedFetch("/api/v2/memo", {
        method: "PUT",
        body: JSON.stringify({ content: debouncedUnsortedText }),
      });
    };

    saveMemo();
  }, [debouncedUnsortedText, memoInitialized]);

  // メモ変更時に即座にlocalStorageを更新（画面間同期用）
  // NOTE: queryClient.setQueryData は useSyncExternalStore 経由で同期再レンダリングを起こし
  //       Maximum update depth exceeded の原因となるため使用しない。画面間同期はlocalStorageで行う。
  useEffect(() => {
    if (!memoInitialized) return;
    localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
      content: unsortedText,
      timestamp: Date.now(),
    }));
  }, [unsortedText, memoInitialized]);

  const handleFocusClick = (task: Task) => {
    setFocusTask(task);
    setIsFocusModeOpen(true);
    focusCtx.openFocus(task);
  };

  const handleCloseFocusMode = () => {
    setIsFocusModeOpen(false);
    setFocusTask(null);
    focusCtx.closeFocus();
  };

  const handleCompleteTask = async (taskId: string) => {
    const rollback = optimisticRemoveTask(taskId);
    const result = await syncedFetch(`/api/v2/todos/${taskId}/complete`, {
      method: "POST",
    });

    if (result.queued) {
      showToast("タスクを完了しました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("タスクを完了しました", "success");
      invalidate.allTasks();
    } else {
      rollback();
      showToast("完了に失敗しました", "warning");
    }
  };

  // 集中モード: 忘れる（アーカイブ）
  const handleForgetTask = async (taskId: string) => {
    const rollback = optimisticRemoveTask(taskId);
    const result = await syncedFetch(`/api/v2/todos/${taskId}`, {
      method: "DELETE",
    });

    if (result.queued) {
      showToast("忘れました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("忘れました", "success");
      invalidate.allTasks();
    } else {
      rollback();
      showToast("削除に失敗しました", "warning");
    }
  };

  const handleWaitingTask = async (taskId: string, elapsedSeconds?: number) => {
    const rollback = optimisticMoveToWaiting(taskId);
    const result = await syncedFetch(`/api/v2/todos/${taskId}/waiting`, {
      method: "POST",
      ...(elapsedSeconds != null && elapsedSeconds > 0 && {
        body: JSON.stringify({ elapsed_seconds: elapsedSeconds }),
      }),
    });

    if (result.queued) {
      showToast("タスクを待ちに設定しました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("タスクを待ちに設定しました", "success");
      invalidate.dailyFocus();
      invalidate.waitingTasks();
    } else {
      rollback();
      showToast("待ち設定に失敗しました", "warning");
    }
  };

  // 待ち中タスクをアクティブに戻す
  const handleReleaseWaiting = async (taskId: string) => {
    const rollback = optimisticMoveToActive(taskId);
    const result = await syncedFetch(`/api/v2/todos/${taskId}/activate`, {
      method: "POST",
    });

    if (result.queued) {
      showToast("タスクをアクティブに戻しました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("タスクをアクティブに戻しました", "success");
      invalidate.dailyFocus();
      invalidate.waitingTasks();
    } else {
      rollback();
      showToast("アクティブ復帰に失敗しました", "warning");
    }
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

  // やること詳細モーダルを開く
  const handleOpenTaskDetail = (task: Task) => {
    setSelectedTaskForDetail(task);
    setEditingTaskTitle(task.title);
    setEditingTaskDueDate(task.due_date || "");
    setEditingTaskNextStep(task.next_step || "");
    setEditingTaskEstimate(task.estimate_min != null ? String(task.estimate_min) : "");
    setEditingTaskProjectTagId(task.project_tag_id || null);
  };

  // やること詳細モーダルを閉じる
  const handleCloseTaskDetail = () => {
    setSelectedTaskForDetail(null);
    setEditingTaskTitle("");
    setEditingTaskDueDate("");
    setEditingTaskNextStep("");
    setEditingTaskEstimate("");
    setEditingTaskProjectTagId(null);
    setSwipeStartX(null);
    setSwipeCurrentX(null);
  };

  // やることを更新（デバウンス）
  const debouncedEditingTaskTitle = useDebounce(editingTaskTitle, TASK_EDIT_DEBOUNCE_MS);
  const debouncedEditingTaskNextStep = useDebounce(editingTaskNextStep, TASK_EDIT_DEBOUNCE_MS);
  const debouncedEditingTaskDueDate = useDebounce(editingTaskDueDate, TASK_EDIT_DEBOUNCE_MS);
  const debouncedEditingTaskEstimate = useDebounce(editingTaskEstimate, TASK_EDIT_DEBOUNCE_MS);
  const taskDetailInitRef = useRef(false);

  useEffect(() => {
    if (!selectedTaskForDetail) {
      taskDetailInitRef.current = false;
      return;
    }

    // モーダル開直後の初回発火をスキップ（デバウンス値がまだ古い）
    if (!taskDetailInitRef.current) {
      taskDetailInitRef.current = true;
      return;
    }

    const estimateNum = debouncedEditingTaskEstimate ? Number(debouncedEditingTaskEstimate) : null;
    const updateTask = async () => {
      await syncedFetch(`/api/v2/todos/${selectedTaskForDetail.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: debouncedEditingTaskTitle,
          next_step: debouncedEditingTaskNextStep || null,
          due_date: debouncedEditingTaskDueDate || null,
          estimate_min: estimateNum !== null && !isNaN(estimateNum) ? estimateNum : null,
          project_tag_id: editingTaskProjectTagId,
        }),
      });
    };

    updateTask();
  }, [debouncedEditingTaskTitle, debouncedEditingTaskNextStep, debouncedEditingTaskDueDate, debouncedEditingTaskEstimate, editingTaskProjectTagId, selectedTaskForDetail]);

  // やることを完了（詳細モーダルから）
  const handleCompleteTaskFromDetail = async () => {
    if (!selectedTaskForDetail) return;
    const rollback = optimisticRemoveTask(selectedTaskForDetail.id);
    const result = await syncedFetch(`/api/v2/todos/${selectedTaskForDetail.id}/complete`, {
      method: "POST",
    });
    if (result.queued) {
      showToast("完了しました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("完了しました", "success");
      invalidate.allTasks();
    } else {
      rollback();
      showToast("完了に失敗しました", "warning");
    }
    handleCloseTaskDetail();
  };

  // やることを削除（詳細モーダルから）
  const handleDeleteTaskFromDetail = async () => {
    if (!selectedTaskForDetail) return;
    const rollback = optimisticRemoveTask(selectedTaskForDetail.id);
    const result = await syncedFetch(`/api/v2/todos/${selectedTaskForDetail.id}`, {
      method: "DELETE",
    });
    if (result.queued) {
      showToast("忘れました（同期待ち）", "success");
    } else if (result.ok) {
      showToast("忘れました", "success");
      invalidate.allTasks();
    } else {
      rollback();
      showToast("削除に失敗しました", "warning");
    }
    handleCloseTaskDetail();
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

  // T12-05: 可変表示（配列件数だけカード描画、空カードなし）
  // active なTodoのみフィルタし、priority_score 降順でソート
  const todoIds = dailyFocus?.todo_ids || [];
  const focusSlotsUnfiltered: Task[] = todoIds
    .map((id: string) => focusTodos.find((t) => t.id === id && t.status === 'active'))
    .filter((t): t is Task => t !== null && t !== undefined)
    .sort((a, b) => {
      const scoreDiff = (b.priority_score ?? 0) - (a.priority_score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      const updatedDiff = new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      if (updatedDiff !== 0) return updatedDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  // 案件タグ選択時は「全active」からタグ別Top3を再計算
  const activeTodosSorted = useMemo(() => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return (todosData || [])
      .filter((todo) =>
        todo.status === 'active'
        && (!!todo.last_action_at ? new Date(todo.last_action_at) >= sevenDaysAgo : true)
      )
      .map(todoToTask)
      .sort((a, b) => {
        const scoreDiff = (b.priority_score ?? 0) - (a.priority_score ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const updatedDiff = new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        if (updatedDiff !== 0) return updatedDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [todosData]);

  // 選択されたタグで表示リストを決定
  const focusSlots = useMemo(() => {
    // All表示はdaily_focus_v2を優先しつつ、不足時はactive全体から補完して常に最大3件を表示
    if (!selectedTagId) {
      if (focusSlotsUnfiltered.length >= 3) {
        return focusSlotsUnfiltered.slice(0, 3);
      }

      const focusIds = new Set(focusSlotsUnfiltered.map((task) => task.id));
      const supplements = activeTodosSorted.filter((task) => !focusIds.has(task.id));
      return [...focusSlotsUnfiltered, ...supplements].slice(0, 3);
    }

    return activeTodosSorted.filter((task) => {
      const taskTagId = task?.project_tag_id;
      if (selectedTagId === 'untagged') {
        return !taskTagId;
      }
      return taskTagId === selectedTagId;
    }).slice(0, 3);
  }, [focusSlotsUnfiltered, selectedTagId, activeTodosSorted]);

  // 有効なスロット数をカウント（フィルタリング後）
  const activeFocusCount = focusSlots.length;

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

  // 背景色（案件コンテキスト連動）
  const bgColor = getProjectBgColor(selectedTagId, projectTags);

  return (
    <div
      className="flex flex-col h-[calc(100vh-56px)] overflow-y-auto transition-colors duration-300"
      style={bgColor ? { backgroundColor: bgColor } : undefined}
    >
      <AILoadingOverlay visible={isReproposing} message="3つだけを再選定しています..." />
      {/* ===== 3つだけ専用画面 ===== */}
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
          isOpen={isFocusModeOpen && !focusCtx.isMinimized}
          onClose={handleCloseFocusMode}
          onComplete={handleCompleteTask}
          onForget={handleForgetTask}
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
        editingEstimate={editingTaskEstimate}
        editingProjectTagId={editingTaskProjectTagId}
        onTitleChange={setEditingTaskTitle}
        onDueDateChange={setEditingTaskDueDate}
        onNextStepChange={setEditingTaskNextStep}
        onEstimateChange={setEditingTaskEstimate}
        onProjectTagChange={setEditingTaskProjectTagId}
        onClose={handleCloseTaskDetail}
        onComplete={handleCompleteTaskFromDetail}
        onDelete={handleDeleteTaskFromDetail}
        onFocus={handleFocusClick}
        projectTags={projectTags}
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

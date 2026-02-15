/**
 * useTaskDetailModal - タスク詳細モーダルの状態管理フック
 * Phase 35: app/page.tsx から分離
 */

import { useState, useCallback, useEffect } from "react";

interface Task {
  id: string;
  title: string;
  due_type: string;
  next_step: string | null;
  estimate_min?: number | null;
  status: string;
}

interface UseTaskDetailModalProps {
  /** タスク更新時のコールバック */
  onUpdate?: (taskId: string, data: { title: string; next_step: string | null }) => Promise<void>;
  /** タスク完了時のコールバック */
  onComplete?: (taskId: string) => Promise<void>;
  /** タスク削除時のコールバック */
  onDelete?: (taskId: string) => Promise<void>;
  /** 更新のデバウンス間隔（ミリ秒） */
  debounceMs?: number;
}

interface UseTaskDetailModalReturn {
  /** 選択中のタスク */
  selectedTask: Task | null;
  /** モーダルが開いているかどうか */
  isOpen: boolean;
  /** 編集中のタイトル */
  editingTitle: string;
  /** 編集中の期限日 */
  editingDueDate: string;
  /** 編集中の次の一手 */
  editingNextStep: string;
  /** モーダルを開く */
  openModal: (task: Task) => void;
  /** モーダルを閉じる */
  closeModal: () => void;
  /** タイトルを更新 */
  setEditingTitle: (value: string) => void;
  /** 期限日を更新 */
  setEditingDueDate: (value: string) => void;
  /** 次の一手を更新 */
  setEditingNextStep: (value: string) => void;
  /** タスクを完了 */
  completeTask: () => Promise<void>;
  /** タスクを削除 */
  deleteTask: () => Promise<void>;
  /** スワイプ操作 */
  swipe: {
    startX: number | null;
    currentX: number | null;
    offset: number;
    handleTouchStart: (e: React.TouchEvent) => void;
    handleTouchMove: (e: React.TouchEvent) => void;
    handleTouchEnd: () => void;
  };
}

export function useTaskDetailModal({
  onUpdate,
  onComplete,
  onDelete,
  debounceMs = 500,
}: UseTaskDetailModalProps = {}): UseTaskDetailModalReturn {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingDueDate, setEditingDueDate] = useState("");
  const [editingNextStep, setEditingNextStep] = useState("");

  // スワイプ状態
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [swipeCurrentX, setSwipeCurrentX] = useState<number | null>(null);

  const isOpen = selectedTask !== null;

  // モーダルを開く
  const openModal = useCallback((task: Task) => {
    setSelectedTask(task);
    setEditingTitle(task.title);
    setEditingNextStep(task.next_step || "");

    // due_typeからdue_dateを推測
    const today = new Date();
    if (task.due_type === "today") {
      setEditingDueDate(today.toISOString().split("T")[0]);
    } else if (task.due_type === "tomorrow") {
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      setEditingDueDate(tomorrow.toISOString().split("T")[0]);
    } else {
      setEditingDueDate("");
    }
  }, []);

  // モーダルを閉じる
  const closeModal = useCallback(() => {
    setSelectedTask(null);
    setEditingTitle("");
    setEditingDueDate("");
    setEditingNextStep("");
    setSwipeStartX(null);
    setSwipeCurrentX(null);
  }, []);

  // デバウンス更新
  useEffect(() => {
    if (!selectedTask || !onUpdate) return;

    const timer = setTimeout(async () => {
      try {
        await onUpdate(selectedTask.id, {
          title: editingTitle,
          next_step: editingNextStep || null,
        });
      } catch (error) {
        console.error("Failed to update task:", error);
      }
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [editingTitle, editingNextStep, selectedTask, onUpdate, debounceMs]);

  // タスクを完了
  const completeTask = useCallback(async () => {
    if (!selectedTask || !onComplete) return;
    await onComplete(selectedTask.id);
    closeModal();
  }, [selectedTask, onComplete, closeModal]);

  // タスクを削除
  const deleteTask = useCallback(async () => {
    if (!selectedTask || !onDelete) return;
    await onDelete(selectedTask.id);
    closeModal();
  }, [selectedTask, onDelete, closeModal]);

  // スワイプハンドラ
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    setSwipeStartX(e.touches[0].clientX);
    setSwipeCurrentX(e.touches[0].clientX);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (swipeStartX === null) return;
    setSwipeCurrentX(e.touches[0].clientX);
  }, [swipeStartX]);

  const handleTouchEnd = useCallback(() => {
    if (swipeStartX === null || swipeCurrentX === null) return;

    const diff = swipeCurrentX - swipeStartX;
    const threshold = 100;

    if (diff > threshold) {
      // 右スワイプ → 完了
      completeTask();
    } else if (diff < -threshold) {
      // 左スワイプ → 削除
      deleteTask();
    }

    setSwipeStartX(null);
    setSwipeCurrentX(null);
  }, [swipeStartX, swipeCurrentX, completeTask, deleteTask]);

  const getSwipeOffset = () => {
    if (swipeStartX === null || swipeCurrentX === null) return 0;
    return swipeCurrentX - swipeStartX;
  };

  return {
    selectedTask,
    isOpen,
    editingTitle,
    editingDueDate,
    editingNextStep,
    openModal,
    closeModal,
    setEditingTitle,
    setEditingDueDate,
    setEditingNextStep,
    completeTask,
    deleteTask,
    swipe: {
      startX: swipeStartX,
      currentX: swipeCurrentX,
      offset: getSwipeOffset(),
      handleTouchStart,
      handleTouchMove,
      handleTouchEnd,
    },
  };
}

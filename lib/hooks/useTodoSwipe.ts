/**
 * useTodoSwipe - やることリストのスワイプ操作を管理するフック
 * Phase 35: app/page.tsx から分離
 */

import { useState, useCallback } from "react";

interface UseTodoSwipeProps {
  /** 右スワイプ（完了）時のコールバック */
  onSwipeRight: (todoId: string) => Promise<void>;
  /** 左スワイプ（削除）時のコールバック */
  onSwipeLeft: (todoId: string) => Promise<void>;
  /** スワイプ判定の閾値（px） */
  threshold?: number;
}

interface UseTodoSwipeReturn {
  /** 現在スワイプ中のTodo ID */
  swipingTodoId: string | null;
  /** 現在のスワイプ移動距離 */
  swipeOffset: number;
  /** スワイプ開始ハンドラ */
  handleSwipeStart: (todoId: string, clientX: number) => void;
  /** スワイプ移動ハンドラ */
  handleSwipeMove: (clientX: number) => void;
  /** スワイプ終了ハンドラ */
  handleSwipeEnd: () => Promise<void>;
  /** スワイプ状態をリセット */
  resetSwipe: () => void;
  /** 指定したTodoがスワイプ中かどうか */
  isSwipingTodo: (todoId: string) => boolean;
  /** スワイプ方向（right/left/none） */
  swipeDirection: "right" | "left" | "none";
}

export function useTodoSwipe({
  onSwipeRight,
  onSwipeLeft,
  threshold = 100,
}: UseTodoSwipeProps): UseTodoSwipeReturn {
  const [swipingTodoId, setSwipingTodoId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);

  const handleSwipeStart = useCallback((todoId: string, clientX: number) => {
    setSwipingTodoId(todoId);
    setSwipeOffset(0);
    setSwipeStartX(clientX);
  }, []);

  const handleSwipeMove = useCallback(
    (clientX: number) => {
      if (swipeStartX === null || !swipingTodoId) return;
      const diff = clientX - swipeStartX;
      setSwipeOffset(diff);
    },
    [swipeStartX, swipingTodoId]
  );

  const resetSwipe = useCallback(() => {
    setSwipingTodoId(null);
    setSwipeOffset(0);
    setSwipeStartX(null);
  }, []);

  const handleSwipeEnd = useCallback(async () => {
    if (!swipingTodoId) return;

    const todoId = swipingTodoId;

    if (swipeOffset > threshold) {
      // 右スワイプ → 完了
      await onSwipeRight(todoId);
    } else if (swipeOffset < -threshold) {
      // 左スワイプ → 削除
      await onSwipeLeft(todoId);
    }

    // 状態リセット
    resetSwipe();
  }, [swipingTodoId, swipeOffset, threshold, onSwipeRight, onSwipeLeft, resetSwipe]);

  const isSwipingTodo = useCallback(
    (todoId: string) => swipingTodoId === todoId,
    [swipingTodoId]
  );

  const swipeDirection: "right" | "left" | "none" =
    swipeOffset > threshold
      ? "right"
      : swipeOffset < -threshold
        ? "left"
        : "none";

  return {
    swipingTodoId,
    swipeOffset,
    handleSwipeStart,
    handleSwipeMove,
    handleSwipeEnd,
    resetSwipe,
    isSwipingTodo,
    swipeDirection,
  };
}

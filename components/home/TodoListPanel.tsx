/**
 * TodoListPanel - やることリスト表示パネル
 * Phase 35: app/page.tsx から分離
 * Phase 3.8: スワイプ性能最適化 - ref直接DOM操作でReact再レンダリング排除
 */

"use client";

import { useRef, useCallback } from "react";
import { computeDueType, getDueLabel } from "@/lib/utils/due-date";

export interface TodoItem {
  id: string;
  title: string;
  next_step?: string | null;
  due_date?: string | null;
  created_at: string;
}

interface TodoListPanelProps {
  /** やることリスト */
  todos: TodoItem[];
  /** Todoクリックハンドラ */
  onTodoClick: (todo: TodoItem) => void;
  /** 完了ハンドラ（右スワイプ） */
  onComplete: (todoId: string) => Promise<void>;
  /** 忘れるハンドラ（左スワイプ） */
  onDelete: (todoId: string) => Promise<void>;
  /** 放置中のやること件数（空表示時の案内用） */
  staleTodoCount?: number;
}

const SWIPE_THRESHOLD = 100;
const HINT_THRESHOLD = 50;


/**
 * 期限タイプからCSSクラスを取得
 */
function getDueClass(dueType: string): string {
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

export function TodoListPanel({
  todos,
  onTodoClick,
  onComplete,
  onDelete,
  staleTodoCount,
}: TodoListPanelProps) {
  // スワイプ状態をrefで管理（再レンダリングなし）
  const swipeState = useRef<{ todoId: string | null; startX: number; offset: number }>({
    todoId: null, startX: 0, offset: 0,
  });
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const completeHintRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const deleteHintRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const handleTouchStart = useCallback((todoId: string, clientX: number) => {
    swipeState.current = { todoId, startX: clientX, offset: 0 };
  }, []);

  const handleTouchMove = useCallback((clientX: number) => {
    const state = swipeState.current;
    if (!state.todoId) return;

    const diff = clientX - state.startX;
    state.offset = diff;

    // 直接DOM操作（React再レンダリングなし）
    const card = cardRefs.current.get(state.todoId);
    if (card) {
      card.style.transform = `translateX(${diff}px)`;
      card.style.transition = "none";
    }

    // ヒント表示もDOM直接操作
    const completeHint = completeHintRefs.current.get(state.todoId);
    if (completeHint) {
      completeHint.style.opacity = diff > HINT_THRESHOLD ? "1" : "0";
    }
    const deleteHint = deleteHintRefs.current.get(state.todoId);
    if (deleteHint) {
      deleteHint.style.opacity = diff < -HINT_THRESHOLD ? "1" : "0";
    }
  }, []);

  const resetCardPosition = useCallback((todoId: string) => {
    const card = cardRefs.current.get(todoId);
    if (card) {
      card.style.transition = "transform 0.3s ease-out";
      card.style.transform = "translateX(0)";
    }
    const completeHint = completeHintRefs.current.get(todoId);
    if (completeHint) completeHint.style.opacity = "0";
    const deleteHint = deleteHintRefs.current.get(todoId);
    if (deleteHint) deleteHint.style.opacity = "0";
  }, []);

  const handleTouchEnd = useCallback(async () => {
    const state = swipeState.current;
    if (!state.todoId) return;

    const { todoId, offset } = state;
    swipeState.current = { todoId: null, startX: 0, offset: 0 };

    if (offset > SWIPE_THRESHOLD) {
      // 右スワイプ → 完了（Optimistic UIでDOMが消えるのでリセット不要）
      await onComplete(todoId);
    } else if (offset < -SWIPE_THRESHOLD) {
      // 左スワイプ → 忘れる
      await onDelete(todoId);
    } else {
      // 閾値未満 → 元に戻す
      resetCardPosition(todoId);
    }
  }, [onComplete, onDelete, resetCardPosition]);

  if (todos.length === 0) {
    return (
      <div className="h-full overflow-auto space-y-2">
        <div className="flex flex-col items-center justify-center h-full gap-2">
          <p className="text-text-secondary">やることがありません</p>
          {staleTodoCount != null && staleTodoCount > 0 && (
            <p className="text-sm text-text-secondary">
              放置中のやることが{staleTodoCount}件あります。
              <a href="/memo" className="text-terracotta hover:underline ml-1">
                雑メモ画面で確認
              </a>
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto space-y-2">
      {todos.map((todo) => {
        const dueType = computeDueType(todo.due_date);

        return (
          <div
            key={todo.id}
            className="relative overflow-hidden rounded-lg"
          >
            {/* スワイプ背景（完了: 右スワイプ） */}
            <div
              ref={(el) => {
                if (el) completeHintRefs.current.set(todo.id, el);
                else completeHintRefs.current.delete(todo.id);
              }}
              className="absolute inset-0 flex items-center justify-start pl-4 bg-green-500"
              style={{ opacity: 0, transition: "opacity 0.15s" }}
            >
              <span className="text-white font-medium">完了</span>
            </div>
            {/* スワイプ背景（忘れる: 左スワイプ） */}
            <div
              ref={(el) => {
                if (el) deleteHintRefs.current.set(todo.id, el);
                else deleteHintRefs.current.delete(todo.id);
              }}
              className="absolute inset-0 flex items-center justify-end pr-4 bg-red-500"
              style={{ opacity: 0, transition: "opacity 0.15s" }}
            >
              <span className="text-white font-medium">忘れる</span>
            </div>
            {/* カード本体 */}
            <div
              ref={(el) => {
                if (el) cardRefs.current.set(todo.id, el);
                else cardRefs.current.delete(todo.id);
              }}
              className="card p-4 cursor-pointer hover:bg-gray-50 relative bg-white"
              onClick={() => onTodoClick(todo)}
              onTouchStart={(e) => handleTouchStart(todo.id, e.touches[0].clientX)}
              onTouchMove={(e) => handleTouchMove(e.touches[0].clientX)}
              onTouchEnd={handleTouchEnd}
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
                <span className={`text-xs px-2 py-0.5 rounded ${getDueClass(dueType)}`}>
                  {getDueLabel(dueType)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

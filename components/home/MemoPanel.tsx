/**
 * MemoPanel - 雑メモエリア（PC版左側パネル）
 * FB-009: プレビュー廃止、候補がある場合は直接仕分けUIを表示
 */

import { AIButton } from "@/components/ui/AIButton";
import { MemoSortingUI, SortingCandidate } from "@/components/home/MemoSortingUI";
import { TodoListPanel, TodoItem } from "@/components/home/TodoListPanel";

interface MemoPanelProps {
  /** 現在のタブ */
  memoTab: "unsorted" | "todo";
  /** タブ変更ハンドラ */
  onMemoTabChange: (tab: "unsorted" | "todo") => void;
  /** 未整理テキスト */
  unsortedText: string;
  /** 未整理テキスト変更ハンドラ */
  onUnsortedTextChange: (text: string) => void;
  /** やることリスト */
  todos: TodoItem[];
  /** 整理中フラグ */
  isSorting: boolean;
  /** 整理完了フラグ */
  sortDone: boolean;
  /** AIで整理ハンドラ */
  onMemoSort: () => void;
  /** 整理候補リスト */
  candidates: SortingCandidate[];
  /** 処理中の候補ID */
  processingCandidateId: string | null;
  /** 候補適用ハンドラ */
  onApplyCandidate: (candidate: SortingCandidate, action: "task" | "note") => void;
  /** 候補スキップハンドラ */
  onSkipCandidate: (candidate: SortingCandidate) => void;
  /** 候補忘れるハンドラ */
  onForgetCandidate?: (candidate: SortingCandidate) => void;
  /** Todoクリックハンドラ */
  onTodoClick: (todo: TodoItem) => void;
  /** Todo完了ハンドラ（右スワイプ） */
  onCompleteTodo: (todoId: string) => Promise<void>;
  /** Todo忘れるハンドラ（左スワイプ） */
  onDeleteTodo: (todoId: string) => Promise<void>;
  /** 放置中のやること件数（空表示時の案内用） */
  staleTodoCount?: number;
}

export function MemoPanel({
  memoTab,
  onMemoTabChange,
  unsortedText,
  onUnsortedTextChange,
  todos,
  isSorting,
  sortDone,
  onMemoSort,
  candidates,
  processingCandidateId,
  onApplyCandidate,
  onSkipCandidate,
  onForgetCandidate,
  onTodoClick,
  onCompleteTodo,
  onDeleteTodo,
  staleTodoCount,
}: MemoPanelProps) {
  const hasCandidates = candidates.length > 0;

  return (
    <div className="flex flex-col px-4 pt-4">
      {/* 雑メモヘッダー */}
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-text-primary mb-2">雑メモ</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onMemoTabChange("unsorted")}
            className={`chip ${memoTab === "unsorted" ? "chip-active" : "chip-default"}`}
          >
            未整理
            {unsortedText.trim() && (
              <span className="ml-1 text-xs opacity-70">
                ({unsortedText.trim().split("\n").filter(line => line.trim()).length})
              </span>
            )}
            {hasCandidates && (
              <span className="ml-1 text-xs bg-terracotta text-white px-1.5 py-0.5 rounded-full">
                {candidates.length}
              </span>
            )}
          </button>
          <button
            onClick={() => onMemoTabChange("todo")}
            className={`chip ${memoTab === "todo" ? "chip-active" : "chip-default"}`}
          >
            やること
            {todos.length > 0 && (
              <span className="ml-1 text-xs opacity-70">
                ({todos.length})
              </span>
            )}
          </button>
          {memoTab === "unsorted" && !hasCandidates && (
            <AIButton
              onClick={onMemoSort}
              disabled={isSorting || sortDone || !unsortedText.trim()}
              size="sm"
            >
              {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理"}
            </AIButton>
          )}
        </div>
      </div>

      {/* コンテンツエリア */}
      <div className="overflow-hidden flex flex-col">
        {memoTab === "unsorted" ? (
          hasCandidates ? (
            /* 仕分けモード: 候補がある場合はインライン表示 */
            <MemoSortingUI
              candidates={candidates}
              processingCandidateId={processingCandidateId}
              onApply={onApplyCandidate}
              onSkip={onSkipCandidate}
              onForget={onForgetCandidate}
            />
          ) : (
            /* 通常モード: テキストエリア（高さ固定で他セクションも見える） */
            <div>
              <textarea
                value={unsortedText}
                onChange={(e) => onUnsortedTextChange(e.target.value)}
                placeholder="思いついたことを書き留めましょう..."
                className="w-full h-[160px] resize-none p-3 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none text-base"
              />
            </div>
          )
        ) : (
          /* やることリスト */
          <div className="max-h-[200px] overflow-auto">
            <TodoListPanel
              todos={todos}
              onTodoClick={onTodoClick}
              onComplete={onCompleteTodo}
              onDelete={onDeleteTodo}
              staleTodoCount={staleTodoCount}
            />
          </div>
        )}
      </div>
    </div>
  );
}

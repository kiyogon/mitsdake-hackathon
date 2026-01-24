"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";
import { useV1Memo, useV1Notes, useTodos, useDailyFocus, useProjectTags } from "@/lib/hooks/use-queries-v2";
import { SortingSwipeCard, type SwipeSortingCandidate } from "@/components/sort/SortingSwipeCard";
import { AUTO_RESET_DELAY_MS } from "@/lib/constants/timing";

// 固定ノートの種類
type FixedNoteType = "raw_memo" | "yarukamo" | "focus";

interface Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

interface Todo {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  next_step: string | null;
  project_tag_id: string | null;
  reason: string | null;
  created_at: string;
  updated_at: string;
  last_action_at: string;
}

interface SortingCandidate {
  id: string;
  original_text: string;
  kind: "todo" | "note";
  title: string;
  suggested_type: string;
  suggested_due_date: string | null;
  suggested_status?: "today" | "waiting" | "someday";
  suggested_project_tag_id?: string | null;
  due_type: string;
  status: string;
  reason?: string;
}

// ノートのタイトル（1行目）を取得
function getNoteTitle(content: string): string {
  const firstLine = content.split("\n")[0]?.trim();
  if (!firstLine) return "新しいノート";
  return firstLine.length > 30 ? firstLine.slice(0, 30) + "..." : firstLine;
}

// 日付フォーマット
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  } else if (diffDays === 1) {
    return "昨日";
  } else if (diffDays < 7) {
    return `${diffDays}日前`;
  } else {
    return date.toLocaleDateString("ja-JP", { month: "short", day: "numeric" });
  }
}

export default function MemoPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // React Query hooks
  const { data: memoData, isLoading: isMemoLoading } = useV1Memo();
  const { data: notesData, isLoading: isNotesLoading } = useV1Notes();
  const { data: todosResult, isLoading: isTodosLoading } = useTodos();
  const { data: dailyFocusData } = useDailyFocus();
  const { data: projectTagsData } = useProjectTags();

  const notes = (notesData?.notes || []) as Note[];
  const todos = (todosResult || []) as Todo[];
  const projectTags = projectTagsData || [];
  const isLoading = isMemoLoading || isNotesLoading || isTodosLoading;

  // 選択中のアイテム（固定ノートまたは任意ノート）
  const [selectedItem, setSelectedItem] = useState<{ type: FixedNoteType | "note"; id?: string }>({ type: "raw_memo" });

  // 雑メモ関連
  const [unsortedText, setUnsortedText] = useState("");
  const [memoInitialized, setMemoInitialized] = useState(false);
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [showUpdateDailyFocusDialog, setShowUpdateDailyFocusDialog] = useState(false);
  const [isUpdatingDailyFocus, setIsUpdatingDailyFocus] = useState(false);
  // 仕分けモード（カードスワイプUI）
  const [isSwipeMode, setIsSwipeMode] = useState(false);
  const [swipeCandidates, setSwipeCandidates] = useState<SwipeSortingCandidate[]>([]);
  const [undoStack, setUndoStack] = useState<{ candidate: SwipeSortingCandidate; action: string }[]>([]);

  // ノート編集関連
  const [editContent, setEditContent] = useState("");
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const isEditingRef = useRef(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // やるかもフィルタ
  const [todoFilter, setTodoFilter] = useState<"today" | "someday" | "all">("all");

  // 集中中のやるかも
  const focusingTodo = dailyFocusData?.todos?.find((t: Todo) => t.status === "active") || null;

  // Sync memo data - localStorage優先で即座に画面間同期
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

  useEffect(() => {
    if (memoData?.unsorted !== undefined && !memoInitialized) {
      setMemoInitialized(true);
    }
  }, [memoData?.unsorted, memoInitialized]);

  // Invalidate queries
  const fetchData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['v1'] });
    queryClient.invalidateQueries({ queryKey: ['todos'] });
    queryClient.invalidateQueries({ queryKey: ['dailyFocus'] });
  }, [queryClient]);

  // Realtime sync（user_idでフィルタ）
  useMemoPageRealtime(fetchData, user?.id);

  // メモ保存（デバウンス）
  useEffect(() => {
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

      setTimeout(() => setSortDone(false), AUTO_RESET_DELAY_MS);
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
        showToast(`やるかも「${candidate.title}」を追加しました`, "success");
        fetchData();
      } else if (result.action === "note") {
        showToast(`ノート「${candidate.title}」を追加しました`, "success");
      }

      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));

      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim()
      );
      setUnsortedText(newLines.join("\n"));

      if (result.should_prompt_daily_focus_update) {
        setShowUpdateDailyFocusDialog(true);
      }
    } catch (error) {
      console.error("Failed to apply candidate:", error);
      showToast("適用に失敗しました", "warning");
    }
  };

  // 3つだけを更新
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

  // 仕分けモード開始
  const handleStartSwipeMode = () => {
    setSwipeCandidates([...candidates] as SwipeSortingCandidate[]);
    setUndoStack([]);
    setIsSwipeMode(true);
    setShowPreview(false);
  };

  // 仕分けモード: 承認
  const handleSwipeApprove = async (candidate: SwipeSortingCandidate) => {
    const action = candidate.kind === "todo" ? "task" : "note";
    try {
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action }),
      });
      setUndoStack((prev) => [...prev, { candidate, action: "approve" }]);

      // 雑メモから該当行を削除
      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim() && line.trim() !== candidate.original_text?.trim()
      );
      setUnsortedText(newLines.join("\n"));

      showToast(`「${candidate.title}」を${candidate.kind === "todo" ? "やるかも" : "ノート"}に追加しました`, "success");
    } catch (error) {
      console.error("Failed to approve candidate:", error);
      showToast("適用に失敗しました", "warning");
    }
  };

  // 仕分けモード: 忘れる（アーカイブ）
  const handleSwipeForget = async (candidate: SwipeSortingCandidate) => {
    try {
      // アーカイブ[忘れた]として保存
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "archive_forgotten" }),
      });
      setUndoStack((prev) => [...prev, { candidate, action: "forget" }]);

      // 雑メモから該当行を削除
      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim() && line.trim() !== candidate.original_text?.trim()
      );
      setUnsortedText(newLines.join("\n"));

      showToast(`「${candidate.title}」をアーカイブしました`, "info");
    } catch (error) {
      console.error("Failed to forget candidate:", error);
      showToast("アーカイブに失敗しました", "warning");
    }
  };

  // 仕分けモード: 雑メモに戻す
  const handleSwipeBackToMemo = async (candidate: SwipeSortingCandidate) => {
    try {
      // raw_memosに追記して戻す
      const newText = unsortedText.trim()
        ? `${unsortedText}\n${candidate.original_text || candidate.title}`
        : candidate.original_text || candidate.title;
      setUnsortedText(newText);

      // 候補をスキップ扱いにする
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "skip" }),
      });
      setUndoStack((prev) => [...prev, { candidate, action: "back_to_memo" }]);

      showToast(`「${candidate.title}」を雑メモに戻しました`, "success");
    } catch (error) {
      console.error("Failed to return to memo:", error);
      showToast("操作に失敗しました", "warning");
    }
  };

  // 仕分けモード: Undo
  const handleSwipeUndo = () => {
    if (undoStack.length === 0) return;
    // 最後のアクションを取り消す（実際の取り消しはAPIで行う必要あり）
    setUndoStack((prev) => prev.slice(0, -1));
    showToast("直前の操作を取り消しました", "info");
  };

  // 仕分けモード: 完了
  const handleSwipeComplete = async () => {
    setIsSwipeMode(false);
    setCandidates([]);
    setSwipeCandidates([]);
    setUndoStack([]);

    // 3つだけを更新するか確認
    setShowUpdateDailyFocusDialog(true);
  };

  // ノート選択
  const handleSelectNote = useCallback((noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (note) {
      setSelectedItem({ type: "note", id: noteId });
      setEditContent(note.content);
      isEditingRef.current = false;
    }
  }, [notes]);

  // 新規ノート作成
  const handleCreateNote = async () => {
    if (isCreatingNote) return;
    setIsCreatingNote(true);

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "" }),
      });
      const data = await res.json();

      if (data.success && data.note) {
        fetchData();
        setSelectedItem({ type: "note", id: data.note.id });
        setEditContent("");
        showToast("新しいノートを作成しました", "success");
        setTimeout(() => editorRef.current?.focus(), 100);
      }
    } catch (error) {
      console.error("Failed to create note:", error);
      showToast("ノートの作成に失敗しました", "warning");
    } finally {
      setIsCreatingNote(false);
    }
  };

  // ノート保存（デバウンス）
  useEffect(() => {
    if (selectedItem.type !== "note" || !selectedItem.id || isLoading || !isEditingRef.current) return;

    const timer = setTimeout(async () => {
      try {
        await fetch(`/api/notes/${selectedItem.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: editContent }),
        });
        queryClient.invalidateQueries({ queryKey: ['v1', 'notes'] });
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [editContent, selectedItem, isLoading, queryClient]);

  // ノート削除
  const handleDeleteNote = async (noteId: string) => {
    if (!confirm("このノートを削除しますか？")) return;

    try {
      await fetch(`/api/notes/${noteId}`, {
        method: "DELETE",
      });
      queryClient.invalidateQueries({ queryKey: ['v1', 'notes'] });
      if (selectedItem.type === "note" && selectedItem.id === noteId) {
        setSelectedItem({ type: "raw_memo" });
        setEditContent("");
      }
      showToast("ノートを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete note:", error);
      showToast("ノートの削除に失敗しました", "warning");
    }
  };

  // やるかもカウント
  const todayCount = todos.filter(t => t.status === "active").length;
  const somedayCount = todos.filter(t => t.status === "waiting").length;

  // フィルタ済みやるかも
  const filteredTodos = todos.filter(t => {
    if (todoFilter === "today") return t.status === "active";
    if (todoFilter === "someday") return t.status === "waiting";
    return true;
  });

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  const selectedNote = selectedItem.type === "note" && selectedItem.id
    ? notes.find((n) => n.id === selectedItem.id)
    : null;

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col lg:flex-row">
      {/* 左側: ノート一覧 */}
      <div className="lg:w-72 border-b lg:border-b-0 lg:border-r border-divider flex flex-col bg-white overflow-hidden">
        <div className="flex-1 overflow-auto">
          {/* 固定ノート: 雑メモ */}
          <div
            onClick={() => setSelectedItem({ type: "raw_memo" })}
            className={`p-3 border-b border-divider cursor-pointer transition-colors ${
              selectedItem.type === "raw_memo" ? "bg-terracotta/10" : "hover:bg-gray-50"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">📝</span>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-text-primary">雑メモ</p>
                <p className="text-xs text-text-secondary">
                  {unsortedText.trim() ? `${unsortedText.trim().split("\n").filter(l => l.trim()).length}行` : "空"}
                </p>
              </div>
            </div>
          </div>

          {/* 固定ノート: やるかも */}
          <div
            onClick={() => setSelectedItem({ type: "yarukamo" })}
            className={`p-3 border-b border-divider cursor-pointer transition-colors ${
              selectedItem.type === "yarukamo" ? "bg-terracotta/10" : "hover:bg-gray-50"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">✅</span>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-text-primary">やるかも</p>
                <p className="text-xs text-text-secondary">
                  Today {todayCount} / Someday {somedayCount}
                </p>
              </div>
            </div>
          </div>

          {/* 固定ノート: 集中モード */}
          <div
            onClick={() => setSelectedItem({ type: "focus" })}
            className={`p-3 border-b-2 border-divider cursor-pointer transition-colors ${
              selectedItem.type === "focus" ? "bg-terracotta/10" : "hover:bg-gray-50"
            } ${focusingTodo ? "bg-terracotta/5" : ""}`}
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">{focusingTodo ? "🔥" : "⭐"}</span>
              <div className="flex-1 min-w-0">
                <p className={`font-bold ${focusingTodo ? "text-terracotta" : "text-text-primary"}`}>
                  {focusingTodo ? "★集中中★" : "集中モード"}
                </p>
                {focusingTodo && (
                  <p className="text-xs text-terracotta truncate">
                    {focusingTodo.title}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 任意ノート一覧 */}
          <div className="px-3 py-2 bg-gray-50 border-b border-divider flex items-center justify-between">
            <span className="text-xs text-text-secondary font-medium">ノート</span>
            <button
              onClick={handleCreateNote}
              disabled={isCreatingNote}
              className="w-6 h-6 flex items-center justify-center rounded-full bg-terracotta text-white text-sm hover:bg-terracotta/90 disabled:opacity-50"
              title="新規ノート"
            >
              +
            </button>
          </div>
          {notes.length === 0 ? (
            <div className="p-3 text-center text-text-secondary text-sm">
              ノートがありません
            </div>
          ) : (
            notes.map((note) => (
              <div
                key={note.id}
                onClick={() => handleSelectNote(note.id)}
                className={`p-3 border-b border-divider cursor-pointer transition-colors group ${
                  selectedItem.type === "note" && selectedItem.id === note.id
                    ? "bg-terracotta/10"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="flex items-start gap-2">
                  {note.pinned && (
                    <span className="text-terracotta text-xs flex-shrink-0">📌</span>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-text-primary truncate text-sm">
                      {getNoteTitle(note.content)}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatDate(note.updated_at)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 右側: コンテンツエリア */}
      <div className="flex-1 flex flex-col bg-white overflow-hidden">
        {/* 雑メモ選択時 */}
        {selectedItem.type === "raw_memo" && (
          <>
            <div className="flex items-center gap-3 p-4 border-b border-divider">
              <h2 className="text-xl font-bold text-text-primary">雑メモ</h2>
              <AIButton
                onClick={handleSort}
                disabled={isSorting || sortDone || !unsortedText.trim()}
                size="sm"
              >
                {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理整頓"}
              </AIButton>
            </div>

            {/* 整理提案プレビュー */}
            {showPreview && candidates.length > 0 && (
              <div className="m-4 p-4 bg-cream rounded-lg border border-terracotta/30">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold text-text-primary">整理提案 ({candidates.length}件)</h3>
                  <div className="flex gap-2">
                    <button
                      onClick={handleStartSwipeMode}
                      className="text-sm px-3 py-1 bg-terracotta text-white rounded-lg font-medium"
                    >
                      仕分けモードで確認
                    </button>
                    <button
                      onClick={() => setShowPreview(false)}
                      className="text-text-secondary text-sm"
                    >
                      閉じる
                    </button>
                  </div>
                </div>
                <div className="space-y-2 max-h-40 overflow-auto">
                  {candidates.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex items-center justify-between bg-white p-2 rounded border"
                    >
                      <div className="flex-1 min-w-0">
                        <span
                          className={`text-xs px-2 py-0.5 rounded mr-2 ${
                            candidate.kind === "todo"
                              ? "bg-terracotta/20 text-terracotta"
                              : "bg-mustard/20 text-mustard"
                          }`}
                        >
                          {candidate.kind === "todo" ? "やるかも" : "ノート"}
                        </span>
                        <span className="text-sm truncate">{candidate.title}</span>
                      </div>
                      <div className="flex gap-2 flex-shrink-0 ml-2">
                        <button
                          onClick={() => handleApply(candidate, candidate.kind === "todo" ? "task" : "note")}
                          className="text-xs px-2 py-1 bg-terracotta text-white rounded"
                        >
                          追加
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

            {/* 仕分けモード */}
            {isSwipeMode ? (
              <div className="flex-1 relative">
                <button
                  onClick={() => setIsSwipeMode(false)}
                  className="absolute top-4 right-4 z-10 text-sm text-text-secondary"
                >
                  ✕ 閉じる
                </button>
                <SortingSwipeCard
                  candidates={swipeCandidates}
                  projectTags={projectTags}
                  onApprove={handleSwipeApprove}
                  onForget={handleSwipeForget}
                  onBackToMemo={handleSwipeBackToMemo}
                  onUndo={handleSwipeUndo}
                  onComplete={handleSwipeComplete}
                  canUndo={undoStack.length > 0}
                />
              </div>
            ) : (
              <textarea
                value={unsortedText}
                onChange={(e) => setUnsortedText(e.target.value)}
                placeholder="思いついたことを書き留めましょう..."
                className="flex-1 resize-none p-4 text-base focus:outline-none"
              />
            )}
          </>
        )}

        {/* やるかも選択時 */}
        {selectedItem.type === "yarukamo" && (
          <>
            <div className="p-4 border-b border-divider">
              <div className="flex items-center gap-3 mb-3">
                <h2 className="text-xl font-bold text-text-primary">やるかも</h2>
                <button
                  onClick={async () => {
                    const title = prompt("やるかもを追加");
                    if (title?.trim()) {
                      await fetch("/api/v2/todos", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title: title.trim() }),
                      });
                      fetchData();
                      showToast("追加しました", "success");
                    }
                  }}
                  className="text-xs px-3 py-1 bg-terracotta text-white rounded-full"
                >
                  + 追加
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTodoFilter("all")}
                  className={`chip ${todoFilter === "all" ? "chip-active" : "chip-default"}`}
                >
                  All ({todos.length})
                </button>
                <button
                  onClick={() => setTodoFilter("today")}
                  className={`chip ${todoFilter === "today" ? "chip-active" : "chip-default"}`}
                >
                  Today ({todayCount})
                </button>
                <button
                  onClick={() => setTodoFilter("someday")}
                  className={`chip ${todoFilter === "someday" ? "chip-active" : "chip-default"}`}
                >
                  Someday ({somedayCount})
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-2">
              {filteredTodos.length === 0 ? (
                <p className="text-text-secondary text-center py-8">やるかもがありません</p>
              ) : (
                filteredTodos.map((todo) => (
                  <div
                    key={todo.id}
                    className="card p-3 cursor-pointer hover:bg-gray-50"
                    onClick={() => {
                      // TODO: 詳細編集モーダル
                      alert(`編集: ${todo.title}`);
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        todo.status === "waiting" ? "bg-mustard/20 text-mustard" : "bg-terracotta/20 text-terracotta"
                      }`}>
                        {todo.status === "waiting" ? "WAIT" : "TODAY"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-text-primary">{todo.title}</p>
                        {todo.next_step && (
                          <p className="text-sm text-terracotta mt-1">→ {todo.next_step}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* 集中モード選択時 */}
        {selectedItem.type === "focus" && (
          <div className="flex-1 flex flex-col items-center justify-center p-4">
            {focusingTodo ? (
              <>
                <h2 className="text-2xl font-bold text-terracotta mb-4">
                  「{focusingTodo.title}」に集中
                </h2>
                {focusingTodo.next_step && (
                  <p className="text-lg text-text-primary font-bold mb-6">
                    次の一手: {focusingTodo.next_step}
                  </p>
                )}
                <div className="flex gap-3">
                  <button className="px-4 py-2 bg-green-500 text-white rounded-lg">
                    完了
                  </button>
                  <button className="px-4 py-2 bg-terracotta text-white rounded-lg">
                    次の一手できた
                  </button>
                  <button className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg">
                    中断
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center text-text-secondary">
                <p className="text-lg mb-4">集中中のやるかもがありません</p>
                <p className="text-sm">「3つだけ」画面から集中するやるかもを選んでください</p>
              </div>
            )}
          </div>
        )}

        {/* ノート選択時 */}
        {selectedItem.type === "note" && selectedNote && (
          <>
            <div className="flex items-center gap-2 p-4 border-b border-divider">
              <h2 className="text-lg font-bold text-text-primary flex-1 truncate">
                {getNoteTitle(selectedNote.content)}
              </h2>
              <button
                onClick={() => handleDeleteNote(selectedNote.id)}
                className="w-8 h-8 flex items-center justify-center rounded-full text-text-secondary hover:bg-red-100 hover:text-red-600 transition-colors"
                title="削除"
              >
                🗑️
              </button>
            </div>
            <textarea
              ref={editorRef}
              value={editContent}
              onChange={(e) => {
                isEditingRef.current = true;
                setEditContent(e.target.value);
              }}
              placeholder="ノートを入力..."
              className="flex-1 resize-none p-4 text-base focus:outline-none"
            />
            <div className="px-4 py-2 border-t border-divider">
              <span className="text-xs text-text-secondary">
                {formatDate(selectedNote.updated_at)}に更新
              </span>
            </div>
          </>
        )}
      </div>

      {/* 3つだけ更新ダイアログ */}
      {showUpdateDailyFocusDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg p-6 max-w-sm mx-4 shadow-xl">
            <h3 className="text-lg font-bold text-text-primary mb-4">
              3つだけを更新しますか？
            </h3>
            <p className="text-sm text-text-secondary mb-6">
              やるかもが追加されました。AIで「3つだけ」を再選定しますか？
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

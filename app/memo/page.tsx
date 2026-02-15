"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AIButton } from "@/components/ui/AIButton";
import { useRawMemo, useNotes, useTodos, useWaitingTodos, useStaleTodos, useDailyFocus, useProjectTags, useNoteTags, useCreateNoteTag, queryKeys } from "@/lib/hooks/use-queries-v2";
import { syncedFetch } from "@/lib/sync/synced-fetch";

import { AILoadingOverlay } from "@/components/ui/AILoadingOverlay";
import { computeDueType, getDueLabel } from "@/lib/utils/due-date";
import { SortingSwipeCard, type SwipeSortingCandidate } from "@/components/sort/SortingSwipeCard";
import { TaskDetailModal, type TaskDetailTask } from "@/components/home/TaskDetailModal";
import { AUTO_RESET_DELAY_MS, TASK_EDIT_DEBOUNCE_MS } from "@/lib/constants/timing";
import { useAppStore, getProjectBgColor } from "@/lib/store/app-store";
import { useFocusContext } from "@/components/focus/FocusContext";
import { useDebounce } from "@/lib/hooks/useDebounce";

type SubTab = "memo" | "yarukamo" | "note";

interface Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  tag_ids?: string[];
  project_tag_ids?: string[];
}

interface Todo {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  due_type?: string;
  next_step: string | null;
  estimate_min?: number | null;
  project_tag_id: string | null;
  priority_score?: number | null;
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
  priority_score?: number | null;
  score_breakdown?: Record<string, number> | null;
  next_step?: string | null;
  reason?: string;
}

// ノートのタイトル（1行目）を取得
function getNoteTitle(content: string): string {
  const firstLine = content.split("\n")[0]?.trim();
  if (!firstLine) return "新しいノート";
  return firstLine.length > 30 ? firstLine.slice(0, 30) + "..." : firstLine;
}

// ノートのプレビュー（2行目以降、50文字程度）を取得
function getNotePreview(content: string): string {
  const lines = content.split("\n");
  const preview = lines.slice(1).join(" ").trim();
  if (!preview) return "";
  return preview.length > 50 ? preview.slice(0, 50) + "..." : preview;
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

function MemoPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const { showConfirm, ConfirmDialogElement } = useConfirmDialog();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // React Query hooks
  const { data: memoData, isLoading: isMemoLoading } = useRawMemo();
  const { data: notesData, isLoading: isNotesLoading } = useNotes();
  const { data: todosResult, isLoading: isTodosLoading } = useTodos();
  const { data: waitingTodosResult, isLoading: isWaitingLoading } = useWaitingTodos();
  const { data: dailyFocusData } = useDailyFocus();
  const { data: projectTagsData } = useProjectTags();
  const { data: noteTagsData } = useNoteTags();
  const createNoteTag = useCreateNoteTag();

  const notes = (notesData || []) as Note[];
  const noteTags = noteTagsData || [];
  const activeTodos = (todosResult || []) as Todo[];
  const waitingTodos = (waitingTodosResult || []) as Todo[];
  const todos = [...activeTodos, ...waitingTodos];
  const projectTags = projectTagsData || [];
  const isLoading = isMemoLoading || isNotesLoading || isTodosLoading || isWaitingLoading;

  // 案件コンテキスト（グローバル: / と共有）
  const selectedProjectTagId = useAppStore((s) => s.selectedProjectTagId);
  const setSelectedProjectTagId = useAppStore((s) => s.setSelectedProjectTagId);
  const bgColor = getProjectBgColor(selectedProjectTagId, projectTags);

  // サブタブ状態（URLクエリ連動）
  const [activeTab, setActiveTab] = useState<SubTab>(() => {
    const tab = searchParams.get("tab");
    if (tab === "yarukamo" || tab === "note") return tab;
    return "memo";
  });

  // ノート編集中のID
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // タブ切替
  const handleTabChange = useCallback((tab: SubTab) => {
    setActiveTab(tab);
    setEditingNoteId(null);
    const url = tab === "memo" ? "/memo" : `/memo?tab=${tab}`;
    router.replace(url, { scroll: false });
  }, [router]);

  // 雑メモ関連
  const [unsortedText, setUnsortedText] = useState("");
  const [memoInitialized, setMemoInitialized] = useState(false);
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  // 仕分けモード（カードスワイプUI）
  const [isSwipeMode, setIsSwipeMode] = useState(false);
  const [swipeCandidates, setSwipeCandidates] = useState<SwipeSortingCandidate[]>([]);
  const [swipeSessionKey, setSwipeSessionKey] = useState<string>("");
  const [undoStack, setUndoStack] = useState<{
    candidate: SwipeSortingCandidate;
    action: string;
    todoId?: string;
    noteId?: string;
    previousMemoText?: string;
  }[]>([]);

  // ノート編集関連
  const [editContent, setEditContent] = useState("");
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const isEditingRef = useRef(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // 集中モード（S09 → S10 遷移用）
  const focusCtx = useFocusContext();

  // やるかも詳細モーダル (S09)
  const [selectedTodoForDetail, setSelectedTodoForDetail] = useState<Todo | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [editingTaskDueDate, setEditingTaskDueDate] = useState("");
  const [editingTaskNextStep, setEditingTaskNextStep] = useState("");
  const [editingTaskEstimate, setEditingTaskEstimate] = useState("");
  const [modalSwipeStartX, setModalSwipeStartX] = useState<number | null>(null);
  const [modalSwipeCurrentX, setModalSwipeCurrentX] = useState<number | null>(null);

  // ノートタグフィルタ
  const [noteTagFilter, setNoteTagFilter] = useState<string | null>(null);
  // ノートタグ新規作成入力
  const [newTagName, setNewTagName] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);

  // やるかもフィルタ
  const [todoFilter, setTodoFilter] = useState<"today" | "someday" | "all">("all");
  const [showStale, setShowStale] = useState(false);
  const { data: staleTodosResult } = useStaleTodos();

  // Sync memo data - localStorage優先で即座に画面間同期
  useEffect(() => {
    const serverContent = memoData?.content;
    const serverUpdatedAt = memoData?.updated_at ? new Date(memoData.updated_at).getTime() : 0;

    const cached = localStorage.getItem('mitsudake_memo_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as { content?: string; unsorted?: string; timestamp?: number };
        const cacheTimestamp = parsed.timestamp ?? 0;

        // サーバー値が新しい場合はサーバー優先
        if (serverContent !== undefined && serverUpdatedAt >= cacheTimestamp) {
          setUnsortedText(serverContent);
          localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
            content: serverContent,
            timestamp: serverUpdatedAt || Date.now(),
          }));
          return;
        }

        if (cacheTimestamp && Date.now() - cacheTimestamp < 5 * 60 * 1000) {
          setUnsortedText(parsed.content ?? parsed.unsorted ?? '');
          return;
        }
      } catch {
        // parse error, fall through to memoData
      }
    }
    if (serverContent !== undefined) {
      setUnsortedText(serverContent);
    }
  }, [memoData?.content, memoData?.updated_at]);

  useEffect(() => {
    if (memoData?.content !== undefined && !memoInitialized) {
      setMemoInitialized(true);
    }
  }, [memoData?.content, memoInitialized]);

  // Invalidate queries
  const fetchData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.memo });
    queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
  }, [queryClient]);

  // C1修正: raw_memos変更時はmemoのみinvalidate
  const handleMemoRealtimeUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.memo });
  }, [queryClient]);
  useMemoPageRealtime(handleMemoRealtimeUpdate, user?.id);

  // C1修正: 同一内容の再PUTを抑止するref
  const lastSavedContentRef = useRef<string | null>(null);

  useEffect(() => {
    if (memoData?.content !== undefined && lastSavedContentRef.current === null) {
      lastSavedContentRef.current = memoData.content;
    }
  }, [memoData?.content]);

  // メモ保存（デバウンス）
  useEffect(() => {
    if (!memoInitialized) return;
    if (lastSavedContentRef.current === unsortedText) return;

    const timer = setTimeout(async () => {
      try {
        lastSavedContentRef.current = unsortedText;
        await syncedFetch("/api/v2/memo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: unsortedText }),
        });
      } catch (error) {
        console.error("Failed to save memo:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [unsortedText, memoInitialized]);

  // メモ変更時に即座にlocalStorageを更新（画面間同期用）
  useEffect(() => {
    if (!memoInitialized) return;
    localStorage.setItem('mitsudake_memo_cache', JSON.stringify({
      content: unsortedText,
      timestamp: Date.now(),
    }));
  }, [unsortedText, memoInitialized]);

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

      // T13-03: HTTPエラーチェック
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData?.error?.message || "メモの整理に失敗しました", "warning");
        return;
      }

      const data = await res.json();
      const responseCandidates =
        Array.isArray(data?.candidates) ? data.candidates
        : Array.isArray(data?.data?.candidates) ? data.data.candidates
        : [];
      const sessionId =
        (typeof data?.session_id === "string" && data.session_id)
        || (typeof data?.data?.session_id === "string" && data.data.session_id)
        || `sort-${Date.now()}`;

      // T13-03: AI失敗時のトースト通知
      if (data?.aiError || data?.data?.aiError) {
        showToast("AI採点が失敗しました。簡易分類で処理しました", "warning");
      } else {
        showToast("メモを分類しました", "success");
      }
      setSortDone(true);

      let nextCandidates = responseCandidates;

      // 念のため pending 候補を再取得（APIレスポンス形の揺れ/一時不整合に備える）
      if (nextCandidates.length === 0) {
        const pendingRes = await fetch("/api/internal/sort-memo", { method: "GET" });
        if (pendingRes.ok) {
          const pendingData = await pendingRes.json();
          nextCandidates =
            Array.isArray(pendingData) ? pendingData
            : Array.isArray(pendingData?.candidates) ? pendingData.candidates
            : [];
        }
      }

      if (nextCandidates.length > 0) {
        setCandidates(nextCandidates);
        // T11-02: 中間リスト画面を表示せず直接S07（仕分けモード）へ遷移
        setSwipeCandidates([...nextCandidates] as SwipeSortingCandidate[]);
        setSwipeSessionKey(sessionId);
        setShowPreview(false);
        setUndoStack([]);
        setIsSwipeMode(true);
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

      // T13-03: HTTPエラーチェック
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData?.error?.message || "適用に失敗しました", "warning");
        return;
      }

      const result = await res.json();

      // T13-03: スコアリング失敗チェック
      if (result.success === false) {
        showToast(result.error?.message || "スコアリングに失敗しました", "warning");
        return;
      }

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

    } catch (error) {
      console.error("Failed to apply candidate:", error);
      showToast("適用に失敗しました", "warning");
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
    setSwipeSessionKey(`manual-${Date.now()}`);
    setUndoStack([]);
    setIsSwipeMode(true);
    setShowPreview(false);
  };

  // 仕分けモード: 承認（T11-02: S07編集値を含めてAPIへ送信）
  const handleSwipeApprove = async (candidate: SwipeSortingCandidate) => {
    const action = candidate.kind === "todo" ? "task" : "note";
    const prevText = unsortedText;
    const hasScoreBreakdown = Boolean(
      candidate.score_breakdown
      && typeof candidate.score_breakdown === "object"
      && ["due", "impact", "urgency", "ease", "project_priority", "independence"]
        .every((key) => typeof (candidate.score_breakdown as Record<string, unknown>)[key] === "number")
    );
    try {
      const res = await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateId: candidate.id,
          action,
          overrides: {
            title: candidate.title,
            suggested_due_date: candidate.suggested_due_date || null,
            suggested_project_tag_id: candidate.suggested_project_tag_id || null,
            scoring: candidate.kind === "todo" && hasScoreBreakdown ? {
              priority_score: candidate.priority_score,
              score_breakdown: candidate.score_breakdown,
              next_step: candidate.next_step || null,
              reason: candidate.reason || null,
            } : null,
          },
        }),
      });

      // T13-03: HTTPエラー/スコアリング失敗チェック
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData?.error?.message || "適用に失敗しました", "warning");
        return;
      }

      const result = await res.json();

      if (result.success === false) {
        showToast(result.error?.message || "スコアリングに失敗しました", "warning");
        return;
      }
      setUndoStack((prev) => [...prev, {
        candidate,
        action: "approve",
        todoId: result.todoId,
        noteId: result.noteId,
        previousMemoText: prevText,
      }]);

      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim() && line.trim() !== candidate.original_text?.trim()
      );
      setUnsortedText(newLines.join("\n"));

      showToast(`「${candidate.title}」を${candidate.kind === "todo" ? "やるかも" : "ノート"}に追加しました`, "success");
      fetchData();
    } catch (error) {
      console.error("Failed to approve candidate:", error);
      showToast("適用に失敗しました", "warning");
    }
  };

  // 仕分けモード: 忘れる（アーカイブ）
  const handleSwipeForget = async (candidate: SwipeSortingCandidate) => {
    const prevText = unsortedText;
    try {
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "forget" }),
      });
      setUndoStack((prev) => [...prev, { candidate, action: "forget", previousMemoText: prevText }]);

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
    const prevText = unsortedText;
    try {
      const newText = unsortedText.trim()
        ? `${unsortedText}\n${candidate.original_text || candidate.title}`
        : candidate.original_text || candidate.title;
      setUnsortedText(newText);

      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "skip" }),
      });
      setUndoStack((prev) => [...prev, { candidate, action: "back_to_memo", previousMemoText: prevText }]);

      showToast(`「${candidate.title}」を雑メモに戻しました`, "success");
    } catch (error) {
      console.error("Failed to return to memo:", error);
      showToast("操作に失敗しました", "warning");
    }
  };

  // 仕分けモード: Undo
  const handleSwipeUndo = async () => {
    if (undoStack.length === 0) return;
    const lastAction = undoStack[undoStack.length - 1];

    try {
      const params = new URLSearchParams({ candidateId: lastAction.candidate.id });
      if (lastAction.todoId) params.set("todoId", lastAction.todoId);
      if (lastAction.noteId) params.set("noteId", lastAction.noteId);

      const res = await fetch(`/api/internal/apply-candidate?${params.toString()}`, {
        method: "DELETE",
      });
      const result = await res.json();

      if (!result.success) {
        showToast(result.error?.message || "取り消しに失敗しました", "warning");
        return;
      }

      if (lastAction.previousMemoText !== undefined) {
        setUnsortedText(lastAction.previousMemoText);
      }

      setUndoStack((prev) => prev.slice(0, -1));
      showToast("直前の操作を取り消しました", "info");
    } catch (error) {
      console.error("Failed to undo:", error);
      showToast("取り消しに失敗しました", "warning");
    }
  };

  // 仕分けモード: 完了
  const handleSwipeComplete = async () => {
    const stats = {
      approved: undoStack.filter(a => a.action === "approve").length,
      forgotten: undoStack.filter(a => a.action === "forget").length,
      returned: undoStack.filter(a => a.action === "back_to_memo").length,
    };

    setIsSwipeMode(false);
    setCandidates([]);
    setSwipeCandidates([]);
    setUndoStack([]);
    showToast(
      `仕分け完了: 追加${stats.approved}件 / アーカイブ${stats.forgotten}件 / 戻す${stats.returned}件`,
      "success"
    );
  };

  // ノート選択 → 編集
  const handleEditNote = useCallback((noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (note) {
      setEditingNoteId(noteId);
      setEditContent(note.content);
      isEditingRef.current = false;
    }
  }, [notes]);

  // 新規ノート作成
  const handleCreateNote = async () => {
    if (isCreatingNote) return;
    setIsCreatingNote(true);

    try {
      const res = await fetch("/api/v2/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "" }),
      });
      const data = await res.json();

      if (data.success && data.data?.note) {
        fetchData();
        setEditingNoteId(data.data.note.id);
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
    if (!editingNoteId || isLoading || !isEditingRef.current) return;

    const timer = setTimeout(async () => {
      try {
        await fetch(`/api/v2/notes/${editingNoteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: editContent }),
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [editContent, editingNoteId, isLoading, queryClient]);

  // ノートのピン留めトグル
  const handleTogglePin = async (noteId: string, currentPinned: boolean) => {
    try {
      await fetch(`/api/v2/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !currentPinned }),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      showToast(currentPinned ? "ピン留めを解除しました" : "ピン留めしました", "success");
    } catch (error) {
      console.error("Failed to toggle pin:", error);
      showToast("ピン留めの変更に失敗しました", "warning");
    }
  };

  // ノート削除
  const handleDeleteNote = async (noteId: string) => {
    const ok = await showConfirm({ message: "このノートを削除しますか？", variant: "danger" });
    if (!ok) return;

    try {
      await fetch(`/api/v2/notes/${noteId}`, {
        method: "DELETE",
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setEditContent("");
      }
      showToast("ノートを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete note:", error);
      showToast("ノートの削除に失敗しました", "warning");
    }
  };

  // ノートにタグを追加/解除
  const handleToggleNoteTag = async (noteId: string, tagId: string) => {
    const note = notes.find(n => n.id === noteId);
    if (!note) return;
    const currentTags = note.tag_ids || [];
    const newTags = currentTags.includes(tagId)
      ? currentTags.filter(id => id !== tagId)
      : [...currentTags, tagId];

    try {
      await fetch(`/api/v2/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_ids: newTags }),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    } catch (error) {
      console.error("Failed to toggle note tag:", error);
      showToast("タグの変更に失敗しました", "warning");
    }
  };

  // ノートタグを新規作成
  const handleCreateNoteTag = async () => {
    const name = newTagName.trim();
    if (!name) return;
    try {
      await createNoteTag.mutateAsync({ name });
      setNewTagName("");
      setShowTagInput(false);
      showToast(`タグ「${name}」を作成しました`, "success");
    } catch {
      showToast("タグの作成に失敗しました", "warning");
    }
  };

  // === S09 やるかも詳細モーダル ===
  const handleOpenTodoDetail = (todo: Todo) => {
    setSelectedTodoForDetail(todo);
    setEditingTaskTitle(todo.title);
    setEditingTaskDueDate(todo.due_date || "");
    setEditingTaskNextStep(todo.next_step || "");
    setEditingTaskEstimate(todo.estimate_min?.toString() || "");
  };

  const handleCloseTodoDetail = () => {
    setSelectedTodoForDetail(null);
    setModalSwipeStartX(null);
    setModalSwipeCurrentX(null);
  };

  // デバウンス編集→自動保存
  const debouncedTitle = useDebounce(editingTaskTitle, TASK_EDIT_DEBOUNCE_MS);
  const debouncedNextStep = useDebounce(editingTaskNextStep, TASK_EDIT_DEBOUNCE_MS);
  const debouncedEstimate = useDebounce(editingTaskEstimate, TASK_EDIT_DEBOUNCE_MS);

  useEffect(() => {
    if (!selectedTodoForDetail) return;
    const update = async () => {
      try {
        await syncedFetch(`/api/v2/todos/${selectedTodoForDetail.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: debouncedTitle,
            next_step: debouncedNextStep || null,
            estimate_min: debouncedEstimate ? parseInt(debouncedEstimate, 10) : null,
          }),
        });
      } catch (error) {
        console.error("Failed to update todo:", error);
      }
    };
    update();
  }, [debouncedTitle, debouncedNextStep, debouncedEstimate, selectedTodoForDetail]);

  // 期限変更は即時保存
  useEffect(() => {
    if (!selectedTodoForDetail || editingTaskDueDate === (selectedTodoForDetail.due_date || "")) return;
    const update = async () => {
      try {
        await syncedFetch(`/api/v2/todos/${selectedTodoForDetail.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ due_date: editingTaskDueDate || null }),
        });
      } catch (error) {
        console.error("Failed to update due date:", error);
      }
    };
    update();
  }, [editingTaskDueDate, selectedTodoForDetail]);

  const handleCompleteTodoFromDetail = async () => {
    if (!selectedTodoForDetail) return;
    try {
      await syncedFetch(`/api/v2/todos/${selectedTodoForDetail.id}/complete`, { method: "POST" });
      showToast("完了しました", "success");
      fetchData();
    } catch {
      showToast("完了に失敗しました", "warning");
    }
    handleCloseTodoDetail();
  };

  const handleDeleteTodoFromDetail = async () => {
    if (!selectedTodoForDetail) return;
    try {
      await syncedFetch(`/api/v2/todos/${selectedTodoForDetail.id}`, { method: "DELETE" });
      showToast("忘れました", "success");
      fetchData();
    } catch {
      showToast("削除に失敗しました", "warning");
    }
    handleCloseTodoDetail();
  };

  const handleFocusTodo = (task: TaskDetailTask) => {
    const todo = todos.find(t => t.id === task.id);
    if (todo) {
      focusCtx.openFocus({
        id: todo.id,
        title: todo.title,
        next_step: todo.next_step,
        estimate_min: todo.estimate_min ?? null,
      });
    }
  };

  // モーダルスワイプ
  const handleModalTouchStart = (e: React.TouchEvent) => {
    setModalSwipeStartX(e.touches[0].clientX);
    setModalSwipeCurrentX(e.touches[0].clientX);
  };
  const handleModalTouchMove = (e: React.TouchEvent) => {
    if (modalSwipeStartX === null) return;
    setModalSwipeCurrentX(e.touches[0].clientX);
  };
  const handleModalTouchEnd = () => {
    if (modalSwipeStartX === null || modalSwipeCurrentX === null) return;
    const diff = modalSwipeCurrentX - modalSwipeStartX;
    if (diff > 100) handleCompleteTodoFromDetail();
    else if (diff < -100) handleDeleteTodoFromDetail();
    setModalSwipeStartX(null);
    setModalSwipeCurrentX(null);
  };
  const getModalSwipeOffset = () => {
    if (modalSwipeStartX === null || modalSwipeCurrentX === null) return 0;
    return modalSwipeCurrentX - modalSwipeStartX;
  };

  // 案件コンテキストでフィルタしたやるかも
  const filteredTodosForContext = selectedProjectTagId
    ? todos.filter((t) => {
        if (selectedProjectTagId === 'untagged') return !t.project_tag_id;
        return t.project_tag_id === selectedProjectTagId;
      })
    : todos;

  // 案件コンテキストでフィルタしたノート
  const filteredNotesForProject = selectedProjectTagId
    ? notes.filter((n) => {
        if (selectedProjectTagId === 'untagged') return !(n.project_tag_ids?.length);
        return n.project_tag_ids?.includes(selectedProjectTagId);
      })
    : notes;

  // ノートタグでさらにフィルタ
  const filteredNotesForContext = noteTagFilter
    ? filteredNotesForProject.filter(n => n.tag_ids?.includes(noteTagFilter))
    : filteredNotesForProject;

  // やるかもカウント（案件フィルタ適用）
  const todayCount = filteredTodosForContext.filter(t => t.status === "active").length;
  const somedayCount = filteredTodosForContext.filter(t => t.status === "waiting").length;

  // 放置中やるかも
  const staleTodos = (staleTodosResult || []) as Todo[];
  const staleTodoIds = new Set(staleTodos.map(t => t.id));

  // フィルタ済みやるかも
  const filteredTodos = (() => {
    let base = filteredTodosForContext.filter(t => {
      if (todoFilter === "today") return t.status === "active";
      if (todoFilter === "someday") return t.status === "waiting";
      return true;
    });
    if (showStale) {
      const existingIds = new Set(base.map(t => t.id));
      const staleToAdd = staleTodos.filter(t => !existingIds.has(t.id));
      base = [...base, ...staleToAdd];
    }
    return base;
  })();

  const editingNote = editingNoteId ? notes.find((n) => n.id === editingNoteId) : null;
  const unsortedLineCount = unsortedText.trim() ? unsortedText.trim().split("\n").filter(l => l.trim()).length : 0;

  // dailyFocusData is kept for cache population
  void dailyFocusData;

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  // 案件スイッチコンポーネント（雑メモ/やるかも/ノートで共通）
  const ProjectTagSwitch = () => (
    projectTags.length > 0 ? (
      <div className="flex flex-wrap gap-2 px-3 py-2 border-b border-divider">
        <button
          onClick={() => setSelectedProjectTagId(null)}
          className={`text-xs px-3 py-1 rounded-full transition-colors ${
            selectedProjectTagId === null
              ? 'bg-terracotta text-white'
              : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
          }`}
        >
          全体
        </button>
        {projectTags.map((tag) => (
          <button
            key={tag.id}
            onClick={() => setSelectedProjectTagId(tag.id)}
            className={`text-xs px-3 py-1 rounded-full transition-colors ${
              selectedProjectTagId === tag.id ? 'text-white' : 'hover:opacity-80'
            }`}
            style={{
              backgroundColor: selectedProjectTagId === tag.id ? tag.color : `${tag.color}20`,
              color: selectedProjectTagId === tag.id ? 'white' : tag.color,
            }}
          >
            {tag.name}
          </button>
        ))}
        <button
          onClick={() => setSelectedProjectTagId('untagged')}
          className={`text-xs px-3 py-1 rounded-full transition-colors ${
            selectedProjectTagId === 'untagged'
              ? 'bg-gray-500 text-white'
              : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
          }`}
        >
          未分類
        </button>
      </div>
    ) : null
  );

  return (
    <div
      className="h-[calc(100vh-56px)] flex flex-col transition-colors duration-300"
      style={bgColor ? { backgroundColor: bgColor } : undefined}
    >
      {ConfirmDialogElement}
      <AILoadingOverlay visible={isSorting} message="メモを整理しています..." />

      {/* サブタブナビ */}
      <div className="flex border-b border-divider">
        {([
          { key: "memo" as SubTab, label: "雑メモ" },
          { key: "yarukamo" as SubTab, label: "やるかも" },
          { key: "note" as SubTab, label: "ノート" },
        ]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={`flex-1 py-2.5 text-sm font-medium text-center relative transition-colors ${
              activeTab === tab.key
                ? "text-terracotta"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {tab.label}
            {activeTab === tab.key && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-terracotta" />
            )}
          </button>
        ))}
      </div>

      {/* ===== 雑メモタブ (S02) ===== */}
      {activeTab === "memo" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* T12-08: 雑メモタブでは案件スイッチを非表示 */}
          {/* タイトル行 */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-divider">
            <h2 className="text-base font-bold text-text-primary">雑メモ</h2>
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
            <div className="mx-3 mt-2 p-3 bg-cream rounded-lg border border-terracotta/30">
              <div className="flex justify-between items-center mb-2">
                <h3 className="font-bold text-text-primary text-sm">整理提案 ({candidates.length}件)</h3>
                <div className="flex gap-2">
                  <button
                    onClick={handleStartSwipeMode}
                    className="text-xs px-3 py-1 bg-terracotta text-white rounded-lg font-medium"
                  >
                    仕分けモードで確認
                  </button>
                  <button
                    onClick={() => setShowPreview(false)}
                    className="text-text-secondary text-xs"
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

          {/* 仕分けモード or textarea */}
          {isSwipeMode ? (
            <div className="flex-1 relative">
              <button
                onClick={() => setIsSwipeMode(false)}
                className="absolute top-4 right-4 z-10 text-sm text-text-secondary"
              >
                ✕ 閉じる
              </button>
              <SortingSwipeCard
                key={swipeSessionKey}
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
            <>
              <textarea
                value={unsortedText}
                onChange={(e) => setUnsortedText(e.target.value)}
                placeholder="思いついたことを書き留めましょう..."
                className="flex-1 resize-none p-3 text-base focus:outline-none"
              />
              {/* ステータス行 */}
              <div className="px-3 py-2 border-t border-divider text-xs text-text-secondary">
                未整理 {unsortedLineCount}行 ・ 自動保存済み
              </div>
            </>
          )}
        </div>
      )}

      {/* ===== やるかもタブ (S04) ===== */}
      {activeTab === "yarukamo" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <ProjectTagSwitch />

          {/* フィルタ */}
          <div className="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-divider">
            <button
              onClick={() => setTodoFilter("all")}
              className={`chip ${todoFilter === "all" ? "chip-active" : "chip-default"}`}
            >
              All ({filteredTodosForContext.length})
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
            <label className="flex items-center gap-1.5 ml-auto cursor-pointer">
              <input
                type="checkbox"
                checked={showStale}
                onChange={(e) => setShowStale(e.target.checked)}
                className="accent-terracotta"
              />
              <span className="text-xs text-text-secondary">放置中{staleTodos.length > 0 && ` (${staleTodos.length})`}</span>
            </label>
          </div>

          {/* カード一覧 */}
          <div className="flex-1 overflow-auto p-3 space-y-2">
            {filteredTodos.length === 0 ? (
              <p className="text-text-secondary text-center py-8">やるかもがありません</p>
            ) : (
              filteredTodos.map((todo) => {
                const isStale = staleTodoIds.has(todo.id);
                const tag = projectTags.find(t => t.id === todo.project_tag_id);
                return (
                  <div
                    key={todo.id}
                    className={`card p-2 cursor-pointer hover:bg-gray-50 ${isStale ? "bg-gray-100 opacity-70" : ""}`}
                    onClick={() => handleOpenTodoDetail(todo)}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          {tag && (
                            <span
                              className="text-xs px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                            >
                              {tag.name}
                            </span>
                          )}
                          <span className={`text-xs px-1.5 py-0.5 rounded ${
                            isStale ? "bg-gray-200 text-gray-500"
                            : todo.status === "waiting" ? "bg-mustard/20 text-mustard"
                            : "bg-terracotta/20 text-terracotta"
                          }`}>
                            {isStale ? "放置中" : todo.status === "waiting" ? "待ち" : "未着手"}
                          </span>
                        </div>
                        <p className={`font-medium text-sm ${isStale ? "text-text-secondary" : "text-text-primary"}`}>{todo.title}</p>
                        {todo.next_step && (
                          <p className="text-xs text-terracotta mt-0.5">→ {todo.next_step}</p>
                        )}
                        {todo.due_date && (
                          <p className="text-xs text-text-secondary mt-0.5">期限: {getDueLabel(computeDueType(todo.due_date))}</p>
                        )}
                      </div>
                      {isStale && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await fetch(`/api/v2/todos/${todo.id}/touch`, { method: "POST" });
                              fetchData();
                              showToast("復帰しました", "success");
                            } catch {
                              showToast("復帰に失敗しました", "warning");
                            }
                          }}
                          className="text-xs px-2 py-1 bg-terracotta/10 text-terracotta rounded hover:bg-terracotta/20 flex-shrink-0"
                        >
                          復帰
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===== ノートタブ (S05) ===== */}
      {activeTab === "note" && (
        editingNoteId && editingNote ? (
          /* ノート編集ビュー (S06) */
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-divider">
              <button
                onClick={() => setEditingNoteId(null)}
                className="text-sm text-text-secondary hover:text-text-primary"
              >
                ← ノート一覧
              </button>
              <span className="flex-1" />
              <button
                onClick={() => handleTogglePin(editingNote.id, editingNote.pinned)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                  editingNote.pinned ? "text-terracotta" : "text-text-secondary hover:text-text-primary"
                }`}
                title={editingNote.pinned ? "ピン留め解除" : "ピン留め"}
              >
                📌
              </button>
              <button
                onClick={() => handleDeleteNote(editingNote.id)}
                className="w-8 h-8 flex items-center justify-center rounded-full text-text-secondary hover:bg-red-100 hover:text-red-600 transition-colors"
                title="削除"
              >
                🗑️
              </button>
            </div>
            {/* ノートタグ管理 */}
            <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-divider">
              {noteTags.map(tag => {
                const isActive = editingNote.tag_ids?.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    onClick={() => handleToggleNoteTag(editingNote.id, tag.id)}
                    className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
                      isActive ? "text-white" : "hover:opacity-80"
                    }`}
                    style={{
                      backgroundColor: isActive ? tag.color : `${tag.color}20`,
                      color: isActive ? "white" : tag.color,
                    }}
                  >
                    {tag.name}
                  </button>
                );
              })}
              {showTagInput ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateNoteTag();
                      if (e.key === "Escape") { setShowTagInput(false); setNewTagName(""); }
                    }}
                    placeholder="タグ名"
                    className="text-xs px-2 py-0.5 border rounded w-20 focus:outline-none focus:border-terracotta"
                    autoFocus
                  />
                  <button onClick={handleCreateNoteTag} className="text-xs text-terracotta font-medium">追加</button>
                  <button onClick={() => { setShowTagInput(false); setNewTagName(""); }} className="text-xs text-text-secondary">×</button>
                </div>
              ) : (
                <button
                  onClick={() => setShowTagInput(true)}
                  className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-text-secondary hover:bg-gray-200"
                >
                  + タグ
                </button>
              )}
            </div>
            <textarea
              ref={editorRef}
              value={editContent}
              onChange={(e) => {
                isEditingRef.current = true;
                setEditContent(e.target.value);
              }}
              placeholder="ノートを入力..."
              className="flex-1 resize-none p-3 text-base focus:outline-none"
            />
            <div className="px-3 py-2 border-t border-divider">
              <span className="text-xs text-text-secondary">
                {formatDate(editingNote.updated_at)}に更新
              </span>
            </div>
          </div>
        ) : (
          /* ノート一覧 */
          <div className="flex-1 flex flex-col overflow-hidden">
            <ProjectTagSwitch />

            {/* ノートタグフィルタ */}
            {noteTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-divider">
                <button
                  onClick={() => setNoteTagFilter(null)}
                  className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
                    noteTagFilter === null
                      ? "bg-terracotta text-white"
                      : "bg-gray-100 text-text-secondary hover:bg-gray-200"
                  }`}
                >
                  すべて
                </button>
                {noteTags.map(tag => (
                  <button
                    key={tag.id}
                    onClick={() => setNoteTagFilter(noteTagFilter === tag.id ? null : tag.id)}
                    className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
                      noteTagFilter === tag.id ? "text-white" : "hover:opacity-80"
                    }`}
                    style={{
                      backgroundColor: noteTagFilter === tag.id ? tag.color : `${tag.color}20`,
                      color: noteTagFilter === tag.id ? "white" : tag.color,
                    }}
                  >
                    {tag.name}
                  </button>
                ))}
              </div>
            )}

            {/* ヘッダー + 新規ボタン */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-divider">
              <span className="text-sm text-text-secondary">
                {filteredNotesForContext.length}件のノート
              </span>
              <button
                onClick={handleCreateNote}
                disabled={isCreatingNote}
                className="text-xs px-3 py-1 bg-terracotta text-white rounded-lg font-medium hover:bg-terracotta/90 disabled:opacity-50"
              >
                + 新規
              </button>
            </div>

            {/* ノートカード一覧 */}
            <div className="flex-1 overflow-auto">
              {filteredNotesForContext.length === 0 ? (
                <div className="p-4 text-center text-text-secondary text-sm">
                  ノートがありません
                </div>
              ) : (
                filteredNotesForContext.map((note) => (
                  <div
                    key={note.id}
                    onClick={() => handleEditNote(note.id)}
                    className="p-3 border-b border-divider cursor-pointer transition-colors hover:bg-gray-50"
                  >
                    <div className="flex items-start gap-2">
                      {note.pinned && (
                        <span className="text-terracotta text-xs flex-shrink-0">📌</span>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-text-primary truncate text-sm">
                          {getNoteTitle(note.content)}
                        </p>
                        <p className="text-xs text-text-secondary line-clamp-2 mt-0.5">
                          {getNotePreview(note.content) || "内容なし"}
                        </p>
                        {/* ノートタグバッジ */}
                        {note.tag_ids && note.tag_ids.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {note.tag_ids.map(tagId => {
                              const tag = noteTags.find(t => t.id === tagId);
                              if (!tag) return null;
                              return (
                                <span
                                  key={tagId}
                                  className="text-xs px-1.5 py-0.5 rounded"
                                  style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                                >
                                  {tag.name}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        <p className="text-xs text-text-secondary mt-0.5">
                          {formatDate(note.updated_at)}
                        </p>
                      </div>
                      <span className="text-text-secondary text-sm">›</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )
      )}

      {/* S09: やるかも詳細モーダル */}
      <TaskDetailModal<Todo>
        task={selectedTodoForDetail}
        editingTitle={editingTaskTitle}
        editingDueDate={editingTaskDueDate}
        editingNextStep={editingTaskNextStep}
        editingEstimate={editingTaskEstimate}
        onTitleChange={setEditingTaskTitle}
        onDueDateChange={setEditingTaskDueDate}
        onNextStepChange={setEditingTaskNextStep}
        onEstimateChange={setEditingTaskEstimate}
        onClose={handleCloseTodoDetail}
        onComplete={handleCompleteTodoFromDetail}
        onDelete={handleDeleteTodoFromDetail}
        onFocus={handleFocusTodo}
        projectTags={projectTags}
        swipe={{
          offset: getModalSwipeOffset(),
          startX: modalSwipeStartX,
          handleTouchStart: handleModalTouchStart,
          handleTouchMove: handleModalTouchMove,
          handleTouchEnd: handleModalTouchEnd,
        }}
      />
    </div>
  );
}

export default function MemoPage() {
  return (
    <Suspense fallback={
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    }>
      <MemoPageContent />
    </Suspense>
  );
}

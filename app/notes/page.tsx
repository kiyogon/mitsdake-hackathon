"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useToast } from "@/components/ui/Toast";

interface Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

// ノートのタイトル（1行目）を取得
function getNoteTitle(content: string): string {
  const firstLine = content.split("\n")[0]?.trim();
  if (!firstLine) return "新しいノート";
  return firstLine.length > 50 ? firstLine.slice(0, 50) + "..." : firstLine;
}

// ノートのプレビュー（2行目以降）を取得
function getNotePreview(content: string): string {
  const lines = content.split("\n");
  const preview = lines.slice(1).join(" ").trim();
  if (!preview) return "";
  return preview.length > 80 ? preview.slice(0, 80) + "..." : preview;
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

export default function NotesPage() {
  const { showToast } = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editContent, setEditContent] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  // showPinnedOnlyを削除（ピンフィルタ機能は不要）
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // ノート一覧取得
  const fetchNotes = useCallback(async () => {
    try {
      const res = await fetch("/api/notes");
      const data = await res.json();
      setNotes(data.notes || []);
    } catch (error) {
      console.error("Failed to fetch notes:", error);
    }
  }, []);

  // 初期データ取得
  useEffect(() => {
    const fetchData = async () => {
      await fetchNotes();
      setIsLoading(false);
    };
    fetchData();
  }, [fetchNotes]);

  // 選択中のノートが変更されたらエディタを更新
  useEffect(() => {
    const selectedNote = notes.find((n) => n.id === selectedNoteId);
    if (selectedNote) {
      setEditContent(selectedNote.content);
    }
  }, [selectedNoteId, notes]);

  // 新規ノート作成
  const handleCreateNote = async () => {
    if (isCreating) return;
    setIsCreating(true);

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "" }),
      });
      const data = await res.json();

      if (data.success && data.note) {
        setNotes((prev) => [data.note, ...prev]);
        setSelectedNoteId(data.note.id);
        setEditContent("");
        showToast("新しいノートを作成しました", "success");
        // エディタにフォーカス
        setTimeout(() => editorRef.current?.focus(), 100);
      }
    } catch (error) {
      console.error("Failed to create note:", error);
      showToast("ノートの作成に失敗しました", "warning");
    } finally {
      setIsCreating(false);
    }
  };

  // ノート保存（デバウンス）
  useEffect(() => {
    if (!selectedNoteId || isLoading) return;

    const timer = setTimeout(async () => {
      try {
        await fetch(`/api/notes/${selectedNoteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: editContent }),
        });
        // ローカルステートも更新
        setNotes((prev) =>
          prev.map((n) =>
            n.id === selectedNoteId
              ? { ...n, content: editContent, updated_at: new Date().toISOString() }
              : n
          )
        );
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [editContent, selectedNoteId, isLoading]);

  // ピン留めトグル
  const handleTogglePin = async (noteId: string, currentPinned: boolean) => {
    try {
      await fetch(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !currentPinned }),
      });
      // 一覧を再取得（ソート順が変わる可能性があるため）
      await fetchNotes();
      showToast(currentPinned ? "ピンを外しました" : "ピン留めしました", "success");
    } catch (error) {
      console.error("Failed to toggle pin:", error);
      showToast("ピン留めの変更に失敗しました", "warning");
    }
  };

  // ノート削除
  const handleDeleteNote = async (noteId: string) => {
    if (!confirm("このノートを削除しますか？")) return;

    try {
      await fetch(`/api/notes/${noteId}`, {
        method: "DELETE",
      });
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (selectedNoteId === noteId) {
        setSelectedNoteId(null);
        setEditContent("");
      }
      showToast("ノートを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete note:", error);
      showToast("ノートの削除に失敗しました", "warning");
    }
  };

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  const selectedNote = notes.find((n) => n.id === selectedNoteId);

  // フィルタ不要（全ノートを表示）
  const filteredNotes = notes;

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col lg:flex-row">
      {/* 左側: ノート一覧 */}
      <div className="lg:w-80 border-b lg:border-b-0 lg:border-r border-divider flex flex-col bg-white">
        {/* ヘッダー */}
        <div className="flex items-center gap-2 p-4 border-b border-divider">
          <h1 className="text-xl font-bold text-text-primary">ノート</h1>
          <div className="flex-1" />
          {/* ピン留め（選択時のみ表示） */}
          {selectedNote && (
            <button
              onClick={() => handleTogglePin(selectedNote.id, selectedNote.pinned)}
              className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                selectedNote.pinned
                  ? "bg-terracotta/20 text-terracotta"
                  : "text-text-secondary hover:bg-gray-100"
              }`}
              title={selectedNote.pinned ? "ピンを外す" : "ピン留め"}
            >
              📌
            </button>
          )}
          {/* 削除（選択時のみ表示） */}
          {selectedNote && (
            <button
              onClick={() => handleDeleteNote(selectedNote.id)}
              className="w-8 h-8 flex items-center justify-center rounded-full text-text-secondary hover:bg-red-100 hover:text-red-600 transition-colors text-xl font-bold"
              title="削除"
            >
              −
            </button>
          )}
          {/* 新規作成 */}
          <button
            onClick={handleCreateNote}
            disabled={isCreating}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-terracotta text-white hover:bg-terracotta/90 transition-colors disabled:opacity-50 text-lg"
            title="新規ノート"
          >
            +
          </button>
        </div>

        {/* ノートリスト */}
        <div className="flex-1 overflow-auto">
          {filteredNotes.length === 0 ? (
            <div className="p-4 text-center text-text-secondary">
              <p>ノートがありません</p>
              <button
                onClick={handleCreateNote}
                className="mt-2 text-terracotta hover:underline"
              >
                最初のノートを作成
              </button>
            </div>
          ) : (
            filteredNotes.map((note) => (
              <div
                key={note.id}
                onClick={() => setSelectedNoteId(note.id)}
                className={`p-3 border-b border-divider cursor-pointer transition-colors group ${
                  selectedNoteId === note.id
                    ? "bg-terracotta/10"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="flex items-start gap-2">
                  {/* ピン留めアイコン */}
                  {note.pinned && (
                    <span className="text-terracotta text-sm flex-shrink-0">
                      📌
                    </span>
                  )}
                  <div className="flex-1 min-w-0">
                    {/* タイトル（1行目）- 大きめのフォント */}
                    <p className="text-lg font-bold text-text-primary truncate">
                      {getNoteTitle(note.content)}
                    </p>
                    {/* プレビュー */}
                    <p className="text-sm text-text-secondary line-clamp-2 mt-0.5">
                      {getNotePreview(note.content) || "内容なし"}
                    </p>
                    {/* 更新日時 */}
                    <p className="text-xs text-text-secondary mt-1">
                      {formatDate(note.updated_at)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 右側: エディタ */}
      <div className="flex-1 flex flex-col bg-white">
        {selectedNote ? (
          <>
            {/* エディタ */}
            <div className="flex-1 overflow-auto p-4">
              <textarea
                ref={editorRef}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                placeholder="ノートを入力..."
                className="w-full h-full resize-none text-base focus:outline-none"
                style={{
                  minHeight: "100%",
                }}
              />
            </div>
            {/* 更新日時（フッター） */}
            <div className="px-4 py-2 border-t border-divider">
              <span className="text-xs text-text-secondary">
                {formatDate(selectedNote.updated_at)}に更新
              </span>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-text-secondary">
            <div className="text-center">
              <p>ノートを選択するか</p>
              <button
                onClick={handleCreateNote}
                className="mt-2 text-terracotta hover:underline"
              >
                新しいノートを作成
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

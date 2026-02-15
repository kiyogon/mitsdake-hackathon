"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/Toast";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useNotes, useProjectTags, useNoteTags, useCreateNoteTag } from "@/lib/hooks/use-queries-v2";
import { syncedFetch } from "@/lib/sync/synced-fetch";
import type { ProjectTag, NoteTag } from "@/types/database";

interface Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  project_tag_ids?: string[];
  tag_ids?: string[];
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

export default function NotesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { showConfirm, ConfirmDialogElement } = useConfirmDialog();

  // React Query hooks
  const { data: notes = [], isLoading } = useNotes();
  const { data: projectTags = [] } = useProjectTags();
  const { data: noteTags = [] } = useNoteTags();
  const createNoteTagMutation = useCreateNoteTag();

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  // 編集中かどうかを追跡（デバウンス保存の制御用）
  const isEditingRef = useRef(false);

  // タグフィルター状態
  const [filterProjectTagId, setFilterProjectTagId] = useState<string | null>(null);
  const [filterNoteTagId, setFilterNoteTagId] = useState<string | null>(null);

  // 選択中ノートのタグ編集状態
  const [editProjectTagId, setEditProjectTagId] = useState<string | null>(null);
  const [editTagIds, setEditTagIds] = useState<string[]>([]);
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [newTagName, setNewTagName] = useState("");

  // Invalidate queries (used for refetch after mutations)
  const fetchNotes = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['notes'] });
  }, [queryClient]);

  // ノート選択ハンドラー（useEffectでのstate同期を廃止し、イベントハンドラーで直接処理）
  const handleSelectNote = useCallback((noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (note) {
      setSelectedNoteId(noteId);
      setEditContent(note.content);
      setEditProjectTagId((note.project_tag_ids || [])[0] || null);
      setEditTagIds(note.tag_ids || []);
      setShowTagDropdown(false);
      isEditingRef.current = false;
    }
  }, [notes]);

  // 新規ノート作成（IDが必要なのでskipQueue）
  const handleCreateNote = async () => {
    if (isCreating) return;
    setIsCreating(true);

    try {
      const { response } = await syncedFetch("/api/v2/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "" }),
      }, { skipQueue: true });
      const data = await response!.json();

      if (data.success && data.data?.note) {
        fetchNotes();
        setSelectedNoteId(data.data.note.id);
        setEditContent("");
        setEditProjectTagId(null);
        setEditTagIds([]);
        showToast("新しいノートを作成しました", "success");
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
  // 編集中フラグがtrueのときだけ保存する（ノート選択時の誤保存を防ぐ）
  useEffect(() => {
    if (!selectedNoteId || isLoading || !isEditingRef.current) return;

    const timer = setTimeout(async () => {
      try {
        await syncedFetch(`/api/v2/notes/${selectedNoteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: editContent }),
        });
        fetchNotes();
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [editContent, selectedNoteId, isLoading, fetchNotes]);

  // ピン留めトグル
  const handleTogglePin = async (noteId: string, currentPinned: boolean) => {
    try {
      await syncedFetch(`/api/v2/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !currentPinned }),
      });
      fetchNotes();
      showToast(currentPinned ? "ピンを外しました" : "ピン留めしました", "success");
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
      await syncedFetch(`/api/v2/notes/${noteId}`, {
        method: "DELETE",
      });
      fetchNotes();
      if (selectedNoteId === noteId) {
        setSelectedNoteId(null);
        setEditContent("");
        setEditProjectTagId(null);
        setEditTagIds([]);
      }
      showToast("ノートを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete note:", error);
      showToast("ノートの削除に失敗しました", "warning");
    }
  };

  // 案件タグ変更
  const handleProjectTagChange = async (projectTagId: string | null) => {
    if (!selectedNoteId) return;
    setEditProjectTagId(projectTagId);
    try {
      await syncedFetch(`/api/v2/notes/${selectedNoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_tag_ids: projectTagId ? [projectTagId] : [] }),
      });
      fetchNotes();
    } catch (error) {
      console.error("Failed to update project tag:", error);
    }
  };

  // ノートタグ変更
  const handleTagToggle = async (tagId: string) => {
    if (!selectedNoteId) return;
    const newTagIds = editTagIds.includes(tagId)
      ? editTagIds.filter(id => id !== tagId)
      : [...editTagIds, tagId];
    setEditTagIds(newTagIds);
    try {
      await syncedFetch(`/api/v2/notes/${selectedNoteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_ids: newTagIds }),
      });
      fetchNotes();
    } catch (error) {
      console.error("Failed to update note tags:", error);
    }
  };

  // 新しいノートタグ作成
  const handleCreateNewTag = async () => {
    if (!newTagName.trim()) return;
    try {
      const result = await createNoteTagMutation.mutateAsync({ name: newTagName.trim() });
      if (result.note_tag && selectedNoteId) {
        const newTagId = result.note_tag.id;
        const newTagIds = [...editTagIds, newTagId];
        setEditTagIds(newTagIds);
        await syncedFetch(`/api/v2/notes/${selectedNoteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tag_ids: newTagIds }),
        });
        fetchNotes();
      }
      setNewTagName("");
      showToast("タグを作成しました", "success");
    } catch (error) {
      console.error("Failed to create tag:", error);
      showToast("タグの作成に失敗しました", "warning");
    }
  };

  // フィルタリング（Hook順序固定のため早期returnより前に配置）
  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      // 案件タグフィルター
      if (filterProjectTagId && !(note.project_tag_ids || []).includes(filterProjectTagId)) {
        return false;
      }
      // ノートタグフィルター
      if (filterNoteTagId && !(note.tag_ids || []).includes(filterNoteTagId)) {
        return false;
      }
      return true;
    });
  }, [notes, filterProjectTagId, filterNoteTagId]);

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  const selectedNote = notes.find((n) => n.id === selectedNoteId);

  // 選択中の案件タグ名
  const selectedProjectTag = projectTags.find(t => t.id === editProjectTagId);

  // 1ペイン: 詳細表示中かどうか
  const showDetail = selectedNoteId !== null;

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col">
      {ConfirmDialogElement}

      {/* ===== 1ペイン: ノート一覧 (詳細非表示時) ===== */}
      {!showDetail && (
      <div className="flex flex-col bg-white flex-1">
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

        {/* タグフィルター */}
        <div className="px-4 py-2 border-b border-divider flex flex-wrap gap-2">
          {/* 案件タグフィルター */}
          <select
            value={filterProjectTagId || ""}
            onChange={(e) => setFilterProjectTagId(e.target.value || null)}
            className="text-xs px-2 py-1 border border-gray-200 rounded bg-white"
          >
            <option value="">案件タグ</option>
            {projectTags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>

          {/* ノートタグフィルター */}
          <select
            value={filterNoteTagId || ""}
            onChange={(e) => setFilterNoteTagId(e.target.value || null)}
            className="text-xs px-2 py-1 border border-gray-200 rounded bg-white"
          >
            <option value="">ノートタグ</option>
            {noteTags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>

          {/* フィルタークリア */}
          {(filterProjectTagId || filterNoteTagId) && (
            <button
              onClick={() => {
                setFilterProjectTagId(null);
                setFilterNoteTagId(null);
              }}
              className="text-xs text-terracotta hover:underline"
            >
              クリア
            </button>
          )}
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
            filteredNotes.map((note) => {
              const noteProjectTag = projectTags.find(t => (note.project_tag_ids || []).includes(t.id));
              const noteNoteTags = noteTags.filter(t => (note.tag_ids || []).includes(t.id));
              return (
                <div
                  key={note.id}
                  onClick={() => handleSelectNote(note.id)}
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
                      {/* タグ表示 */}
                      {(noteProjectTag || noteNoteTags.length > 0) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {noteProjectTag && (
                            <span
                              className="text-xs px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: noteProjectTag.color + '20', color: noteProjectTag.color }}
                            >
                              {noteProjectTag.name}
                            </span>
                          )}
                          {noteNoteTags.map(tag => (
                            <span
                              key={tag.id}
                              className="text-xs px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: tag.color + '20', color: tag.color }}
                            >
                              {tag.name}
                            </span>
                          ))}
                        </div>
                      )}
                      {/* 更新日時 */}
                      <p className="text-xs text-text-secondary mt-1">
                        {formatDate(note.updated_at)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}

      {/* ===== 1ペイン: エディタ (詳細表示時) ===== */}
      {showDetail && (
      <div className="flex-1 flex flex-col bg-white">
        {selectedNote ? (
          <>
            {/* 戻るボタン + タグ編集エリア */}
            <div className="px-4 py-2 border-b border-divider">
              <div className="flex items-center gap-2 mb-2">
                <button
                  onClick={() => setSelectedNoteId(null)}
                  className="text-sm text-text-secondary hover:text-text-primary"
                >
                  ← 戻る
                </button>
                <h2 className="text-lg font-bold text-text-primary flex-1 truncate">
                  {getNoteTitle(selectedNote.content)}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                {/* 案件タグ選択 */}
                <select
                  value={editProjectTagId || ""}
                  onChange={(e) => handleProjectTagChange(e.target.value || null)}
                  className="text-sm px-2 py-1 border border-gray-200 rounded bg-white"
                >
                  <option value="">案件タグなし</option>
                  {projectTags.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </select>

                {/* ノートタグ（選択済み表示） */}
                {editTagIds.map(tagId => {
                  const tag = noteTags.find(t => t.id === tagId);
                  if (!tag) return null;
                  return (
                    <span
                      key={tag.id}
                      className="text-xs px-2 py-1 rounded flex items-center gap-1 cursor-pointer"
                      style={{ backgroundColor: tag.color + '20', color: tag.color }}
                      onClick={() => handleTagToggle(tag.id)}
                      title="クリックで解除"
                    >
                      {tag.name}
                      <span className="text-xs">x</span>
                    </span>
                  );
                })}

                {/* ノートタグ追加ボタン */}
                <div className="relative">
                  <button
                    onClick={() => setShowTagDropdown(!showTagDropdown)}
                    className="text-xs px-2 py-1 border border-dashed border-gray-300 rounded text-text-secondary hover:bg-gray-50"
                  >
                    + タグ
                  </button>

                  {/* タグ選択ドロップダウン */}
                  {showTagDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-gray-200 rounded shadow-lg z-10">
                      {/* 既存タグ */}
                      {noteTags.filter(t => !editTagIds.includes(t.id)).map(tag => (
                        <button
                          key={tag.id}
                          onClick={() => {
                            handleTagToggle(tag.id);
                            setShowTagDropdown(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-2"
                        >
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: tag.color }}
                          />
                          {tag.name}
                        </button>
                      ))}

                      {/* 新規タグ作成 */}
                      <div className="border-t border-gray-100 p-2">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={newTagName}
                            onChange={(e) => setNewTagName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCreateNewTag();
                              }
                            }}
                            placeholder="新しいタグ"
                            className="flex-1 text-xs px-2 py-1 border border-gray-200 rounded"
                          />
                          <button
                            onClick={handleCreateNewTag}
                            disabled={!newTagName.trim()}
                            className="text-xs px-2 py-1 bg-terracotta text-white rounded disabled:opacity-50"
                          >
                            追加
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* エディタ */}
            <div className="flex-1 overflow-auto p-4">
              <textarea
                ref={editorRef}
                value={editContent}
                onChange={(e) => {
                  isEditingRef.current = true;
                  setEditContent(e.target.value);
                }}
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
      )}
    </div>
  );
}

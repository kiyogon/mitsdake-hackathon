"use client";

import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useKnowledgePageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useAuth } from "@/lib/hooks/useAuth";
import { useKnowledge, useTags } from "@/lib/hooks/use-queries-v2";
import { syncedFetch } from "@/lib/sync/synced-fetch";

interface Tag {
  id: string;
  name: string;
}

interface KnowledgeItem {
  id: string;
  title: string;
  url?: string | null;
  stage: "trial" | "proved";
  tags: Tag[];
  created_at: string;
}

const stages = [
  { value: "all", label: "すべて" },
  { value: "trial", label: "お試し" },
  { value: "proved", label: "実証済み" },
];

export default function KnowledgePage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [stageFilter, setStageFilter] = useState("all");

  // React Query hooks (with staleTime caching)
  const { data: knowledgeData, isLoading: isKnowledgeLoading } = useKnowledge(stageFilter);
  const { data: tagsData, isLoading: isTagsLoading } = useTags();

  // Derived state from React Query
  const items = (knowledgeData || []) as KnowledgeItem[];
  const tags = tagsData || [];
  const isLoading = isKnowledgeLoading || isTagsLoading;

  const [showNewForm, setShowNewForm] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newTagName, setNewTagName] = useState("");

  // Invalidate queries (used for refetch after mutations)
  // await を除去してバックグラウンドで再フェッチ（UI即時更新）
  const fetchItems = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['knowledge'] });
  }, [queryClient]);

  const fetchTags = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['tags'] });
  }, [queryClient]);

  // Supabase Realtimeでデータ変更を購読（user_idでフィルタ）
  useKnowledgePageRealtime(fetchItems, user?.id);

  // デフォルトタグを初期化（skipQueue: IDが必要）
  const initDefaultTags = async () => {
    try {
      await syncedFetch("/api/tags", { method: "PUT" }, { skipQueue: true });
      fetchTags();
    } catch (error) {
      console.error("Failed to init tags:", error);
    }
  };

  // ナレッジを追加（skipQueue: IDが必要）
  const handleAddItem = async () => {
    if (!newTitle.trim()) {
      alert("タイトルを入力してください");
      return;
    }

    try {
      await syncedFetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          url: newUrl || null,
          stage: "trial",
        }),
      }, { skipQueue: true });
      setNewTitle("");
      setNewUrl("");
      setShowNewForm(false);
      fetchItems();
    } catch (error) {
      console.error("Failed to add knowledge:", error);
      alert("追加に失敗しました");
    }
  };

  // ナレッジを更新（ステージ昇格）
  const handlePromote = async (item: KnowledgeItem) => {
    try {
      await syncedFetch(`/api/knowledge/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "proved" }),
      });
      fetchItems();
    } catch (error) {
      console.error("Failed to promote knowledge:", error);
    }
  };

  // ナレッジを削除
  const handleDelete = async (id: string) => {
    if (!confirm("削除しますか？")) return;

    try {
      await syncedFetch(`/api/knowledge/${id}`, { method: "DELETE" });
      fetchItems();
    } catch (error) {
      console.error("Failed to delete knowledge:", error);
    }
  };

  // タグを追加（skipQueue: IDが必要）
  const handleAddTag = async () => {
    if (!newTagName.trim()) return;

    try {
      await syncedFetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newTagName }),
      }, { skipQueue: true });
      setNewTagName("");
      fetchTags();
    } catch (error) {
      console.error("Failed to add tag:", error);
    }
  };

  // タグを削除
  const handleDeleteTag = async (tagId: string) => {
    if (!confirm("このタグを削除しますか？")) return;

    try {
      await syncedFetch(`/api/tags?id=${tagId}`, { method: "DELETE" });
      fetchTags();
    } catch (error) {
      console.error("Failed to delete tag:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8">
      {/* ヘッダー + アクション + ステージフィルター */}
      <div className="flex items-center gap-4 mb-4 lg:mb-6 flex-wrap">
        <h1 className="text-xl lg:text-[28px] font-bold text-text-primary">ナレッジ</h1>
        <button
          onClick={() => setShowTagManager(true)}
          className="text-terracotta underline text-sm lg:text-base hover:opacity-80"
        >
          タグ管理
        </button>
        <button
          onClick={() => setShowNewForm(true)}
          className="text-terracotta underline text-sm lg:text-base hover:opacity-80"
        >
          ＋ 新規
        </button>
        <span className="text-text-secondary">|</span>
        <div className="flex gap-2 overflow-x-auto lg:overflow-visible">
          {stages.map((stage) => (
            <button
              key={stage.value}
              onClick={() => setStageFilter(stage.value)}
              className={`chip whitespace-nowrap ${
                stageFilter === stage.value
                  ? stage.value === "proved"
                    ? "bg-mustard text-white"
                    : "chip-active"
                  : "chip-default"
              }`}
            >
              {stage.label}
            </button>
          ))}
        </div>
      </div>

      {/* 新規追加フォーム */}
      {showNewForm && (
        <div className="mb-4 p-4 bg-cream rounded-lg border">
          <h2 className="font-bold mb-3">新規ナレッジ</h2>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="タイトル"
            className="w-full p-2 rounded border mb-2"
          />
          <input
            type="url"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="URL（任意）"
            className="w-full p-2 rounded border mb-3"
          />
          <div className="flex gap-2">
            <button
              onClick={handleAddItem}
              className="px-4 py-2 bg-terracotta text-white rounded text-sm"
            >
              追加
            </button>
            <button
              onClick={() => {
                setShowNewForm(false);
                setNewTitle("");
                setNewUrl("");
              }}
              className="px-4 py-2 bg-gray-200 rounded text-sm"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* タグ管理モーダル */}
      {showTagManager && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50">
          <div className="bg-white w-full max-w-lg rounded-t-xl p-4 max-h-[70vh] overflow-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold">タグ管理</h2>
              <button
                onClick={() => setShowTagManager(false)}
                className="text-text-secondary"
              >
                ✕
              </button>
            </div>

            {tags.length === 0 && (
              <button
                onClick={initDefaultTags}
                className="w-full py-2 mb-4 bg-terracotta text-white rounded text-sm"
              >
                デフォルトタグを追加
              </button>
            )}

            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="新しいタグ名"
                className="flex-1 p-2 rounded border"
              />
              <button
                onClick={handleAddTag}
                className="px-4 py-2 bg-terracotta text-white rounded text-sm"
              >
                追加
              </button>
            </div>

            <div className="space-y-2">
              {tags.map((tag) => (
                <div
                  key={tag.id}
                  className="flex justify-between items-center p-2 bg-gray-50 rounded"
                >
                  <span>{tag.name}</span>
                  <button
                    onClick={() => handleDeleteTag(tag.id)}
                    className="text-red-500 text-sm"
                  >
                    削除
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ナレッジリスト */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <p className="text-text-secondary text-sm text-center py-8">
            ナレッジはまだありません
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-white rounded-lg border shadow-sm"
            >
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    {item.stage === "proved" && (
                      <span className="badge-proved text-xs">実証済み</span>
                    )}
                    <h3 className="font-medium">{item.title}</h3>
                  </div>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-500 underline"
                    >
                      {item.url}
                    </a>
                  )}
                </div>
                <div className="flex gap-2">
                  {item.stage === "trial" && (
                    <button
                      onClick={() => handlePromote(item)}
                      className="text-xs px-2 py-1 bg-mustard text-white rounded"
                    >
                      昇格
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="text-xs px-2 py-1 bg-gray-200 rounded"
                  >
                    削除
                  </button>
                </div>
              </div>
              {item.tags.length > 0 && (
                <div className="flex gap-1 flex-wrap">
                  {item.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="text-xs px-2 py-0.5 bg-gray-100 rounded"
                    >
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

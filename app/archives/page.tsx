"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useArchives, useProjectTags } from "@/lib/hooks/use-queries-v2";
import { useToast } from "@/components/ui/Toast";

type ArchiveFilter = "all" | "completed" | "forgotten";

export default function ArchivesPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // React Query
  const { data: archives, isLoading } = useArchives();
  const { data: projectTags } = useProjectTags();

  // フィルタ・検索状態
  const [filter, setFilter] = useState<ArchiveFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // プロジェクトタグのマップ
  const projectTagMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    (projectTags || []).forEach((tag) => map.set(tag.id, { name: tag.name, color: tag.color }));
    return map;
  }, [projectTags]);

  // フィルタリング済みアーカイブ
  const filteredArchives = useMemo(() => {
    if (!archives) return [];

    return archives
      .filter((archive) => {
        // フィルタ
        if (filter !== "all") {
          if (filter === "completed" && archive.archive_reason !== "completed") return false;
          if (filter === "forgotten" && archive.archive_reason !== "forgotten") return false;
        }

        // 検索
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          const title = archive.title?.toLowerCase() || "";
          const nextStep = archive.next_step?.toLowerCase() || "";
          if (!title.includes(query) && !nextStep.includes(query)) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(b.archived_at).getTime() - new Date(a.archived_at).getTime());
  }, [archives, filter, searchQuery]);

  // 復元処理
  const handleRestore = async (archiveId: string) => {
    try {
      const res = await fetch(`/api/v2/archives/${archiveId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });

      if (!res.ok) throw new Error("復元に失敗しました");

      showToast("復元しました", "success");
      queryClient.invalidateQueries({ queryKey: ["archives"] });
      queryClient.invalidateQueries({ queryKey: ["todos"] });
    } catch (error) {
      console.error("Failed to restore:", error);
      showToast("復元に失敗しました", "warning");
    }
  };

  // 日付フォーマット
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("ja-JP", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-4">
      {/* ヘッダー */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => router.back()}
          className="text-text-secondary hover:text-text-primary"
        >
          ← 戻る
        </button>
        <h1 className="text-2xl font-bold text-text-primary">アーカイブ</h1>
      </div>

      {/* フィルタ・検索 */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {/* フィルタタブ */}
        <div className="flex gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`chip ${filter === "all" ? "chip-active" : "chip-default"}`}
          >
            All ({archives?.length || 0})
          </button>
          <button
            onClick={() => setFilter("completed")}
            className={`chip ${filter === "completed" ? "chip-active" : "chip-default"}`}
          >
            完了
          </button>
          <button
            onClick={() => setFilter("forgotten")}
            className={`chip ${filter === "forgotten" ? "chip-active" : "chip-default"}`}
          >
            忘れた
          </button>
        </div>

        {/* 検索 */}
        <div className="flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="検索..."
            className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
          />
        </div>
      </div>

      {/* アーカイブ一覧 */}
      {filteredArchives.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-text-secondary">アーカイブがありません</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredArchives.map((archive) => {
            const tag = archive.project_tag_id ? projectTagMap.get(archive.project_tag_id) : null;
            const isCompleted = archive.archive_reason === "completed";

            return (
              <div
                key={archive.id}
                className="card p-4"
              >
                <div className="flex items-start gap-3">
                  {/* バッジ */}
                  <span
                    className={`text-xs px-2 py-1 rounded-full flex-shrink-0 ${
                      isCompleted
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {isCompleted ? "完了" : "忘れた"}
                  </span>

                  {/* 内容 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {tag && (
                        <span
                          className="text-xs px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                        >
                          {tag.name}
                        </span>
                      )}
                      <p className="font-medium text-text-primary truncate">
                        {archive.title || "無題"}
                      </p>
                    </div>

                    {archive.next_step && (
                      <p className="text-sm text-terracotta mb-1">
                        → {archive.next_step}
                      </p>
                    )}

                    <p className="text-xs text-text-secondary">
                      {formatDate(archive.archived_at)}
                      {archive.previous_status && (
                        <span className="ml-2">
                          (元: {archive.previous_status === "active" ? "Today" : archive.previous_status === "waiting" ? "Waiting" : archive.previous_status})
                        </span>
                      )}
                    </p>
                  </div>

                  {/* 復元ボタン */}
                  <button
                    onClick={() => handleRestore(archive.id)}
                    className="text-sm px-3 py-1 bg-terracotta/10 text-terracotta rounded-lg hover:bg-terracotta/20"
                  >
                    復元
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

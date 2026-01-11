"use client";

import { useState, useEffect, useCallback } from "react";
import { useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useToast } from "@/components/ui/Toast";

interface SortingCandidate {
  id: string;
  kind: string;
  title: string;
  suggested_type: string;
  due_type: string;
  status: string;
}

export default function MemoPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<"sorted" | "unsorted">("unsorted");
  const [sortedText, setSortedText] = useState("");
  const [unsortedText, setUnsortedText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  // メモを取得
  const fetchMemo = useCallback(async () => {
    try {
      const res = await fetch("/api/memo");
      const data = await res.json();
      setSortedText(data.sorted || "");
      setUnsortedText(data.unsorted || "");
    } catch (error) {
      console.error("Failed to fetch memo:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMemo();
  }, [fetchMemo]);

  // Supabase Realtimeでデータ変更を購読
  useMemoPageRealtime(fetchMemo);

  // メモを保存（デバウンス）
  useEffect(() => {
    if (isLoading) return;

    const timer = setTimeout(async () => {
      try {
        await fetch("/api/memo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sorted: sortedText, unsorted: unsortedText }),
        });
      } catch (error) {
        console.error("Failed to save memo:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [sortedText, unsortedText, isLoading]);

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

      // Toast通知を表示
      showToast("メモを分類しました", "success");

      // ボタンの状態を更新
      setSortDone(true);

      if (data.candidates && data.candidates.length > 0) {
        setCandidates(data.candidates);
        setShowPreview(true);
      } else {
        showToast("整理対象の項目がありません", "info");
      }

      // 3秒後にボタンを元に戻す
      setTimeout(() => setSortDone(false), 3000);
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

      if (result.action === "task") {
        alert(`タスク「${candidate.title}」を追加しました`);
      } else if (result.action === "knowledge") {
        alert(`ナレッジ「${candidate.title}」を追加しました`);
      }

      // 候補リストから削除
      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));

      // 未整理メモから該当行を削除
      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim()
      );
      setUnsortedText(newLines.join("\n"));
    } catch (error) {
      console.error("Failed to apply candidate:", error);
      alert("適用に失敗しました");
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

  if (isLoading) {
    return (
      <div className="p-4 flex items-center justify-center h-[calc(100vh-56px)]">
        <p className="text-text-secondary">読み込み中...</p>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 h-[calc(100vh-56px)] flex flex-col">
      {/* ヘッダー */}
      <div className="flex justify-between items-center mb-4 lg:mb-6">
        <h1 className="text-2xl lg:text-[28px] font-bold text-text-primary">メモ</h1>
        <button
          onClick={handleSort}
          disabled={isSorting || sortDone || !unsortedText.trim()}
          className={`btn text-sm lg:text-base px-4 py-2 disabled:opacity-50 ${
            isSorting
              ? "bg-surface text-text-secondary"
              : sortDone
              ? "bg-olive text-white"
              : "bg-gradient-to-r from-terracotta to-mustard text-white"
          }`}
        >
          {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理提案"}
        </button>
      </div>

      {/* タブ */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setTab("unsorted")}
          className={`chip ${tab === "unsorted" ? "chip-active" : "chip-default"}`}
        >
          未整理
        </button>
        <button
          onClick={() => setTab("sorted")}
          className={`chip ${tab === "sorted" ? "chip-active" : "chip-default"}`}
        >
          整理済み
          {sortedText.trim() && (
            <span className="ml-1 text-xs opacity-70">
              ({sortedText.trim().split("\n").filter(line => line.trim()).length})
            </span>
          )}
        </button>
      </div>

      {/* 整理提案プレビュー */}
      {showPreview && candidates.length > 0 && (
        <div className="mb-4 p-4 bg-cream rounded-lg border border-terracotta/30">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-bold text-text-primary">整理提案</h2>
            <button
              onClick={() => setShowPreview(false)}
              className="text-text-secondary text-sm"
            >
              閉じる
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-auto">
            {candidates.map((candidate) => (
              <div
                key={candidate.id}
                className="flex items-center justify-between bg-white p-3 rounded border"
              >
                <div className="flex-1">
                  <span
                    className={`text-xs px-2 py-0.5 rounded mr-2 ${
                      candidate.suggested_type === "task"
                        ? "bg-terracotta/20 text-terracotta"
                        : "bg-mustard/20 text-mustard"
                    }`}
                  >
                    {candidate.suggested_type === "task" ? "タスク" : "ナレッジ"}
                  </span>
                  <span className="text-sm">{candidate.title}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleApply(candidate, candidate.suggested_type)}
                    className="text-xs px-2 py-1 bg-terracotta text-white rounded"
                  >
                    適用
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

      {/* コンテンツ */}
      {tab === "unsorted" ? (
        <textarea
          value={unsortedText}
          onChange={(e) => setUnsortedText(e.target.value)}
          placeholder="思いついたことを書き留めましょう..."
          className="flex-1 resize-none p-4 rounded border border-divider bg-white text-base focus:border-terracotta focus:outline-none"
        />
      ) : (
        <textarea
          value={sortedText}
          onChange={(e) => setSortedText(e.target.value)}
          placeholder="整理済みのメモ..."
          className="flex-1 resize-none p-4 rounded border border-divider bg-white text-base focus:border-terracotta focus:outline-none"
        />
      )}
    </div>
  );
}

"use client";

import { useState, useRef, useCallback } from "react";
import { ProjectTag } from "@/types/database";

export interface SwipeSortingCandidate {
  id: string;
  original_text?: string;
  kind: "todo" | "note" | string;
  title: string;
  suggested_due_date?: string | null;
  suggested_type?: string;
  suggested_status?: "today" | "waiting" | "someday";
  suggested_project_tag_id?: string | null;
  due_type?: string;
  status?: string;
  reason?: string;
}

interface SortingSwipeCardProps {
  candidates: SwipeSortingCandidate[];
  projectTags: ProjectTag[];
  onApprove: (candidate: SwipeSortingCandidate) => Promise<void>;
  onForget: (candidate: SwipeSortingCandidate) => Promise<void>;
  onBackToMemo: (candidate: SwipeSortingCandidate) => Promise<void>;
  onUndo: () => void;
  onComplete: () => void;
  canUndo: boolean;
}

export function SortingSwipeCard({
  candidates,
  projectTags,
  onApprove,
  onForget,
  onBackToMemo,
  onUndo,
  onComplete,
  canUndo,
}: SortingSwipeCardProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [swipeDirection, setSwipeDirection] = useState<"left" | "right" | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);

  const currentCandidate = candidates[currentIndex];
  const progress = candidates.length > 0 ? `${currentIndex + 1}/${candidates.length}` : "0/0";

  // タッチ/マウス開始
  const handleStart = useCallback((clientX: number) => {
    if (isProcessing) return;
    startX.current = clientX;
  }, [isProcessing]);

  // タッチ/マウス移動
  const handleMove = useCallback((clientX: number) => {
    if (startX.current === null || isProcessing) return;
    const diff = clientX - startX.current;
    setSwipeOffset(diff);

    if (diff > 50) {
      setSwipeDirection("right");
    } else if (diff < -50) {
      setSwipeDirection("left");
    } else {
      setSwipeDirection(null);
    }
  }, [isProcessing]);

  // タッチ/マウス終了
  const handleEnd = useCallback(async () => {
    if (startX.current === null || !currentCandidate || isProcessing) return;

    const threshold = 100;

    if (swipeOffset > threshold) {
      // 右スワイプ: 承認
      setIsProcessing(true);
      try {
        await onApprove(currentCandidate);
        setCurrentIndex((prev) => prev + 1);
      } finally {
        setIsProcessing(false);
      }
    } else if (swipeOffset < -threshold) {
      // 左スワイプ: 忘れる
      setIsProcessing(true);
      try {
        await onForget(currentCandidate);
        setCurrentIndex((prev) => prev + 1);
      } finally {
        setIsProcessing(false);
      }
    }

    // リセット
    startX.current = null;
    setSwipeOffset(0);
    setSwipeDirection(null);
  }, [swipeOffset, currentCandidate, onApprove, onForget, isProcessing]);

  // 雑メモに戻す
  const handleBackToMemo = useCallback(async () => {
    if (!currentCandidate || isProcessing) return;
    setIsProcessing(true);
    try {
      await onBackToMemo(currentCandidate);
      setCurrentIndex((prev) => prev + 1);
    } finally {
      setIsProcessing(false);
    }
  }, [currentCandidate, onBackToMemo, isProcessing]);

  // Undo
  const handleUndo = useCallback(() => {
    if (!canUndo || currentIndex === 0) return;
    onUndo();
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, [canUndo, currentIndex, onUndo]);

  // 全て完了
  if (currentIndex >= candidates.length) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        <div className="text-6xl mb-4">🎉</div>
        <h2 className="text-xl font-bold text-text-primary mb-2">仕分け完了！</h2>
        <p className="text-text-secondary mb-6">全ての候補を処理しました</p>
        <button
          onClick={onComplete}
          className="px-6 py-3 bg-terracotta text-white rounded-lg font-medium"
        >
          3つだけを更新
        </button>
      </div>
    );
  }

  if (!currentCandidate) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary">候補がありません</p>
      </div>
    );
  }

  const projectTag = currentCandidate.suggested_project_tag_id
    ? projectTags.find((t) => t.id === currentCandidate.suggested_project_tag_id)
    : null;

  // スワイプ時の背景色とラベル
  const getSwipeIndicator = () => {
    if (swipeDirection === "right") {
      return {
        bgClass: "bg-green-500/20",
        label: "承認",
        labelColor: "text-green-600",
      };
    }
    if (swipeDirection === "left") {
      return {
        bgClass: "bg-red-500/20",
        label: "忘れる",
        labelColor: "text-red-600",
      };
    }
    return null;
  };

  const indicator = getSwipeIndicator();

  return (
    <div className="flex flex-col h-full">
      {/* 進捗インジケーター */}
      <div className="flex justify-between items-center mb-4 px-4">
        <span className="text-sm text-text-secondary">
          {progress}
        </span>
        <div className="flex gap-2">
          <button
            onClick={handleUndo}
            disabled={!canUndo || currentIndex === 0}
            className="text-sm text-dusty disabled:opacity-50"
          >
            ← 戻す
          </button>
        </div>
      </div>

      {/* プログレスバー */}
      <div className="w-full h-1 bg-gray-200 rounded mb-6 mx-4" style={{ width: 'calc(100% - 32px)' }}>
        <div
          className="h-full bg-terracotta rounded transition-all"
          style={{ width: `${((currentIndex) / candidates.length) * 100}%` }}
        />
      </div>

      {/* カードエリア */}
      <div className="flex-1 relative overflow-hidden px-4">
        {/* スワイプインジケーター背景 */}
        {indicator && (
          <div className={`absolute inset-0 ${indicator.bgClass} flex items-center justify-center transition-opacity`}>
            <span className={`text-4xl font-bold ${indicator.labelColor}`}>
              {indicator.label}
            </span>
          </div>
        )}

        {/* カード */}
        <div
          ref={cardRef}
          className="absolute inset-4 bg-white rounded-2xl shadow-lg p-6 cursor-grab active:cursor-grabbing transition-transform"
          style={{
            transform: `translateX(${swipeOffset}px) rotate(${swipeOffset * 0.02}deg)`,
            transition: startX.current ? "none" : "transform 0.3s ease-out",
          }}
          onTouchStart={(e) => handleStart(e.touches[0].clientX)}
          onTouchMove={(e) => handleMove(e.touches[0].clientX)}
          onTouchEnd={handleEnd}
          onMouseDown={(e) => handleStart(e.clientX)}
          onMouseMove={(e) => e.buttons === 1 && handleMove(e.clientX)}
          onMouseUp={handleEnd}
          onMouseLeave={handleEnd}
        >
          {/* 種別バッジ */}
          <div className="flex items-center gap-2 mb-4">
            <span
              className={`text-sm px-3 py-1 rounded-full ${
                currentCandidate.kind === "todo"
                  ? "bg-terracotta/20 text-terracotta"
                  : "bg-mustard/20 text-mustard"
              }`}
            >
              {currentCandidate.kind === "todo" ? "やるかも" : "ナレッジ"}
            </span>
            {currentCandidate.suggested_status && (
              <span className="text-sm px-3 py-1 rounded-full bg-gray-100 text-gray-600">
                {currentCandidate.suggested_status === "today"
                  ? "Today"
                  : currentCandidate.suggested_status === "waiting"
                  ? "Waiting"
                  : "Someday"}
              </span>
            )}
            {projectTag && (
              <span
                className="text-sm px-3 py-1 rounded-full"
                style={{ backgroundColor: `${projectTag.color}20`, color: projectTag.color }}
              >
                {projectTag.name}
              </span>
            )}
          </div>

          {/* タイトル */}
          <h3 className="text-2xl font-bold text-text-primary mb-4 line-clamp-3">
            {currentCandidate.title}
          </h3>

          {/* 理由 */}
          {currentCandidate.reason && (
            <p className="text-sm text-dusty mb-4">
              💡 {currentCandidate.reason}
            </p>
          )}

          {/* 元テキスト */}
          <div className="mt-auto">
            <p className="text-xs text-text-secondary mb-1">元のメモ:</p>
            <p className="text-sm text-text-secondary line-clamp-2 italic">
              "{currentCandidate.original_text}"
            </p>
          </div>
        </div>
      </div>

      {/* 操作ボタン */}
      <div className="flex justify-center gap-4 p-4">
        <button
          onClick={handleBackToMemo}
          disabled={isProcessing}
          className="px-4 py-2 text-sm text-text-secondary border border-divider rounded-lg disabled:opacity-50"
        >
          雑メモに戻す
        </button>
      </div>

      {/* スワイプヒント */}
      <p className="text-xs text-text-secondary text-center pb-4">
        ← 左:忘れる / 右:承認 →
      </p>
    </div>
  );
}

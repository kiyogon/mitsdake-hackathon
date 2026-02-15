"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { ProjectTag } from "@/types/database";
import { computeDueType, computeDueDate, getDueLabel, DueType } from "@/lib/utils/due-date";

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
  priority_score?: number | null;
  score_breakdown?: Record<string, number> | null;
  next_step?: string | null;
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
  const [flyOutDirection, setFlyOutDirection] = useState<"left" | "right" | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);

  // T11-02: 候補のインライン編集状態
  const [editedTitles, setEditedTitles] = useState<Record<string, string>>({});
  const [editedDueDates, setEditedDueDates] = useState<Record<string, string>>({});
  const [editedProjectTagIds, setEditedProjectTagIds] = useState<Record<string, string | null>>({});

  const currentCandidate = candidates[currentIndex];
  const progress = candidates.length > 0 ? `${currentIndex + 1}/${candidates.length}` : "0/0";

  const advanceToNext = useCallback(() => {
    const nextIndex = currentIndex + 1;
    if (nextIndex >= candidates.length) {
      onComplete();
      return;
    }
    setCurrentIndex(nextIndex);
  }, [currentIndex, candidates.length, onComplete]);

  // 編集値の取得（編集されていなければ候補の元値を使う）
  const getCurrentTitle = () => {
    if (!currentCandidate) return "";
    return editedTitles[currentCandidate.id] ?? currentCandidate.title;
  };
  const getCurrentDueDate = () => {
    if (!currentCandidate) return "";
    return editedDueDates[currentCandidate.id] ?? currentCandidate.suggested_due_date ?? "";
  };
  const getCurrentProjectTagId = () => {
    if (!currentCandidate) return null;
    if (currentCandidate.id in editedProjectTagIds) return editedProjectTagIds[currentCandidate.id];
    return currentCandidate.suggested_project_tag_id ?? null;
  };

  // 承認時に編集値を候補に反映
  const getEditedCandidate = (): SwipeSortingCandidate => {
    if (!currentCandidate) return currentCandidate;
    return {
      ...currentCandidate,
      title: getCurrentTitle(),
      suggested_due_date: getCurrentDueDate() || null,
      suggested_project_tag_id: getCurrentProjectTagId(),
    };
  };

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

  // タッチ/マウス終了（T11-04: fly-outアニメーション付き）
  const handleEnd = useCallback(async () => {
    if (startX.current === null || !currentCandidate || isProcessing) return;

    const threshold = 100;

    if (swipeOffset > threshold) {
      // 右スワイプ: fly-out → 承認
      setFlyOutDirection("right");
      setIsProcessing(true);
      await new Promise(r => setTimeout(r, 300)); // fly-outアニメーション待ち
      try {
        await onApprove(getEditedCandidate());
        advanceToNext();
      } finally {
        setIsProcessing(false);
        setFlyOutDirection(null);
      }
    } else if (swipeOffset < -threshold) {
      // 左スワイプ: fly-out → 忘れる
      setFlyOutDirection("left");
      setIsProcessing(true);
      await new Promise(r => setTimeout(r, 300));
      try {
        await onForget(currentCandidate);
        advanceToNext();
      } finally {
        setIsProcessing(false);
        setFlyOutDirection(null);
      }
    }

    // リセット
    startX.current = null;
    setSwipeOffset(0);
    setSwipeDirection(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipeOffset, currentCandidate, onApprove, onForget, isProcessing, editedTitles, editedDueDates, editedProjectTagIds, advanceToNext]);

  // 雑メモに戻す
  const handleBackToMemo = useCallback(async () => {
    if (!currentCandidate || isProcessing) return;
    setIsProcessing(true);
    try {
      await onBackToMemo(currentCandidate);
      advanceToNext();
    } finally {
      setIsProcessing(false);
    }
  }, [currentCandidate, onBackToMemo, isProcessing, advanceToNext]);

  // Undo（T11-04: 処理中は操作禁止）
  const handleUndo = useCallback(() => {
    if (!canUndo || currentIndex === 0 || isProcessing) return;
    onUndo();
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, [canUndo, currentIndex, onUndo, isProcessing]);

  // 候補配列が空に切り替わったときの保険
  useEffect(() => {
    if (candidates.length === 0 && currentIndex > 0) {
      onComplete();
    }
  }, [candidates.length, currentIndex, onComplete]);

  // 全て完了
  if (currentIndex >= candidates.length) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        <h2 className="text-xl font-bold text-text-primary mb-2">仕分け完了</h2>
        <p className="text-text-secondary">画面を閉じています...</p>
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

  const currentProjectTagId = getCurrentProjectTagId();
  const projectTag = currentProjectTagId
    ? projectTags.find((t) => t.id === currentProjectTagId)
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
      {/* ヘッダー: 仕分けモード + 進捗 */}
      <div className="flex justify-between items-center px-4 pt-2 pb-1">
        <span className="text-sm font-medium text-text-primary">仕分けモード</span>
        <span className="text-sm text-text-secondary">{progress}</span>
      </div>

      {/* プログレスバー */}
      <div className="h-1 bg-gray-200 rounded mx-4 mb-2">
        <div
          className="h-full bg-terracotta rounded transition-all"
          style={{ width: `${((currentIndex) / candidates.length) * 100}%` }}
        />
      </div>

      {/* Undo ボタン */}
      <div className="flex justify-end px-4 mb-1">
        <button
          onClick={handleUndo}
          disabled={!canUndo || currentIndex === 0}
          className="text-sm text-dusty disabled:opacity-30"
        >
          ← 取消
        </button>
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

        {/* カード（T11-04: fly-out + 待機ヒントアニメーション） */}
        <div
          ref={cardRef}
          className={`absolute inset-2 bg-white rounded-2xl shadow-lg p-5 cursor-grab active:cursor-grabbing overflow-y-auto ${
            flyOutDirection === "right" ? "animate-fly-out-right" :
            flyOutDirection === "left" ? "animate-fly-out-left" :
            !startX.current && swipeOffset === 0 && !isProcessing ? "animate-swipe-hint" : ""
          }`}
          style={flyOutDirection ? undefined : {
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
          <div className="flex items-center gap-2 mb-3">
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full ${
                currentCandidate.kind === "todo"
                  ? "bg-terracotta/20 text-terracotta"
                  : "bg-mustard/20 text-mustard"
              }`}
            >
              {currentCandidate.kind === "todo" ? "やるかも" : "ナレッジ"}
            </span>
            {currentCandidate.suggested_status && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {currentCandidate.suggested_status === "today"
                  ? "Today"
                  : currentCandidate.suggested_status === "waiting"
                  ? "Waiting"
                  : "Someday"}
              </span>
            )}
          </div>

          {/* タイトル編集 */}
          <div className="mb-3">
            <label className="text-xs text-text-secondary mb-1 block">タイトル</label>
            <input
              type="text"
              value={getCurrentTitle()}
              onChange={(e) => {
                setEditedTitles(prev => ({ ...prev, [currentCandidate.id]: e.target.value }));
              }}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="w-full text-lg font-bold text-text-primary bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-terracotta"
            />
          </div>

          {/* 案件タグ選択 */}
          <div className="mb-3">
            <label className="text-xs text-text-secondary mb-1 block">案件タグ</label>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setEditedProjectTagIds(prev => ({ ...prev, [currentCandidate.id]: null }))}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
                  !currentProjectTagId
                    ? "bg-gray-500 text-white"
                    : "bg-gray-100 text-text-secondary hover:bg-gray-200"
                }`}
              >
                なし
              </button>
              {projectTags.map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => setEditedProjectTagIds(prev => ({ ...prev, [currentCandidate.id]: tag.id }))}
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
                    currentProjectTagId === tag.id ? "text-white" : "hover:opacity-80"
                  }`}
                  style={{
                    backgroundColor: currentProjectTagId === tag.id ? tag.color : `${tag.color}20`,
                    color: currentProjectTagId === tag.id ? "white" : tag.color,
                  }}
                >
                  {tag.name}
                </button>
              ))}
            </div>
          </div>

          {/* T12-09: 期限4択チップ */}
          <div className="mb-3">
            <label className="text-xs text-text-secondary mb-1 block">期限</label>
            <div className="flex flex-wrap gap-1.5">
              {(["today", "tomorrow", "week", "someday"] as DueType[]).map((dt) => {
                const currentDue = getCurrentDueDate();
                const currentType = currentDue ? computeDueType(currentDue) : "someday";
                const isActive = currentType === dt || (dt === "someday" && !currentDue);
                return (
                  <button
                    key={dt}
                    onClick={() => {
                      const newDate = computeDueDate(dt);
                      setEditedDueDates(prev => ({ ...prev, [currentCandidate.id]: newDate || "" }));
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
                      isActive
                        ? "bg-terracotta text-white"
                        : "bg-gray-100 text-text-secondary hover:bg-gray-200"
                    }`}
                  >
                    {getDueLabel(dt)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 理由 */}
          {currentCandidate.reason && (
            <p className="text-xs text-dusty mb-3">
              {currentCandidate.reason}
            </p>
          )}

          {/* 元テキスト */}
          <div>
            <p className="text-xs text-text-secondary mb-0.5">元のメモ:</p>
            <p className="text-xs text-text-secondary line-clamp-2 italic">
              &quot;{currentCandidate.original_text}&quot;
            </p>
          </div>
        </div>
      </div>

      {/* 操作ボタン: 忘れる / 雑メモに戻す / 承認 */}
      <div className="flex justify-center gap-3 px-4 pt-2">
        <button
          onClick={async () => {
            if (!currentCandidate || isProcessing) return;
            setIsProcessing(true);
            try {
              await onForget(currentCandidate);
              advanceToNext();
            } finally {
              setIsProcessing(false);
              setSwipeOffset(0);
              setSwipeDirection(null);
            }
          }}
          disabled={isProcessing}
          className="flex-1 py-2.5 text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg disabled:opacity-50 hover:bg-red-100 transition-colors"
        >
          忘れる
        </button>
        <button
          onClick={handleBackToMemo}
          disabled={isProcessing}
          className="px-3 py-2.5 text-sm text-text-secondary border border-divider rounded-lg disabled:opacity-50 hover:bg-gray-50 transition-colors"
        >
          雑メモに戻す
        </button>
        <button
          onClick={async () => {
            if (!currentCandidate || isProcessing) return;
            setIsProcessing(true);
            try {
              await onApprove(getEditedCandidate());
              advanceToNext();
            } finally {
              setIsProcessing(false);
              setSwipeOffset(0);
              setSwipeDirection(null);
            }
          }}
          disabled={isProcessing}
          className="flex-1 py-2.5 text-sm font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg disabled:opacity-50 hover:bg-green-100 transition-colors"
        >
          承認
        </button>
      </div>

      {/* スワイプヒント */}
      <p className="text-xs text-text-secondary text-center py-2">
        ← スワイプでも操作できます →
      </p>
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useFocusContext } from "./FocusContext";

/**
 * 集中モード用のTodoインターフェース
 */
interface FocusTodo {
  id: string;
  title: string;
  next_step: string | null;
  estimate_min: number | null;
  due_date?: string | null;
}

interface FocusModeProps {
  task: FocusTodo;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (todoId: string) => Promise<void>;
  onForget?: (todoId: string) => Promise<void>;
  onWaiting?: (todoId: string, elapsedSeconds: number) => Promise<void>;
  onRefresh?: () => void;
}

const SWIPE_THRESHOLD = 30;

export function FocusMode({
  task,
  isOpen,
  onClose,
  onComplete,
  onForget,
  onWaiting,
  onRefresh,
}: FocusModeProps) {
  const { minimize, getElapsedSeconds, elapsedSeconds: contextElapsed } = useFocusContext();

  const [isRunning, setIsRunning] = useState(true);
  const [pauseCount, setPauseCount] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // スワイプ状態
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const swipeStartX = useRef<number | null>(null);
  const swipeCurrentX = useRef<number | null>(null);
  const activePointerId = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // T11-03: タイマー表示ルール
  // estimate_min > 0: カウントダウン / 未設定または0: 経過時間カウントアップ
  const hasEstimate = !!(task.estimate_min && task.estimate_min > 0);
  const estimateSeconds = hasEstimate ? task.estimate_min! * 60 : 0;
  const displaySeconds = hasEstimate
    ? estimateSeconds - contextElapsed  // カウントダウン
    : contextElapsed;                    // カウントアップ
  const isOvertime = hasEstimate && displaySeconds < 0;

  // 初期化
  useEffect(() => {
    if (isOpen) {
      setIsRunning(true);
      setPauseCount(0);
      setIsExpanded(false);
      setSwipeOffset(0);
    }
  }, [isOpen]);

  // 一時停止ハンドラー
  const handlePause = () => {
    if (isRunning) {
      setPauseCount((prev) => prev + 1);
    }
    setIsRunning(!isRunning);
  };

  const formatTime = useCallback((seconds: number) => {
    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = absSeconds % 60;
    const sign = seconds < 0 ? "-" : "";
    return `${sign}${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }, []);

  // スワイプハンドラ
  const resetSwipeState = useCallback(() => {
    swipeStartX.current = null;
    swipeCurrentX.current = null;
    activePointerId.current = null;
    setSwipeOffset(0);
    setIsSwiping(false);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (isCompleting || isProcessing) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    activePointerId.current = e.pointerId;
    swipeStartX.current = e.clientX;
    swipeCurrentX.current = e.clientX;
    setIsSwiping(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }, [isCompleting, isProcessing]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartX.current === null) return;
    if (activePointerId.current !== e.pointerId) return;
    swipeCurrentX.current = e.clientX;
    setSwipeOffset(swipeCurrentX.current - swipeStartX.current);
  }, []);

  const handlePointerUpOrCancel = useCallback(async (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    if (swipeStartX.current === null) return;
    if (isCompleting || isProcessing) {
      resetSwipeState();
      return;
    }

    const diff = (swipeCurrentX.current ?? swipeStartX.current) - swipeStartX.current;

    if (diff > SWIPE_THRESHOLD) {
      // スワイプ成立後は即座に閉じ、処理は裏で継続（体感停止を防止）
      resetSwipeState();
      onClose();
      void (async () => {
        try {
          await onComplete(task.id);
          onRefresh?.();
        } catch (error) {
          console.error("Failed to complete:", error);
        }
      })();
      return;
    } else if (diff < -SWIPE_THRESHOLD && onForget) {
      resetSwipeState();
      onClose();
      void (async () => {
        try {
          await onForget(task.id);
          onRefresh?.();
        } catch (error) {
          console.error("Failed to forget:", error);
        }
      })();
      return;
    }

    resetSwipeState();
  }, [task.id, onComplete, onForget, onRefresh, onClose, isCompleting, isProcessing, resetSwipeState]);

  // 保留ボタン: APIを呼ばず集中モードを閉じるだけ（plan12: 1.1）
  const handleHold = () => {
    onClose();
  };

  // 待ちボタン: 経過時間を保存し status=waiting
  const handleWaiting = async () => {
    if (!onWaiting) return;
    setIsProcessing(true);
    try {
      const elapsed = getElapsedSeconds();
      await onWaiting(task.id, elapsed);
      onRefresh?.();
      onClose();
    } catch (error) {
      console.error("Failed to set task to waiting:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  // 最小化ボタン
  const handleMinimize = () => {
    minimize();
  };

  if (!isOpen) return null;

  // スワイプ方向判定
  const swipeDirection =
    swipeOffset > SWIPE_THRESHOLD ? "right" :
    swipeOffset < -SWIPE_THRESHOLD ? "left" : "none";

  return (
    // T11-03: max-w-md mx-auto で他画面と同じコンテナ制約
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      <div className="flex-1 flex flex-col max-w-[430px] mx-auto w-full">
        {/* ヘッダー - 最小化ボタン（−） */}
        <div className="flex justify-start p-4">
          <button
            onClick={handleMinimize}
            className="text-text-secondary hover:text-text-primary text-3xl font-light leading-none w-10 h-10 flex items-center justify-center"
            aria-label="最小化"
          >
            −
          </button>
        </div>

        {/* スワイプ可能エリア */}
        <div
          ref={contentRef}
          className="flex-1 flex flex-col overflow-y-auto select-none relative"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          style={{ touchAction: "none" }}
        >
          {/* スワイプ方向インジケーター（背景色変化） */}
          {swipeDirection === "right" && (
            <div className="absolute inset-0 bg-green-500/10 pointer-events-none z-0 transition-opacity" />
          )}
          {swipeDirection === "left" && (
            <div className="absolute inset-0 bg-red-500/10 pointer-events-none z-0 transition-opacity" />
          )}

          {/* メインコンテンツ（T11-04: fly-outアニメーション対応） */}
          <div
            className="flex-1 flex flex-col px-6 relative z-10"
            style={{
              transform: `translateX(${swipeOffset}px)`,
              transition: isSwiping ? 'none' : 'transform 0.3s ease-out',
              opacity: Math.max(0.4, 1 - Math.abs(swipeOffset) / 250),
            }}
          >
            {/* やるかもタイトル */}
            <h2 className="text-lg text-text-secondary text-center mb-2 mt-2">
              {task.title}
            </h2>

            {/* これだけやれ */}
            <h1 className="text-2xl font-bold text-terracotta text-center mb-6">
              これだけやれ
            </h1>

            {/* 次の一手 + 左右矢印（同じ高さ帯） */}
            <div className="flex-1 flex items-center justify-center relative mb-6">
              {/* T13-10: 左矢印: タップで忘れる */}
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (isCompleting || isProcessing || !onForget) return;
                  onClose();
                  void (async () => {
                    try {
                      await onForget(task.id);
                      onRefresh?.();
                    } catch (error) {
                      console.error("Failed to forget:", error);
                    }
                  })();
                }}
                disabled={isCompleting || isProcessing || !onForget}
                className={`absolute left-0 flex flex-col items-center transition-all duration-200 disabled:opacity-30 ${
                  swipeDirection === "left"
                    ? "text-red-500 scale-125"
                    : "text-text-secondary/60 active:text-red-500 active:scale-110"
                }`}
              >
                <span className="text-5xl font-bold leading-none">&larr;</span>
                <span className={`text-sm mt-1 font-bold ${
                  swipeDirection === "left" ? "text-red-500" : "text-text-secondary/80"
                }`}>
                  忘れる
                </span>
              </button>

              {/* 次の一手テキスト */}
              <p className="text-3xl font-bold text-text-primary text-center leading-relaxed px-16">
                {task.next_step || task.title}
              </p>

              {/* T13-10: 右矢印: タップでできた */}
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (isCompleting || isProcessing) return;
                  onClose();
                  void (async () => {
                    try {
                      await onComplete(task.id);
                      onRefresh?.();
                    } catch (error) {
                      console.error("Failed to complete:", error);
                    }
                  })();
                }}
                disabled={isCompleting || isProcessing}
                className={`absolute right-0 flex flex-col items-center transition-all duration-200 disabled:opacity-30 ${
                  swipeDirection === "right"
                    ? "text-green-500 scale-125"
                    : "text-text-secondary/60 active:text-green-500 active:scale-110"
                }`}
              >
                <span className="text-5xl font-bold leading-none">&rarr;</span>
                <span className={`text-sm mt-1 font-bold ${
                  swipeDirection === "right" ? "text-green-500" : "text-text-secondary/80"
                }`}>
                  できた
                </span>
              </button>
            </div>

            {/* タイマー */}
            <div className="text-center mb-6">
              <div
                className={`text-5xl font-mono font-bold mb-1 ${
                  isOvertime ? "text-red-500" : "text-text-primary"
                }`}
              >
                {formatTime(displaySeconds)}
              </div>
              {/* T11-03: カウントダウン/カウントアップのラベル */}
              <p className="text-xs text-text-secondary mb-3">
                {hasEstimate
                  ? (isOvertime ? "超過中" : "残り時間")
                  : "経過時間"
                }
              </p>
              <button
                onClick={(e) => { e.stopPropagation(); handlePause(); }}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-colors ${
                  isRunning
                    ? "bg-surface text-text-secondary hover:bg-gray-200"
                    : "bg-terracotta text-white hover:bg-terracotta/90"
                }`}
              >
                {isRunning ? "一時停止" : "再開"}
              </button>
              {pauseCount > 0 && (
                <p className="text-xs text-text-secondary mt-2">
                  一時停止: {pauseCount}回
                </p>
              )}
            </div>

            {/* メタ情報 */}
            <div className="space-y-2 text-sm text-text-secondary mb-6 text-center">
              {hasEstimate && (
                <p>予想時間: {task.estimate_min}分</p>
              )}
              {task.due_date && (
                <p>期限: {task.due_date}</p>
              )}
            </div>
          </div>

          {/* スワイプ閾値ヒント */}
          <p className="text-xs text-text-secondary/50 text-center pb-2">
            ← スワイプで忘れる / できた →
          </p>
        </div>

        {/* 下部ボタン: 保留 / 待ち */}
        <div className="flex gap-3 p-6 pb-8">
          <button
            onClick={handleHold}
            disabled={isCompleting || isProcessing}
            className="flex-1 btn bg-surface text-text-primary py-4 text-lg font-medium disabled:opacity-50"
          >
            保留
          </button>
          {onWaiting && (
            <button
              onClick={handleWaiting}
              disabled={isCompleting || isProcessing}
              className="flex-1 btn bg-dusty text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              {isProcessing ? "処理中..." : "待ち"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback } from "react";
import { Task, CompletedNextStep } from "@/types/database";

interface FocusModeProps {
  task: Task;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (taskId: string) => Promise<void>;
  onWaiting?: (taskId: string) => Promise<void>;
  onRefresh?: () => void;
}

export function FocusMode({
  task,
  isOpen,
  onClose,
  onComplete,
  onWaiting,
  onRefresh,
}: FocusModeProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [pauseCount, setPauseCount] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isSettingWaiting, setIsSettingWaiting] = useState(false);
  // Phase 3追加: 経過時間追跡
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // Phase 3追加: 「できた」押下後オプション表示
  const [showDoneOptions, setShowDoneOptions] = useState(false);
  const [isGeneratingNextStep, setIsGeneratingNextStep] = useState(false);
  // completed_next_stepsを取得
  const completedSteps = (task.completed_next_steps as CompletedNextStep[] | null) || [];

  // タイマー初期化
  useEffect(() => {
    if (isOpen && task.estimate_min) {
      setRemainingSeconds(task.estimate_min * 60);
      setIsRunning(true);
      setPauseCount(0);
      setIsExpanded(false);
      // Phase 3追加
      setElapsedSeconds(0);
      setShowDoneOptions(false);
    }
  }, [isOpen, task.estimate_min]);

  // 一時停止ハンドラー
  const handlePause = () => {
    if (isRunning) {
      setPauseCount((prev) => prev + 1);
    }
    setIsRunning(!isRunning);
  };

  // カウントダウンタイマー + 経過時間追跡
  useEffect(() => {
    if (!isOpen || !isRunning) return;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => prev - 1);
      // Phase 3追加: 経過時間を記録
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, isRunning]);

  const formatTime = useCallback((seconds: number) => {
    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = absSeconds % 60;
    const sign = seconds < 0 ? "-" : "";
    return `${sign}${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }, []);

  const getDueLabel = (dueType: string) => {
    switch (dueType) {
      case "overdue":
        return "期限超過";
      case "today":
        return "今日";
      case "tomorrow":
        return "明日";
      case "week":
        return "今週";
      case "someday":
        return "いつか";
      default:
        return "";
    }
  };

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      await onComplete(task.id);
      onClose();
    } catch (error) {
      console.error("Failed to complete task:", error);
    } finally {
      setIsCompleting(false);
    }
  };

  const handleWaiting = async () => {
    if (!onWaiting) return;
    setIsSettingWaiting(true);
    try {
      await onWaiting(task.id);
      onClose();
    } catch (error) {
      console.error("Failed to set task to waiting:", error);
    } finally {
      setIsSettingWaiting(false);
    }
  };

  // Phase 3追加: 保留ボタンハンドラ（経過時間を保存）
  const handleHold = async () => {
    if (elapsedSeconds > 0) {
      try {
        await fetch(`/api/v2/todos/${task.id}/hold`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ elapsed_seconds: elapsedSeconds }),
        });
      } catch (error) {
        console.error('Failed to save elapsed time:', error);
      }
    }
    onClose();
  };

  // Phase 3追加: 「できた」ボタンで選択肢を表示
  const handleDone = () => {
    setShowDoneOptions(true);
  };

  // Phase 3追加: 「次の一手を続ける」ハンドラ
  const handleContinueNextStep = async () => {
    setIsGeneratingNextStep(true);
    try {
      const res = await fetch('/api/internal/generate-next-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: task.id }),
      });
      const data = await res.json();
      if (data.next_step) {
        // 次の一手が更新されたので画面をリセット
        setShowDoneOptions(false);
        setRemainingSeconds((task.estimate_min || 25) * 60);
        setElapsedSeconds(0);
        onRefresh?.();
      }
    } catch (error) {
      console.error('Failed to generate next step:', error);
    } finally {
      setIsGeneratingNextStep(false);
    }
  };

  // Phase 3追加: 「3つだけに戻る」ハンドラ
  const handleBackToDaily = async () => {
    await fetch('/api/internal/calc-today-focus', { method: 'POST' });
    onRefresh?.();
    onClose();
  };

  if (!isOpen) return null;

  const isOvertime = remainingSeconds < 0;

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* ヘッダー - 閉じるボタン */}
      <div className="flex justify-start p-4">
        <button
          onClick={onClose}
          className="text-text-secondary hover:text-text-primary text-2xl"
          aria-label="閉じる"
        >
          ×
        </button>
      </div>

      {/* メインコンテンツ */}
      <div className="flex-1 flex flex-col px-6 overflow-y-auto">
        {/* これだけやれ */}
        <h1 className="text-2xl font-bold text-terracotta text-center mb-8">
          これだけやれ
        </h1>

        {/* 次の一手（最大表示） */}
        <div className="flex-1 flex items-center justify-center mb-8">
          <p className="text-3xl font-bold text-text-primary text-center leading-relaxed">
            {task.next_step || task.title}
          </p>
        </div>

        {/* タイマー */}
        <div className="text-center mb-6">
          <div
            className={`text-5xl font-mono font-bold mb-4 ${
              isOvertime ? "text-red-500" : "text-text-primary"
            }`}
          >
            {formatTime(remainingSeconds)}
          </div>
          <button
            onClick={handlePause}
            className={`px-6 py-2 rounded-full text-sm font-medium transition-colors ${
              isRunning
                ? "bg-surface text-text-secondary hover:bg-gray-200"
                : "bg-terracotta text-white hover:bg-terracotta/90"
            }`}
          >
            {isRunning ? "⏸ 一時停止" : "▶ 再開"}
          </button>
          {pauseCount > 0 && (
            <p className="text-xs text-text-secondary mt-2">
              一時停止: {pauseCount}回
            </p>
          )}
        </div>

        {/* メタ情報 */}
        <div className="space-y-2 text-sm text-text-secondary mb-6">
          {task.estimate_min && (
            <p>予想時間: {task.estimate_min}分</p>
          )}
          <p>〆切: {getDueLabel(task.due_type)}</p>
          {task.completion_criteria && (
            <p>完了条件: {task.completion_criteria}</p>
          )}
        </div>

        {/* 実施済みの次の一手（アコーディオン） */}
        {completedSteps.length > 0 && (
          <div className="mb-4">
            <button
              onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
              className="w-full flex items-center justify-between py-2 text-sm text-olive hover:text-olive/80"
            >
              <span className="font-medium">
                実施済み ({completedSteps.length}件)
              </span>
              <span className={`transform transition-transform ${isHistoryExpanded ? "rotate-180" : ""}`}>
                ▼
              </span>
            </button>
            {isHistoryExpanded && (
              <div className="mt-2 p-4 bg-olive/10 rounded-lg">
                <ul className="space-y-2">
                  {completedSteps.map((step, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm text-text-secondary">
                      <span className="text-olive">✓</span>
                      <span>{step.step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* タスク名（アコーディオン） */}
        <div className="mb-8">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="w-full flex items-center justify-between py-2 text-sm text-text-secondary hover:text-text-primary"
          >
            <span className="font-medium">{task.title}</span>
            <span className={`transform transition-transform ${isExpanded ? "rotate-180" : ""}`}>
              ▼
            </span>
          </button>
          {isExpanded && (
            <div className="mt-2 p-4 bg-surface rounded-lg">
              <p className="text-sm text-text-secondary">
                カテゴリ: {task.category}
              </p>
              {task.completion_criteria && (
                <p className="text-sm text-text-secondary mt-2">
                  完了条件: {task.completion_criteria}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 下部ボタン - Phase 3更新 */}
      <div className="flex flex-col gap-3 p-6 pb-8">
        {showDoneOptions ? (
          /* できた後の選択肢 */
          <>
            <button
              onClick={handleContinueNextStep}
              disabled={isGeneratingNextStep}
              className="btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              {isGeneratingNextStep ? "生成中..." : "次の一手を続ける"}
            </button>
            <button
              onClick={handleBackToDaily}
              className="btn bg-olive text-white py-4 text-lg font-medium"
            >
              3つだけに戻る
            </button>
          </>
        ) : (
          /* 通常の操作ボタン */
          <div className="flex gap-3">
            <button
              onClick={handleHold}
              disabled={isCompleting || isSettingWaiting}
              className="flex-1 btn bg-surface text-text-primary py-4 text-lg font-medium disabled:opacity-50"
            >
              保留
            </button>
            {onWaiting && (
              <button
                onClick={handleWaiting}
                disabled={isCompleting || isSettingWaiting}
                className="flex-1 btn bg-dusty text-white py-4 text-lg font-medium disabled:opacity-50"
              >
                {isSettingWaiting ? "処理中..." : "待ち"}
              </button>
            )}
            <button
              onClick={handleDone}
              disabled={isCompleting || isSettingWaiting}
              className="flex-1 btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              できた
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

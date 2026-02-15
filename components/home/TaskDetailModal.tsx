/**
 * TaskDetailModal - やるかも詳細モーダル (S09)
 * Phase 35: app/page.tsx から分離
 * D-14: スコア表示 + レーダーチャートポップアップ追加
 * Plan9-Step6: S09仕様に準拠 - 見積もり追加、3ボタンフッター、案件タグ表示
 */
"use client";

import { useState } from "react";
import { RadarChartPopup, computeRadarAxes } from "@/components/home/RadarChartPopup";
import { computeDueType, computeDueDate, getDueLabel, DueType } from "@/lib/utils/due-date";

/**
 * TaskDetailModalが必要とする最小限のTask型
 */
export interface TaskDetailTask {
  id: string;
  title: string;
  due_type?: string;
  next_step: string | null;
  estimate_min?: number | null;
  status: string;
  priority_score?: number | null;
  project_tag_id?: string | null;
  score_breakdown?: { due: number; impact: number; urgency: number; ease: number; project_priority: number; independence: number } | null;
}

interface ProjectTag {
  id: string;
  name: string;
  color: string;
}

interface TaskDetailModalProps<T extends TaskDetailTask> {
  /** 表示するタスク（nullで非表示） */
  task: T | null;
  /** 編集中のタイトル */
  editingTitle: string;
  /** 編集中の期限日 */
  editingDueDate: string;
  /** 編集中の次の一手 */
  editingNextStep: string;
  /** 編集中の見積もり（分） */
  editingEstimate?: string;
  /** 編集中の案件タグID */
  editingProjectTagId?: string | null;
  /** タイトル変更ハンドラ */
  onTitleChange: (value: string) => void;
  /** 期限日変更ハンドラ */
  onDueDateChange: (value: string) => void;
  /** 次の一手変更ハンドラ */
  onNextStepChange: (value: string) => void;
  /** 見積もり変更ハンドラ */
  onEstimateChange?: (value: string) => void;
  /** 案件タグ変更ハンドラ */
  onProjectTagChange?: (value: string | null) => void;
  /** 閉じるハンドラ */
  onClose: () => void;
  /** 完了ハンドラ */
  onComplete: () => void;
  /** 削除（忘れる）ハンドラ */
  onDelete: () => void;
  /** 集中するハンドラ */
  onFocus: (task: T) => void;
  /** 案件タグ一覧 */
  projectTags?: ProjectTag[];
  /** スワイプ状態 */
  swipe: {
    offset: number;
    startX: number | null;
    handleTouchStart: (e: React.TouchEvent) => void;
    handleTouchMove: (e: React.TouchEvent) => void;
    handleTouchEnd: () => void;
  };
}

// ステータス表示ラベル
function getStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case "active":
      return { label: "未着手", className: "bg-terracotta/20 text-terracotta" };
    case "waiting":
      return { label: "待ち", className: "bg-mustard/20 text-mustard" };
    default:
      return { label: status, className: "bg-gray-100 text-gray-500" };
  }
}

export function TaskDetailModal<T extends TaskDetailTask>({
  task,
  editingTitle,
  editingDueDate,
  editingNextStep,
  editingEstimate,
  editingProjectTagId,
  onTitleChange,
  onDueDateChange,
  onNextStepChange,
  onEstimateChange,
  onProjectTagChange,
  onClose,
  onComplete,
  onDelete,
  onFocus,
  projectTags,
  swipe,
}: TaskDetailModalProps<T>) {
  const [showRadar, setShowRadar] = useState(false);

  if (!task) return null;

  const score = task.priority_score ?? 0;
  const statusInfo = getStatusLabel(task.status);
  const currentTagId = editingProjectTagId !== undefined ? editingProjectTagId : task.project_tag_id;
  const projectTag = projectTags?.find(t => t.id === currentTagId);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-lg p-5 max-w-md w-full mx-4 shadow-xl relative overflow-hidden"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={swipe.handleTouchStart}
          onTouchMove={swipe.handleTouchMove}
          onTouchEnd={swipe.handleTouchEnd}
          style={{
            transform: `translateX(${swipe.offset}px)`,
            transition: swipe.startX ? "none" : "transform 0.3s ease-out",
          }}
        >
          {/* スワイプ背景インジケーター */}
          {swipe.offset > 50 && (
            <div className="absolute inset-y-0 left-0 w-20 bg-green-500/20 flex items-center justify-center">
              <span className="text-green-600 font-bold">完了</span>
            </div>
          )}
          {swipe.offset < -50 && (
            <div className="absolute inset-y-0 right-0 w-20 bg-red-500/20 flex items-center justify-center">
              <span className="text-red-600 font-bold">忘れる</span>
            </div>
          )}

          {/* ヘッダー: やるかも編集 + × */}
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-base font-bold text-text-primary">やるかも編集</h3>
            <button
              onClick={onClose}
              className="text-text-secondary hover:text-text-primary text-lg"
            >
              ✕
            </button>
          </div>

          {/* メタ行: 案件タグ + ステータス + ★スコア */}
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            {projectTag && (
              <span
                className="text-xs px-2 py-0.5 rounded"
                style={{ backgroundColor: `${projectTag.color}20`, color: projectTag.color }}
              >
                {projectTag.name}
              </span>
            )}
            <span className={`text-xs px-2 py-0.5 rounded ${statusInfo.className}`}>
              {statusInfo.label}
            </span>
            <button
              onClick={() => setShowRadar(true)}
              className="text-xs font-bold underline decoration-dotted cursor-pointer hover:opacity-80 ml-auto"
              style={{ color: "#D4A84B" }}
            >
              ★{score}pt
            </button>
          </div>

          {/* タイトル */}
          <div className="mb-3">
            <label className="block text-xs text-text-secondary mb-1">タイトル</label>
            <input
              type="text"
              value={editingTitle}
              onChange={(e) => onTitleChange(e.target.value)}
              className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
            />
          </div>

          {/* T12-09: 期限4択チップ */}
          <div className="mb-3">
            <label className="block text-xs text-text-secondary mb-1">期限</label>
            <div className="flex flex-wrap gap-1.5">
              {(["today", "tomorrow", "week", "someday"] as DueType[]).map((dt) => {
                const currentType = editingDueDate ? computeDueType(editingDueDate) : "someday";
                const isActive = currentType === dt || (dt === "someday" && !editingDueDate);
                return (
                  <button
                    key={dt}
                    onClick={() => onDueDateChange(computeDueDate(dt) || "")}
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

          {/* 次の一手 */}
          <div className="mb-3">
            <label className="block text-xs text-text-secondary mb-1">次の一手</label>
            <textarea
              value={editingNextStep}
              onChange={(e) => onNextStepChange(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none resize-none text-sm"
            />
          </div>

          {/* 見積もり */}
          {onEstimateChange !== undefined && (
            <div className="mb-4">
              <label className="block text-xs text-text-secondary mb-1">見積もり（分）</label>
              <input
                type="number"
                value={editingEstimate ?? ""}
                onChange={(e) => onEstimateChange(e.target.value)}
                placeholder="例: 30"
                min="0"
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
              />
            </div>
          )}

          {/* 案件タグ */}
          {onProjectTagChange !== undefined && projectTags && projectTags.length > 0 && (
            <div className="mb-4">
              <label className="block text-xs text-text-secondary mb-1">案件タグ</label>
              <select
                value={currentTagId || ""}
                onChange={(e) => onProjectTagChange(e.target.value || null)}
                className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm bg-white"
              >
                <option value="">なし</option>
                {projectTags.map(tag => (
                  <option key={tag.id} value={tag.id}>{tag.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* S09: 3ボタンフッター（集中する / 完了 / 削除） */}
          <div className="flex gap-2">
            <button
              onClick={() => {
                onClose();
                onFocus(task);
              }}
              className="flex-1 py-2.5 bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white rounded-lg font-medium text-sm hover:opacity-90 transition-all"
            >
              集中する
            </button>
            <button
              onClick={onComplete}
              className="flex-1 py-2.5 bg-terracotta text-white rounded-lg font-medium text-sm hover:bg-terracotta/90"
            >
              完了
            </button>
            <button
              onClick={onDelete}
              className="flex-1 py-2.5 bg-gray-100 text-red-600 rounded-lg font-medium text-sm hover:bg-red-100"
            >
              削除
            </button>
          </div>
        </div>
      </div>

      {/* レーダーチャートポップアップ */}
      {showRadar && (
        <RadarChartPopup
          score={score}
          axes={computeRadarAxes(task)}
          onClose={() => setShowRadar(false)}
        />
      )}
    </>
  );
}

/**
 * UpdateDailyFocusDialog - 3つだけを更新しますか？ダイアログ
 */
interface UpdateDailyFocusDialogProps {
  isOpen: boolean;
  isUpdating: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function UpdateDailyFocusDialog({
  isOpen,
  isUpdating,
  onCancel,
  onConfirm,
}: UpdateDailyFocusDialogProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg p-6 max-w-sm mx-4 shadow-xl">
        <h3 className="text-lg font-bold text-text-primary mb-4">
          3つだけを更新しますか？
        </h3>
        <p className="text-sm text-text-secondary mb-6">
          やることが追加されました。AIで「3つだけ」を再選定しますか？
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isUpdating}
            className="flex-1 px-4 py-3 bg-surface text-text-primary rounded-lg font-medium disabled:opacity-50"
          >
            キャンセル
          </button>
          <button
            onClick={onConfirm}
            disabled={isUpdating}
            className="flex-1 px-4 py-3 bg-terracotta text-white rounded-lg font-medium disabled:opacity-50"
          >
            {isUpdating ? "更新中..." : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}

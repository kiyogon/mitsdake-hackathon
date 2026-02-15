/**
 * FocusCard - 今日の3つのタスクカード
 * Phase 35: app/page.tsx から分離
 * D-14: スコア表示 + レーダーチャートポップアップ追加
 */
"use client";

import { useState } from "react";
import { ProjectTag } from "@/types/database";
import { RadarChartPopup, computeRadarAxes } from "@/components/home/RadarChartPopup";
import { getDueLabel } from "@/lib/utils/due-date";

/**
 * FocusCardが必要とする最小限のTask型
 */
export interface FocusCardTask {
  id: string;
  title: string;
  due_type: string;
  next_step: string | null;
  estimate_min?: number | null;
  last_touched_at?: string | null;
  reason?: string | null;
  priority_score?: number | null;
  project_tag_id?: string | null;
  status?: string;
  score_breakdown?: { due: number; impact: number; urgency: number; ease: number; project_priority: number; independence: number } | null;
}

interface FocusCardProps<T extends FocusCardTask> {
  task: T | null;
  position: number;
  onFocusClick: (task: T) => void;
  onCardClick: (task: T) => void;
  projectTag?: ProjectTag | null;
}

/**
 * 期限タイプからCSSクラスを取得
 */
function getDueClass(dueType: string): string {
  switch (dueType) {
    case "overdue":
      return "due-badge due-overdue";
    case "today":
      return "due-badge due-today";
    default:
      return "due-badge due-default";
  }
}


/**
 * タスクの根拠を生成（ルールベース）
 */
function generateReason(task: FocusCardTask): string | null {
  // 既にreasonがあれば使用
  if (task.reason) return task.reason;

  // ルールベースで生成
  if (task.due_type === "overdue") return "期限を過ぎています";
  if (task.due_type === "today") return "今日が期限です";
  if (task.due_type === "tomorrow") return "明日が期限です";

  // 放置日数チェック
  if (task.last_touched_at) {
    const lastTouched = new Date(task.last_touched_at);
    const now = new Date();
    const daysSince = Math.floor(
      (now.getTime() - lastTouched.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysSince >= 14) return `${daysSince}日間触れていません`;
  }

  // 見積もり時間
  if (task.estimate_min && task.estimate_min <= 15)
    return `${task.estimate_min}分で終わります`;

  return null;
}

export function FocusCard<T extends FocusCardTask>({
  task,
  position: _position,
  onFocusClick,
  onCardClick,
  projectTag,
}: FocusCardProps<T>) {
  const [showRadar, setShowRadar] = useState(false);

  if (!task) {
    return (
      <div className="card p-2 flex items-center justify-center h-16 border-2 border-dashed border-divider">
        <p className="text-text-secondary text-xs">未設定</p>
      </div>
    );
  }

  const reason = generateReason(task);
  const score = task.priority_score ?? 0;

  return (
    <>
      <div
        className="card p-2 cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={() => onCardClick(task)}
      >
        <div className="flex justify-between items-start gap-2">
          <div className="flex-1 min-w-0">
            {/* タグバッジ + タスク名 */}
            <div className="flex items-center gap-2 mb-1">
              {projectTag && (
                <span
                  className="text-xs px-1.5 py-0.5 rounded flex-shrink-0"
                  style={{
                    backgroundColor: `${projectTag.color}20`,
                    color: projectTag.color,
                  }}
                >
                  {projectTag.name}
                </span>
              )}
              <p className="text-sm text-text-secondary line-clamp-1 flex-1">
                {task.title}
              </p>
            </div>

            {/* 次の一手 */}
            <p className="text-xs text-terracotta font-medium mb-0.5">
              次の一手
            </p>
            <p className="text-base font-medium text-terracotta mb-1 line-clamp-2">
              {task.next_step || task.title}
            </p>

            {/* メタ情報 + スコア */}
            <div className="flex gap-2 items-center text-xs flex-wrap">
              {task.estimate_min && (
                <span className="text-text-secondary">{task.estimate_min}分</span>
              )}
              <span className={getDueClass(task.due_type)}>
                {getDueLabel(task.due_type)}
              </span>
              {/* スコア表示（タップでレーダー） */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowRadar(true);
                }}
                className="font-bold underline decoration-dotted cursor-pointer hover:opacity-80"
                style={{ color: "#D4A84B" }}
              >
                ★{score}pt
              </button>
            </div>

            {/* 根拠 */}
            {reason && (
              <p className="text-xs text-dusty mt-1 line-clamp-1">💡 {reason}</p>
            )}
          </div>

          {/* 集中するボタン */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onFocusClick(task);
            }}
            className="bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white text-xs px-2 py-1.5 rounded-xl font-medium flex-shrink-0 hover:opacity-90 transition-all text-center leading-tight"
          >
            集中
            <br />
            する
          </button>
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

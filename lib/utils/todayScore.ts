/**
 * 今日スコア計算ロジック (REQ-002)
 *
 * score = 1.2*urgency + 1.0*impact + 0.8*staleness - 0.6*effort - 1.5*blocked
 *
 * Features (0-1 scale):
 * - urgency: clamp((24h - time_remaining) / 24h, 0, 1)
 * - impact: TaskScore.impact_score / 5
 * - staleness: min(days_since_touched / 14, 1)
 * - effort: min(estimated_minutes / 90, 1)
 * - blocked: 1 if status=waiting else 0
 *
 * Guardrails:
 * - At least 1 task due within 24h (if exists)
 * - If total estimate > 180min, prioritize tasks ≤ 60min
 */

import { Task } from "@/types/database";
import { clamp, hoursUntilDue, daysSinceTouched, nowTokyo } from "./date";

// スコア計算の重み係数
const WEIGHTS = {
  urgency: 1.2,
  impact: 1.0,
  staleness: 0.8,
  effort: -0.6,
  blocked: -1.5,
} as const;

// 閾値定数
const THRESHOLDS = {
  urgencyHours: 24,
  stalenessDays: 14,
  effortMinutes: 90,
  maxDailyMinutes: 180,
  shortTaskMinutes: 60,
} as const;

/**
 * タスクのスコア計算に必要な情報
 */
export interface TaskWithScore {
  task: Task;
  impactScore?: number; // TaskScore.impact_score (1-5)
}

/**
 * 計算されたスコア情報
 */
export interface ScoredTask {
  task: Task;
  score: number;
  features: {
    urgency: number;
    impact: number;
    staleness: number;
    effort: number;
    blocked: number;
  };
}

/**
 * 緊急度スコアを計算 (0-1)
 * 期限が近いほど高い
 */
export function calcUrgency(
  dueAt: string | Date | null | undefined,
  now: Date = nowTokyo()
): number {
  const hoursRemaining = hoursUntilDue(dueAt, now);

  // 期限なしの場合は中程度の緊急度
  if (hoursRemaining === null) return 0.3;

  // (24h - remaining) / 24h をクランプ
  // 残り24時間 → 0, 残り0時間 → 1, 期限切れ → 1
  const rawUrgency =
    (THRESHOLDS.urgencyHours - hoursRemaining) / THRESHOLDS.urgencyHours;
  return clamp(rawUrgency, 0, 1);
}

/**
 * インパクトスコアを計算 (0-1)
 */
export function calcImpact(impactScore: number | undefined): number {
  // TaskScore がない場合はデフォルト値（中程度）
  if (impactScore === undefined) return 0.5;
  return clamp(impactScore / 5, 0, 1);
}

/**
 * 放置度スコアを計算 (0-1)
 * 長く放置されているほど高い
 */
export function calcStaleness(
  lastTouchedAt: string | Date | null | undefined,
  now: Date = nowTokyo()
): number {
  const days = daysSinceTouched(lastTouchedAt, now);
  return Math.min(days / THRESHOLDS.stalenessDays, 1);
}

/**
 * 工数スコアを計算 (0-1)
 * 時間がかかるほど高い（減点対象）
 */
export function calcEffort(estimateMin: number | null | undefined): number {
  if (!estimateMin || estimateMin <= 0) return 0.3; // デフォルト
  return Math.min(estimateMin / THRESHOLDS.effortMinutes, 1);
}

/**
 * ブロック状態を計算 (0 or 1)
 */
export function calcBlocked(status: string): number {
  return status === "waiting" ? 1 : 0;
}

/**
 * 単一タスクのスコアを計算
 */
export function calcTaskScore(
  input: TaskWithScore,
  now: Date = nowTokyo()
): ScoredTask {
  const { task, impactScore } = input;

  const features = {
    urgency: calcUrgency(task.due_at, now),
    impact: calcImpact(impactScore),
    staleness: calcStaleness(task.last_touched_at, now),
    effort: calcEffort(task.estimate_min),
    blocked: calcBlocked(task.status),
  };

  const score =
    WEIGHTS.urgency * features.urgency +
    WEIGHTS.impact * features.impact +
    WEIGHTS.staleness * features.staleness +
    WEIGHTS.effort * features.effort +
    WEIGHTS.blocked * features.blocked;

  return { task, score, features };
}

/**
 * 今やる3つを選択
 *
 * Guardrails:
 * 1. 24時間以内に期限のタスクが存在すれば、少なくとも1つ含める
 * 2. 合計見積もりが180分を超える場合、60分以下のタスクを優先
 */
export function selectTodayTasks(
  tasks: TaskWithScore[],
  now: Date = nowTokyo()
): ScoredTask[] {
  // アクティブなタスクのみ対象
  const activeTasks = tasks.filter(
    (t) => t.task.status === "active" || t.task.status === "someday"
  );

  if (activeTasks.length === 0) return [];

  // 全タスクのスコアを計算
  const scoredTasks = activeTasks.map((t) => calcTaskScore(t, now));

  // スコア降順でソート
  scoredTasks.sort((a, b) => b.score - a.score);

  // Guardrail 1: 24時間以内に期限のタスクを確認
  const urgentTasks = scoredTasks.filter((st) => {
    const hours = hoursUntilDue(st.task.due_at, now);
    return hours !== null && hours >= 0 && hours <= 24;
  });

  // Guardrail 2: 短いタスクを優先する必要があるか判定
  const totalEstimate = scoredTasks
    .slice(0, 3)
    .reduce((sum, st) => sum + (st.task.estimate_min || 30), 0);

  const needShortTasks = totalEstimate > THRESHOLDS.maxDailyMinutes;

  // 選択結果
  const selected: ScoredTask[] = [];
  const usedIds = new Set<string>();

  // Guardrail 1: 緊急タスクを最初に1つ追加
  if (urgentTasks.length > 0 && !usedIds.has(urgentTasks[0].task.id)) {
    selected.push(urgentTasks[0]);
    usedIds.add(urgentTasks[0].task.id);
  }

  // 残りのタスクを選択
  const candidates = needShortTasks
    ? scoredTasks.filter(
        (st) =>
          !usedIds.has(st.task.id) &&
          (st.task.estimate_min || 30) <= THRESHOLDS.shortTaskMinutes
      )
    : scoredTasks.filter((st) => !usedIds.has(st.task.id));

  // 短いタスクがない場合は全タスクから選択
  const finalCandidates =
    needShortTasks && candidates.length === 0
      ? scoredTasks.filter((st) => !usedIds.has(st.task.id))
      : candidates;

  for (const st of finalCandidates) {
    if (selected.length >= 3) break;
    if (!usedIds.has(st.task.id)) {
      selected.push(st);
      usedIds.add(st.task.id);
    }
  }

  return selected;
}

/**
 * スコア計算の係数を取得（テスト用）
 */
export function getWeights() {
  return { ...WEIGHTS };
}

/**
 * 閾値を取得（テスト用）
 */
export function getThresholds() {
  return { ...THRESHOLDS };
}

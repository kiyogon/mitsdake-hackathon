import { describe, it, expect } from "vitest";
import {
  calcUrgency,
  calcImpact,
  calcStaleness,
  calcEffort,
  calcBlocked,
  calcTaskScore,
  selectTodayTasks,
  getWeights,
  getThresholds,
  type TaskWithScore,
} from "@/lib/utils/todayScore";
import { Task } from "@/types/database";

// テスト用タスクファクトリ
function createTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    user_id: "user-1",
    title: "Test Task",
    status: "active",
    category: "inbox",
    due_type: "none",
    due_at: null,
    estimate_min: null,
    next_step: null,
    completion_criteria: null,
    completed_next_steps: [],
    last_touched_at: null,
    completed_at: null,
    priority_score: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("todayScore", () => {
  const baseDate = new Date("2026-01-15T12:00:00Z");

  describe("calcUrgency", () => {
    it("should return 0.3 for no due date", () => {
      expect(calcUrgency(null, baseDate)).toBe(0.3);
    });

    it("should return 1 for overdue tasks", () => {
      const dueAt = "2026-01-14T12:00:00Z"; // 24時間前
      expect(calcUrgency(dueAt, baseDate)).toBe(1);
    });

    it("should return 0 for tasks due in 24+ hours", () => {
      const dueAt = "2026-01-16T12:00:00Z"; // 24時間後
      expect(calcUrgency(dueAt, baseDate)).toBe(0);
    });

    it("should return 0.5 for tasks due in 12 hours", () => {
      const dueAt = "2026-01-16T00:00:00Z"; // 12時間後
      expect(calcUrgency(dueAt, baseDate)).toBe(0.5);
    });

    it("should return ~0.75 for tasks due in 6 hours", () => {
      const dueAt = "2026-01-15T18:00:00Z"; // 6時間後
      expect(calcUrgency(dueAt, baseDate)).toBeCloseTo(0.75, 2);
    });
  });

  describe("calcImpact", () => {
    it("should return 0.5 for undefined impact score", () => {
      expect(calcImpact(undefined)).toBe(0.5);
    });

    it("should return 0.2 for impact score 1", () => {
      expect(calcImpact(1)).toBe(0.2);
    });

    it("should return 1.0 for impact score 5", () => {
      expect(calcImpact(5)).toBe(1.0);
    });

    it("should return 0.6 for impact score 3", () => {
      expect(calcImpact(3)).toBe(0.6);
    });

    it("should clamp values above 5", () => {
      expect(calcImpact(10)).toBe(1);
    });
  });

  describe("calcStaleness", () => {
    it("should return 1 for null lastTouchedAt (max staleness)", () => {
      expect(calcStaleness(null, baseDate)).toBe(1);
    });

    it("should return 0 for just touched tasks", () => {
      expect(calcStaleness("2026-01-15T12:00:00Z", baseDate)).toBeCloseTo(0, 1);
    });

    it("should return 0.5 for 7 days old tasks", () => {
      const touched = "2026-01-08T12:00:00Z"; // 7日前
      expect(calcStaleness(touched, baseDate)).toBe(0.5);
    });

    it("should return 1 for 14+ days old tasks", () => {
      const touched = "2026-01-01T12:00:00Z"; // 14日前
      expect(calcStaleness(touched, baseDate)).toBe(1);
    });
  });

  describe("calcEffort", () => {
    it("should return 0.3 for null estimate", () => {
      expect(calcEffort(null)).toBe(0.3);
    });

    it("should return 0.3 for zero estimate", () => {
      expect(calcEffort(0)).toBe(0.3);
    });

    it("should return ~0.33 for 30 minutes", () => {
      expect(calcEffort(30)).toBeCloseTo(0.333, 2);
    });

    it("should return 1 for 90+ minutes", () => {
      expect(calcEffort(90)).toBe(1);
      expect(calcEffort(120)).toBe(1);
    });
  });

  describe("calcBlocked", () => {
    it("should return 0 for active tasks", () => {
      expect(calcBlocked("active")).toBe(0);
    });

    it("should return 1 for waiting tasks", () => {
      expect(calcBlocked("waiting")).toBe(1);
    });

    it("should return 0 for someday tasks", () => {
      expect(calcBlocked("someday")).toBe(0);
    });
  });

  describe("calcTaskScore", () => {
    it("should calculate score for basic task", () => {
      const task = createTask();
      const result = calcTaskScore({ task }, baseDate);

      expect(result.task).toBe(task);
      expect(typeof result.score).toBe("number");
      expect(result.features).toHaveProperty("urgency");
      expect(result.features).toHaveProperty("impact");
      expect(result.features).toHaveProperty("staleness");
      expect(result.features).toHaveProperty("effort");
      expect(result.features).toHaveProperty("blocked");
    });

    it("should give higher score to urgent tasks", () => {
      const urgentTask = createTask({ due_at: "2026-01-15T14:00:00Z" }); // 2時間後
      const normalTask = createTask({ due_at: "2026-01-20T12:00:00Z" }); // 5日後

      const urgentScore = calcTaskScore({ task: urgentTask }, baseDate);
      const normalScore = calcTaskScore({ task: normalTask }, baseDate);

      expect(urgentScore.score).toBeGreaterThan(normalScore.score);
    });

    it("should penalize waiting tasks heavily", () => {
      const activeTask = createTask({ status: "active" });
      const waitingTask = createTask({ status: "waiting" });

      const activeScore = calcTaskScore({ task: activeTask }, baseDate);
      const waitingScore = calcTaskScore({ task: waitingTask }, baseDate);

      expect(activeScore.score).toBeGreaterThan(waitingScore.score);
      expect(waitingScore.features.blocked).toBe(1);
    });

    it("should use impactScore when provided", () => {
      const task = createTask();
      const lowImpact = calcTaskScore({ task, impactScore: 1 }, baseDate);
      const highImpact = calcTaskScore({ task, impactScore: 5 }, baseDate);

      expect(highImpact.score).toBeGreaterThan(lowImpact.score);
    });
  });

  describe("selectTodayTasks", () => {
    it("should return empty array for no tasks", () => {
      expect(selectTodayTasks([], baseDate)).toEqual([]);
    });

    it("should return up to 3 tasks", () => {
      const tasks: TaskWithScore[] = [
        { task: createTask({ id: "1" }) },
        { task: createTask({ id: "2" }) },
        { task: createTask({ id: "3" }) },
        { task: createTask({ id: "4" }) },
        { task: createTask({ id: "5" }) },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      expect(result.length).toBe(3);
    });

    it("should return all tasks if less than 3", () => {
      const tasks: TaskWithScore[] = [
        { task: createTask({ id: "1" }) },
        { task: createTask({ id: "2" }) },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      expect(result.length).toBe(2);
    });

    it("should exclude done tasks", () => {
      const tasks: TaskWithScore[] = [
        { task: createTask({ id: "1", status: "done" }) },
        { task: createTask({ id: "2", status: "active" }) },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      expect(result.length).toBe(1);
      expect(result[0].task.id).toBe("2");
    });

    it("should exclude waiting tasks from selection", () => {
      const tasks: TaskWithScore[] = [
        { task: createTask({ id: "1", status: "waiting" }) },
        { task: createTask({ id: "2", status: "active" }) },
        { task: createTask({ id: "3", status: "active" }) },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      expect(result.map((r) => r.task.id)).not.toContain("1");
    });

    it("should include at least one urgent task if available (Guardrail 1)", () => {
      const tasks: TaskWithScore[] = [
        // 期限なしだが高インパクト
        { task: createTask({ id: "high", due_at: null }), impactScore: 5 },
        // 6時間後が期限（24時間以内）
        {
          task: createTask({ id: "urgent", due_at: "2026-01-15T18:00:00Z" }),
          impactScore: 1,
        },
        // 2日後が期限
        {
          task: createTask({ id: "normal", due_at: "2026-01-17T12:00:00Z" }),
          impactScore: 3,
        },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      expect(result.map((r) => r.task.id)).toContain("urgent");
    });

    it("should prefer short tasks when total estimate exceeds 180min (Guardrail 2)", () => {
      const tasks: TaskWithScore[] = [
        // 長いタスク
        {
          task: createTask({ id: "long1", estimate_min: 90 }),
          impactScore: 5,
        },
        {
          task: createTask({ id: "long2", estimate_min: 90 }),
          impactScore: 5,
        },
        {
          task: createTask({ id: "long3", estimate_min: 90 }),
          impactScore: 5,
        },
        // 短いタスク
        {
          task: createTask({ id: "short1", estimate_min: 30 }),
          impactScore: 3,
        },
        {
          task: createTask({ id: "short2", estimate_min: 30 }),
          impactScore: 3,
        },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      // 短いタスクが含まれるはず
      const hasShortTask = result.some(
        (r) => r.task.id.startsWith("short")
      );
      expect(hasShortTask).toBe(true);
    });

    it("should sort by score descending", () => {
      const tasks: TaskWithScore[] = [
        { task: createTask({ id: "low" }), impactScore: 1 },
        { task: createTask({ id: "high" }), impactScore: 5 },
        { task: createTask({ id: "mid" }), impactScore: 3 },
      ];

      const result = selectTodayTasks(tasks, baseDate);
      const scores = result.map((r) => r.score);
      expect(scores[0]).toBeGreaterThanOrEqual(scores[1]);
      if (scores.length > 2) {
        expect(scores[1]).toBeGreaterThanOrEqual(scores[2]);
      }
    });
  });

  describe("getWeights", () => {
    it("should return weight coefficients", () => {
      const weights = getWeights();
      expect(weights.urgency).toBe(1.2);
      expect(weights.impact).toBe(1.0);
      expect(weights.staleness).toBe(0.8);
      expect(weights.effort).toBe(-0.6);
      expect(weights.blocked).toBe(-1.5);
    });
  });

  describe("getThresholds", () => {
    it("should return threshold values", () => {
      const thresholds = getThresholds();
      expect(thresholds.urgencyHours).toBe(24);
      expect(thresholds.stalenessDays).toBe(14);
      expect(thresholds.effortMinutes).toBe(90);
      expect(thresholds.maxDailyMinutes).toBe(180);
      expect(thresholds.shortTaskMinutes).toBe(60);
    });
  });
});

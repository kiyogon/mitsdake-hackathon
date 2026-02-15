import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  computeDueType,
  computeDueDate,
  getDueLabel,
  getDueClass,
  getDueBadgeClass,
  DueType,
} from "@/lib/utils/due-date";
import { formatDate, addDays } from "@/lib/utils/date";

describe("due-date utilities", () => {
  // モックの固定日時: 2026-01-23
  const mockNow = new Date("2026-01-23T10:00:00+09:00");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(mockNow);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("computeDueType", () => {
    it("should return 'someday' for null/undefined", () => {
      expect(computeDueType(null)).toBe("someday");
      expect(computeDueType(undefined)).toBe("someday");
    });

    it("should return 'overdue' for past dates", () => {
      expect(computeDueType("2026-01-22")).toBe("overdue");
      expect(computeDueType("2026-01-01")).toBe("overdue");
    });

    it("should return 'today' for today's date", () => {
      expect(computeDueType("2026-01-23")).toBe("today");
    });

    it("should return 'tomorrow' for tomorrow's date", () => {
      expect(computeDueType("2026-01-24")).toBe("tomorrow");
    });

    it("should return 'week' for dates within 7 days", () => {
      expect(computeDueType("2026-01-25")).toBe("week"); // 2 days
      expect(computeDueType("2026-01-28")).toBe("week"); // 5 days
      expect(computeDueType("2026-01-30")).toBe("week"); // 7 days
    });

    it("should return 'someday' for dates beyond 7 days", () => {
      expect(computeDueType("2026-01-31")).toBe("someday"); // 8 days
      expect(computeDueType("2026-02-15")).toBe("someday");
    });

    it("should handle invalid date strings", () => {
      expect(computeDueType("invalid")).toBe("someday");
    });
  });

  describe("computeDueDate", () => {
    it("should return today's date for 'today'", () => {
      const result = computeDueDate("today");
      expect(result).toBe("2026-01-23");
    });

    it("should return tomorrow's date for 'tomorrow'", () => {
      const result = computeDueDate("tomorrow");
      expect(result).toBe("2026-01-24");
    });

    it("should return date 7 days from now for 'week'", () => {
      const result = computeDueDate("week");
      expect(result).toBe("2026-01-30");
    });

    it("should return null for 'someday'", () => {
      expect(computeDueDate("someday")).toBeNull();
    });

    it("should return today's date for 'overdue'", () => {
      // overdue選択時は今日の日付を返す（期限を今日に更新する意図）
      const result = computeDueDate("overdue");
      expect(result).toBe("2026-01-23");
    });

    it("should return null for unknown values", () => {
      expect(computeDueDate("unknown" as DueType)).toBeNull();
    });
  });

  describe("getDueLabel", () => {
    it("should return Japanese labels for each due type", () => {
      expect(getDueLabel("overdue")).toBe("期限切れ");
      expect(getDueLabel("today")).toBe("今日");
      expect(getDueLabel("tomorrow")).toBe("明日");
      expect(getDueLabel("week")).toBe("来週");
      expect(getDueLabel("someday")).toBe("いつか");
    });

    it("should return 'いつか' for unknown values", () => {
      expect(getDueLabel("unknown")).toBe("いつか");
    });
  });

  describe("getDueClass", () => {
    it("should return red class for overdue (REQ-001)", () => {
      const result = getDueClass("overdue");
      expect(result).toContain("text-red");
      expect(result).toContain("font-bold");
    });

    it("should return blue class for today", () => {
      const result = getDueClass("today");
      expect(result).toContain("text-blue");
      expect(result).toContain("font-semibold");
    });

    it("should return light blue class for tomorrow", () => {
      const result = getDueClass("tomorrow");
      expect(result).toContain("text-blue");
    });

    it("should return gray class for week", () => {
      const result = getDueClass("week");
      expect(result).toContain("text-gray-700");
    });

    it("should return light gray class for someday", () => {
      const result = getDueClass("someday");
      expect(result).toContain("text-gray-500");
    });
  });

  describe("getDueBadgeClass", () => {
    it("should return red badge classes for overdue", () => {
      const result = getDueBadgeClass("overdue");
      expect(result).toContain("bg-red");
      expect(result).toContain("text-red");
      expect(result).toContain("border-red");
    });

    it("should return blue badge classes for today", () => {
      const result = getDueBadgeClass("today");
      expect(result).toContain("bg-blue");
      expect(result).toContain("text-blue");
      expect(result).toContain("border-blue");
    });

    it("should return gray badge classes for someday", () => {
      const result = getDueBadgeClass("someday");
      expect(result).toContain("bg-gray");
      expect(result).toContain("text-gray");
      expect(result).toContain("border-gray");
    });
  });

  describe("roundtrip: computeDueType <-> computeDueDate", () => {
    it("should maintain consistency for 'today'", () => {
      const date = computeDueDate("today");
      expect(computeDueType(date)).toBe("today");
    });

    it("should maintain consistency for 'tomorrow'", () => {
      const date = computeDueDate("tomorrow");
      expect(computeDueType(date)).toBe("tomorrow");
    });

    it("should maintain consistency for 'week'", () => {
      const date = computeDueDate("week");
      expect(computeDueType(date)).toBe("week");
    });

    it("should return 'someday' for null date", () => {
      const date = computeDueDate("someday");
      expect(date).toBeNull();
      expect(computeDueType(date)).toBe("someday");
    });
  });
});

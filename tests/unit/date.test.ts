import { describe, it, expect } from "vitest";
import {
  formatDate,
  toDate,
  diffMs,
  diffHours,
  diffDays,
  addHours,
  addDays,
  clamp,
  hoursUntilDue,
  daysSinceTouched,
} from "@/lib/utils/date";

describe("date utilities", () => {
  describe("formatDate", () => {
    it("should format date as YYYY-MM-DD", () => {
      const date = new Date(2026, 0, 15); // 2026-01-15
      expect(formatDate(date)).toBe("2026-01-15");
    });

    it("should pad single digit months and days", () => {
      const date = new Date(2026, 0, 5); // 2026-01-05
      expect(formatDate(date)).toBe("2026-01-05");
    });
  });

  describe("toDate", () => {
    it("should return null for null/undefined", () => {
      expect(toDate(null)).toBeNull();
      expect(toDate(undefined)).toBeNull();
    });

    it("should return Date object unchanged", () => {
      const date = new Date();
      expect(toDate(date)).toBe(date);
    });

    it("should parse ISO string", () => {
      const result = toDate("2026-01-15T10:00:00Z");
      expect(result).toBeInstanceOf(Date);
      expect(result?.getFullYear()).toBe(2026);
    });

    it("should return null for invalid string", () => {
      expect(toDate("invalid")).toBeNull();
    });
  });

  describe("diffMs", () => {
    it("should calculate milliseconds difference", () => {
      const from = new Date("2026-01-15T10:00:00Z");
      const to = new Date("2026-01-15T10:00:01Z");
      expect(diffMs(from, to)).toBe(1000);
    });

    it("should return negative for reversed dates", () => {
      const from = new Date("2026-01-15T10:00:01Z");
      const to = new Date("2026-01-15T10:00:00Z");
      expect(diffMs(from, to)).toBe(-1000);
    });
  });

  describe("diffHours", () => {
    it("should calculate hours difference", () => {
      const from = new Date("2026-01-15T10:00:00Z");
      const to = new Date("2026-01-15T12:00:00Z");
      expect(diffHours(from, to)).toBe(2);
    });

    it("should handle fractional hours", () => {
      const from = new Date("2026-01-15T10:00:00Z");
      const to = new Date("2026-01-15T10:30:00Z");
      expect(diffHours(from, to)).toBe(0.5);
    });
  });

  describe("diffDays", () => {
    it("should calculate days difference", () => {
      const from = new Date("2026-01-15T10:00:00Z");
      const to = new Date("2026-01-17T10:00:00Z");
      expect(diffDays(from, to)).toBe(2);
    });

    it("should handle fractional days", () => {
      const from = new Date("2026-01-15T00:00:00Z");
      const to = new Date("2026-01-15T12:00:00Z");
      expect(diffDays(from, to)).toBe(0.5);
    });
  });

  describe("addHours", () => {
    it("should add hours to date", () => {
      const date = new Date("2026-01-15T10:00:00Z");
      const result = addHours(date, 2);
      expect(result.getUTCHours()).toBe(12);
    });

    it("should handle negative hours", () => {
      const date = new Date("2026-01-15T10:00:00Z");
      const result = addHours(date, -2);
      expect(result.getUTCHours()).toBe(8);
    });
  });

  describe("addDays", () => {
    it("should add days to date", () => {
      const date = new Date("2026-01-15T10:00:00Z");
      const result = addDays(date, 3);
      expect(result.getUTCDate()).toBe(18);
    });

    it("should handle month overflow", () => {
      const date = new Date("2026-01-30T10:00:00Z");
      const result = addDays(date, 3);
      expect(result.getUTCMonth()).toBe(1); // February
      expect(result.getUTCDate()).toBe(2);
    });
  });

  describe("clamp", () => {
    it("should return value within range", () => {
      expect(clamp(0.5, 0, 1)).toBe(0.5);
    });

    it("should clamp to min", () => {
      expect(clamp(-1, 0, 1)).toBe(0);
    });

    it("should clamp to max", () => {
      expect(clamp(2, 0, 1)).toBe(1);
    });
  });

  describe("hoursUntilDue", () => {
    it("should return null for null due date", () => {
      const now = new Date("2026-01-15T10:00:00Z");
      expect(hoursUntilDue(null, now)).toBeNull();
    });

    it("should calculate positive hours until due", () => {
      const now = new Date("2026-01-15T10:00:00Z");
      const dueAt = "2026-01-15T14:00:00Z";
      expect(hoursUntilDue(dueAt, now)).toBe(4);
    });

    it("should return negative for overdue", () => {
      const now = new Date("2026-01-15T14:00:00Z");
      const dueAt = "2026-01-15T10:00:00Z";
      expect(hoursUntilDue(dueAt, now)).toBe(-4);
    });
  });

  describe("daysSinceTouched", () => {
    it("should return 14 for null lastTouchedAt", () => {
      const now = new Date("2026-01-15T10:00:00Z");
      expect(daysSinceTouched(null, now)).toBe(14);
    });

    it("should calculate days since touched", () => {
      const now = new Date("2026-01-15T10:00:00Z");
      const lastTouchedAt = "2026-01-10T10:00:00Z";
      expect(daysSinceTouched(lastTouchedAt, now)).toBe(5);
    });

    it("should return 0 for future touched dates", () => {
      const now = new Date("2026-01-15T10:00:00Z");
      const lastTouchedAt = "2026-01-20T10:00:00Z";
      expect(daysSinceTouched(lastTouchedAt, now)).toBe(0);
    });
  });
});

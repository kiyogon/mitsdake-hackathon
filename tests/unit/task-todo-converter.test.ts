import { describe, it, expect } from "vitest";
import {
  normalizeStatus,
  denormalizeStatus,
  convertTodoToTask,
  convertTaskToTodoUpdate,
  isValidStatus,
  isValidCreateStatus,
  TodoRow,
} from "@/lib/utils/task-todo-converter";

describe("normalizeStatus", () => {
  it('should convert "done" to "completed"', () => {
    expect(normalizeStatus("done")).toBe("completed");
  });

  it("should keep valid DB statuses unchanged", () => {
    expect(normalizeStatus("active")).toBe("active");
    expect(normalizeStatus("completed")).toBe("completed");
    expect(normalizeStatus("deleted")).toBe("deleted");
  });

  it('should convert V1 API statuses to "active"', () => {
    // V1 API互換: 'waiting' と 'someday' は todosテーブルで非サポートのため 'active' に変換
    expect(normalizeStatus("waiting")).toBe("active");
    expect(normalizeStatus("someday")).toBe("active");
  });

  it("should return active for invalid statuses", () => {
    expect(normalizeStatus("invalid")).toBe("active");
    expect(normalizeStatus("")).toBe("active");
  });
});

describe("denormalizeStatus", () => {
  it("should return status unchanged (no conversion needed currently)", () => {
    expect(denormalizeStatus("completed")).toBe("completed");
    expect(denormalizeStatus("active")).toBe("active");
  });
});

describe("isValidStatus", () => {
  it("should return true for valid statuses", () => {
    expect(isValidStatus("active")).toBe(true);
    expect(isValidStatus("waiting")).toBe(true);
    expect(isValidStatus("someday")).toBe(true);
    expect(isValidStatus("done")).toBe(true);
    expect(isValidStatus("completed")).toBe(true);
    expect(isValidStatus("deleted")).toBe(true);
  });

  it("should return false for invalid statuses", () => {
    expect(isValidStatus("invalid")).toBe(false);
    expect(isValidStatus("")).toBe(false);
    expect(isValidStatus("ACTIVE")).toBe(false);
  });
});

describe("isValidCreateStatus", () => {
  it("should return true for create-valid statuses", () => {
    expect(isValidCreateStatus("active")).toBe(true);
    expect(isValidCreateStatus("waiting")).toBe(true);
    expect(isValidCreateStatus("someday")).toBe(true);
  });

  it("should return false for non-create statuses", () => {
    expect(isValidCreateStatus("done")).toBe(false);
    expect(isValidCreateStatus("completed")).toBe(false);
    expect(isValidCreateStatus("deleted")).toBe(false);
  });
});

describe("convertTodoToTask", () => {
  const mockTodo: TodoRow = {
    id: "todo-123",
    user_id: "user-456",
    title: "Test Todo",
    status: "active",
    due_date: null,
    next_step: "First step",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    last_action_at: "2026-01-02T12:00:00Z",
    project_tag_id: "project-789",
    reason: "Test reason",
    estimate_min: 30,
  };

  it("should convert TodoRow to TaskResponse", () => {
    const result = convertTodoToTask(mockTodo);

    expect(result.id).toBe("todo-123");
    expect(result.user_id).toBe("user-456");
    expect(result.title).toBe("Test Todo");
    expect(result.status).toBe("active");
    expect(result.due_date).toBeNull();
    expect(result.due_type).toBe("someday"); // computeDueType(null) = someday
    expect(result.next_step).toBe("First step");
    expect(result.last_action_at).toBe("2026-01-02T12:00:00Z");
    expect(result.last_touched_at).toBe("2026-01-02T12:00:00Z"); // alias
    expect(result.estimate_min).toBe(30);
    expect(result.category).toBe("その他");
    expect(result.completion_criteria).toBeNull();
    expect(result.project_tag_id).toBe("project-789");
    expect(result.reason).toBe("Test reason");
  });

  it("should handle null/undefined optional fields", () => {
    const minimalTodo: TodoRow = {
      id: "todo-123",
      user_id: "user-456",
      title: "Test Todo",
      status: "active",
      due_date: null,
      next_step: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-02T00:00:00Z",
      last_action_at: "2026-01-02T12:00:00Z",
    };

    const result = convertTodoToTask(minimalTodo);

    expect(result.estimate_min).toBeNull();
    expect(result.project_tag_id).toBeNull();
    expect(result.reason).toBeNull();
  });
});

describe("convertTaskToTodoUpdate", () => {
  it("should convert task update to todo update", () => {
    const taskUpdate = {
      title: "Updated Title",
      status: "done", // should be normalized to completed
      next_step: "Updated step",
      estimate_min: 60,
    };

    const result = convertTaskToTodoUpdate(taskUpdate);

    expect(result.title).toBe("Updated Title");
    expect(result.status).toBe("completed");
    expect(result.next_step).toBe("Updated step");
    expect(result.estimate_min).toBe(60);
  });

  it("should handle due_date", () => {
    const result = convertTaskToTodoUpdate({
      due_date: "2026-02-01",
    });

    expect(result.due_date).toBe("2026-02-01");
  });

  it("should handle due_at (legacy field)", () => {
    const result = convertTaskToTodoUpdate({
      due_at: "2026-02-15",
    });

    expect(result.due_date).toBe("2026-02-15");
  });

  it("should handle empty update", () => {
    const result = convertTaskToTodoUpdate({});

    expect(Object.keys(result)).toHaveLength(0);
  });

  it("should handle project_tag_id and reason", () => {
    const result = convertTaskToTodoUpdate({
      project_tag_id: "project-123",
      reason: "New reason",
    });

    expect(result.project_tag_id).toBe("project-123");
    expect(result.reason).toBe("New reason");
  });
});

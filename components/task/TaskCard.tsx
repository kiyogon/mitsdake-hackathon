"use client";

import { Task } from "@/types/database";
import { useRouter } from "next/navigation";

interface TaskCardProps {
  task: Task;
  onComplete?: (id: string) => void;
  onDelete?: (id: string) => void;
}

function getDueLabel(dueType: string): { label: string; className: string } {
  switch (dueType) {
    case "overdue":
      return { label: "期限超過", className: "due-badge due-overdue" };
    case "today":
      return { label: "今日", className: "due-badge due-today" };
    case "tomorrow":
      return { label: "明日", className: "due-badge due-default" };
    case "week":
      return { label: "今週", className: "due-badge due-default" };
    case "someday":
      return { label: "いつか", className: "due-badge due-default" };
    default:
      return { label: "", className: "" };
  }
}

function getStatusLabel(status: string): { label: string; className: string } | null {
  switch (status) {
    case "waiting":
      return { label: "待ち", className: "status-badge status-waiting" };
    case "done":
      return { label: "完了", className: "status-badge status-done" };
    default:
      return null;
  }
}

export function TaskCard({ task, onComplete, onDelete }: TaskCardProps) {
  const router = useRouter();
  const dueInfo = getDueLabel(task.due_type);
  const statusInfo = getStatusLabel(task.status);

  const handleClick = () => {
    router.push(`/tasks/${task.id}`);
  };

  return (
    <div
      className="card cursor-pointer hover:bg-opacity-80 transition-colors mb-3"
      onClick={handleClick}
    >
      {/* カテゴリ */}
      <div className="text-xs text-text-secondary mb-1">{task.category}</div>

      {/* タイトル */}
      <h3 className="text-base font-medium text-text-primary mb-2 line-clamp-2">
        {task.title}
      </h3>

      {/* メタ情報 */}
      <div className="flex flex-wrap gap-2 items-center text-xs">
        {/* 見積もり時間 */}
        {task.estimate_min && (
          <span className="text-text-secondary">{task.estimate_min}分</span>
        )}

        {/* 期限 */}
        {dueInfo.label && (
          <span className={dueInfo.className}>{dueInfo.label}</span>
        )}

        {/* ステータス */}
        {statusInfo && (
          <span className={statusInfo.className}>{statusInfo.label}</span>
        )}
      </div>

      {/* 次の一手 */}
      {task.next_step && (
        <div className="mt-3 pt-3 border-t border-divider">
          <span className="text-xs text-terracotta">次の一手: </span>
          <span className="text-sm text-text-primary">{task.next_step}</span>
        </div>
      )}
    </div>
  );
}

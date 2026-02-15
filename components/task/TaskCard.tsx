"use client";

import { Todo } from "@/types/database";
import { useRouter } from "next/navigation";
import { computeDueType, getDueLabel as getDueLabelText } from "@/lib/utils/due-date";

interface TaskCardProps {
  task: Todo;
  onComplete?: (id: string) => void;
  onDelete?: (id: string) => void;
}

function getDueInfo(dueType: string): { label: string; className: string } {
  const label = getDueLabelText(dueType);
  switch (dueType) {
    case "overdue":
      return { label, className: "due-badge due-overdue" };
    case "today":
      return { label, className: "due-badge due-today" };
    default:
      return { label, className: "due-badge due-default" };
  }
}

function getStatusLabel(status: string): { label: string; className: string } | null {
  switch (status) {
    case "waiting":
      return { label: "待ち", className: "status-badge status-waiting" };
    case "completed":
      return { label: "完了", className: "status-badge status-done" };
    default:
      return null;
  }
}

export function TaskCard({ task, onComplete, onDelete }: TaskCardProps) {
  const router = useRouter();
  const dueType = computeDueType(task.due_date);
  const dueInfo = getDueInfo(dueType);
  const statusInfo = getStatusLabel(task.status);

  const handleClick = () => {
    router.push(`/tasks/${task.id}`);
  };

  return (
    <div
      className="card cursor-pointer hover:bg-opacity-80 transition-colors mb-3"
      onClick={handleClick}
    >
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

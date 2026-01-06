"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Task, DailyFocus } from "@/types/database";
import { WaitingReleaseDialog } from "@/components/task/WaitingReleaseDialog";
import { useMainPageRealtime } from "@/lib/hooks/useRealtimeSync";

interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

interface FocusCardProps {
  task: Task | null;
  position: number;
  onFocusClick: (task: Task) => void;
}

function FocusCard({ task, position, onFocusClick }: FocusCardProps) {
  if (!task) {
    return (
      <div className="card flex items-center justify-center h-32 border-2 border-dashed border-divider">
        <p className="text-text-secondary text-sm">未設定</p>
      </div>
    );
  }

  const getDueClass = (dueType: string) => {
    switch (dueType) {
      case "overdue":
        return "due-badge due-overdue";
      case "today":
        return "due-badge due-today";
      default:
        return "due-badge due-default";
    }
  };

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

  return (
    <div className="card">
      <div className="flex justify-between items-start">
        <div className="flex-1 pr-4">
          {/* タスク名 */}
          <p className="text-sm text-text-secondary mb-1 line-clamp-1">
            {task.title}
          </p>

          {/* 次の一手 */}
          {task.next_step ? (
            <div className="mb-3">
              <span className="text-xs text-terracotta">次の一手</span>
              <p className="text-base font-medium text-text-primary line-clamp-2">
                {task.next_step}
              </p>
            </div>
          ) : (
            <p className="text-base font-medium text-text-primary mb-3 line-clamp-2">
              {task.title}
            </p>
          )}

          {/* メタ情報 */}
          <div className="flex gap-2 items-center">
            {task.estimate_min && (
              <span className="text-xs text-text-secondary">
                {task.estimate_min}分
              </span>
            )}
            <span className={getDueClass(task.due_type)}>
              {getDueLabel(task.due_type)}
            </span>
          </div>
        </div>

        {/* 集中するボタン */}
        <button
          onClick={() => onFocusClick(task)}
          className="btn btn-primary text-xs px-3 py-2 whitespace-pre-wrap text-center leading-tight"
        >
          集中{"\n"}する
        </button>
      </div>
    </div>
  );
}

export default function MainPage() {
  const router = useRouter();
  const [dailyFocus, setDailyFocus] = useState<DailyFocus | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [waitingTasks, setWaitingTasks] = useState<Task[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarSource, setCalendarSource] = useState<"google" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [selectedWaitingTask, setSelectedWaitingTask] = useState<Task | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // 今日の3つを取得
      const focusRes = await fetch("/api/daily-focus");
      if (focusRes.ok) {
        const focusData = await focusRes.json();
        setDailyFocus(focusData.daily_focus);
        setTasks(focusData.tasks || []);
      }

      // 待ち中タスクを取得
      const waitingRes = await fetch("/api/tasks?status=waiting");
      if (waitingRes.ok) {
        const waitingData = await waitingRes.json();
        setWaitingTasks(waitingData.tasks || []);
      }

      // カレンダーイベントを取得
      const calendarRes = await fetch("/api/calendar/events");
      if (calendarRes.ok) {
        const calendarData = await calendarRes.json();
        setCalendarEvents(calendarData.events || []);
        setCalendarSource(calendarData.source || "mock");
      }
    } catch (err) {
      console.error("データ取得エラー:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Supabase Realtimeでデータ変更を購読
  useMainPageRealtime(fetchData);

  const handleFocusClick = (task: Task) => {
    // Phase 1 では集中モードへの遷移のみ
    // TODO: 集中モードを実装
    alert(`「${task.title}」に集中します！\n\n（集中モードは次のフェーズで実装予定）`);
  };

  const [isReproposing, setIsReproposing] = useState(false);

  const handleRepropose = async () => {
    setIsReproposing(true);
    try {
      const res = await fetch("/api/internal/calc-today-focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error("再提案に失敗しました");
      }

      // データを再取得
      await fetchData();
    } catch (error) {
      console.error("再提案エラー:", error);
      alert("再提案に失敗しました");
    } finally {
      setIsReproposing(false);
    }
  };

  const handleWaitingTaskClick = (task: Task) => {
    setSelectedWaitingTask(task);
    setIsDialogOpen(true);
  };

  const handleReleaseWaiting = async (taskId: string) => {
    // タスクのステータスをactiveに更新
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });

    if (!res.ok) {
      throw new Error("ステータス更新に失敗しました");
    }

    // 待ち中リストから削除
    setWaitingTasks((prev) => prev.filter((t) => t.id !== taskId));

    // dailyFocusのneeds_updateをtrueに設定（再取得）
    await fetchData();
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setSelectedWaitingTask(null);
  };

  // 3つのスロットを作成（空の場合は null）
  const focusSlots: (Task | null)[] = [
    tasks.find((t) => t.id === dailyFocus?.task_id_1) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_2) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_3) || null,
  ];

  if (loading) {
    return (
      <div className="p-4">
        <div className="animate-pulse">
          <div className="h-8 bg-surface rounded mb-6 w-48" />
          <div className="h-32 bg-surface rounded mb-3" />
          <div className="h-32 bg-surface rounded mb-3" />
          <div className="h-32 bg-surface rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-4">
      {/* ヘッダー */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-xl font-bold text-text-primary">
          今やる「3つだけ」
        </h1>
        <button
          onClick={handleRepropose}
          disabled={isReproposing}
          className={`btn text-sm px-4 py-2 ${
            isReproposing
              ? "bg-surface text-text-secondary"
              : "bg-gradient-to-r from-terracotta to-mustard text-white"
          }`}
        >
          {isReproposing ? "提案中..." : "AIで再提案"}
        </button>
      </div>

      {/* 3枚カード */}
      <div className="space-y-3 mb-8">
        {focusSlots.map((task, index) => (
          <FocusCard
            key={index}
            task={task}
            position={index + 1}
            onFocusClick={handleFocusClick}
          />
        ))}
      </div>

      {/* 待ち中 & スケジュール */}
      <div className="flex gap-4">
        {/* 待ち中セクション */}
        {waitingTasks.length > 0 && (
          <div className="flex-1">
            <h2 className="text-sm font-medium text-text-secondary mb-2">
              待ち中
            </h2>
            <div className="space-y-2">
              {waitingTasks.slice(0, 3).map((task) => (
                <div
                  key={task.id}
                  onClick={() => handleWaitingTaskClick(task)}
                  className="card cursor-pointer py-2 px-3"
                >
                  <p className="text-sm text-text-primary line-clamp-1">
                    {task.title}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 今日のスケジュール */}
        <div className={waitingTasks.length > 0 ? "flex-1" : "w-full"}>
          <h2 className="text-sm font-medium text-text-secondary mb-2">
            今日のスケジュール
            {calendarSource === "google" && (
              <span className="ml-1 text-xs text-terracotta">●</span>
            )}
          </h2>
          {calendarEvents.length > 0 ? (
            <div className="space-y-2">
              {calendarEvents.slice(0, 3).map((event) => (
                <div key={event.id} className="card py-2 px-3">
                  <div className="text-xs text-text-secondary mb-1">
                    {event.isAllDay
                      ? "終日"
                      : new Date(event.start).toLocaleTimeString("ja-JP", {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}
                  </div>
                  <p className="text-sm text-text-primary line-clamp-1">
                    {event.summary}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="card py-2 px-3">
              <p className="text-sm text-text-secondary">予定なし</p>
            </div>
          )}
        </div>
      </div>

      {/* 待ち解除ダイアログ */}
      <WaitingReleaseDialog
        task={selectedWaitingTask}
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        onRelease={handleReleaseWaiting}
      />
    </div>
  );
}

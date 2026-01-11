"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Task, DailyFocus } from "@/types/database";
import { WaitingReleaseDialog } from "@/components/task/WaitingReleaseDialog";
import { FocusMode } from "@/components/focus/FocusMode";
import { useMainPageRealtime, useMemoPageRealtime } from "@/lib/hooks/useRealtimeSync";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";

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
      <div className="card p-3 flex items-center justify-center h-20 border-2 border-dashed border-divider">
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

  // コンパクト版カード (PC/モバイル共通)
  return (
    <div className="card p-3">
      <div className="flex justify-between items-start gap-2">
        <div className="flex-1 min-w-0">
          {/* タスク名 */}
          <p className="text-sm text-text-secondary mb-1 line-clamp-1">
            {task.title}
          </p>

          {/* 次の一手 */}
          <p className="text-xs text-terracotta font-medium mb-0.5">
            次の一手
          </p>
          <p className="text-xl font-medium text-terracotta mb-2 line-clamp-2">
            {task.next_step || task.title}
          </p>

          {/* メタ情報 */}
          <div className="flex gap-2 items-center text-xs">
            {task.estimate_min && (
              <span className="text-text-secondary">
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
          className="bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white text-xs px-3 py-2 rounded-2xl font-medium flex-shrink-0 hover:opacity-90 transition-all text-center leading-tight"
        >
          集中<br />する
        </button>
      </div>
    </div>
  );
}

interface SortingCandidate {
  id: string;
  kind: string;
  title: string;
  suggested_type: string;
  due_type: string;
  status: string;
}

export default function MainPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [dailyFocus, setDailyFocus] = useState<DailyFocus | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [waitingTasks, setWaitingTasks] = useState<Task[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarSource, setCalendarSource] = useState<"google" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [selectedWaitingTask, setSelectedWaitingTask] = useState<Task | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [isFocusModeOpen, setIsFocusModeOpen] = useState(false);

  // Memo state (for PC integrated view)
  const [memoTab, setMemoTab] = useState<"sorted" | "unsorted">("unsorted");
  const [sortedText, setSortedText] = useState("");
  const [unsortedText, setUnsortedText] = useState("");
  const [isSorting, setIsSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [candidates, setCandidates] = useState<SortingCandidate[]>([]);
  const [showPreview, setShowPreview] = useState(false);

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

      // メモを取得 (PC統合ビュー用)
      const memoRes = await fetch("/api/memo");
      if (memoRes.ok) {
        const memoData = await memoRes.json();
        setSortedText(memoData.sorted || "");
        setUnsortedText(memoData.unsorted || "");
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
  useMemoPageRealtime(fetchData);

  // メモ保存（デバウンス）
  useEffect(() => {
    if (loading) return;

    const timer = setTimeout(async () => {
      try {
        await fetch("/api/memo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sorted: sortedText, unsorted: unsortedText }),
        });
      } catch (error) {
        console.error("Failed to save memo:", error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [sortedText, unsortedText, loading]);

  const handleFocusClick = (task: Task) => {
    setFocusTask(task);
    setIsFocusModeOpen(true);
  };

  const handleCloseFocusMode = () => {
    setIsFocusModeOpen(false);
    setFocusTask(null);
  };

  const handleCompleteTask = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done", completed_at: new Date().toISOString() }),
    });

    if (!res.ok) {
      throw new Error("タスク完了に失敗しました");
    }

    showToast("タスクを完了しました", "success");
    await fetchData();
  };

  const handleSetWaiting = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "waiting" }),
    });

    if (!res.ok) {
      throw new Error("待ち状態への変更に失敗しました");
    }

    showToast("待ち中に変更しました", "success");
    await fetchData();
  };

  const [isReproposing, setIsReproposing] = useState(false);
  const [reproposeDone, setReproposeDone] = useState(false);

  const handleRepropose = async () => {
    setIsReproposing(true);
    setReproposeDone(false);
    try {
      const res = await fetch("/api/internal/calc-today-focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error("再提案に失敗しました");
      }

      // Toast通知を表示
      showToast("今日の3つを再計算しました", "success");

      // ボタンの状態を更新
      setReproposeDone(true);

      // データを再取得
      await fetchData();

      // 3秒後にボタンを元に戻す
      setTimeout(() => setReproposeDone(false), 3000);
    } catch (error) {
      console.error("再提案エラー:", error);
      showToast("再提案に失敗しました", "warning");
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

  // メモ整理提案
  const handleMemoSort = async () => {
    if (!unsortedText.trim()) {
      showToast("未整理メモが空です", "warning");
      return;
    }

    setIsSorting(true);
    setSortDone(false);
    try {
      const res = await fetch("/api/internal/sort-memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unsortedText }),
      });
      const data = await res.json();

      showToast("メモを分類しました", "success");
      setSortDone(true);

      if (data.candidates && data.candidates.length > 0) {
        setCandidates(data.candidates);
        setShowPreview(true);
      } else {
        showToast("整理対象の項目がありません", "info");
      }

      setTimeout(() => setSortDone(false), 3000);
    } catch (error) {
      console.error("Failed to sort memo:", error);
      showToast("整理提案に失敗しました", "warning");
    } finally {
      setIsSorting(false);
    }
  };

  // 候補を適用
  const handleApplyCandidate = async (candidate: SortingCandidate, action: string) => {
    try {
      const res = await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action }),
      });
      const result = await res.json();

      if (result.action === "task") {
        showToast(`タスク「${candidate.title}」を追加しました`, "success");
      } else if (result.action === "knowledge") {
        showToast(`ナレッジ「${candidate.title}」を追加しました`, "success");
      }

      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));

      const lines = unsortedText.split("\n");
      const newLines = lines.filter(
        (line) => line.trim() !== candidate.title.trim()
      );
      setUnsortedText(newLines.join("\n"));
    } catch (error) {
      console.error("Failed to apply candidate:", error);
      showToast("適用に失敗しました", "warning");
    }
  };

  // 候補をスキップ
  const handleSkipCandidate = async (candidate: SortingCandidate) => {
    try {
      await fetch("/api/internal/apply-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id, action: "skip" }),
      });
      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id));
    } catch (error) {
      console.error("Failed to skip candidate:", error);
    }
  };

  // 3つのスロットを作成（空の場合は null）
  const focusSlots: (Task | null)[] = [
    tasks.find((t) => t.id === dailyFocus?.task_id_1) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_2) || null,
    tasks.find((t) => t.id === dailyFocus?.task_id_3) || null,
  ];

  // 現在時刻以降のスケジュールのみ表示（終日イベントは常に表示）
  const upcomingEvents = calendarEvents.filter((event) => {
    if (event.isAllDay) return true;
    const now = new Date();
    const eventEnd = new Date(event.end);
    return eventEnd > now;
  });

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
    <div className="flex h-[calc(100vh-56px)] lg:gap-6 lg:p-8">
      {/* ===== PC版: 左側メモ (74%) / 右側メイン情報 (26%) ===== */}
      {/* ===== モバイル: 今日の3つのみ表示 ===== */}

      {/* 左側: メモエリア (PCのみ表示、74%) */}
      <div className="hidden lg:flex lg:w-[74%] flex-col">
        {/* メモヘッダー */}
        <div className="flex items-center gap-4 mb-4">
          <h1 className="text-[28px] font-bold text-text-primary mb-0">メモ</h1>
          <div className="flex items-center gap-2">
            <AIButton
              onClick={handleMemoSort}
              disabled={isSorting || sortDone || !unsortedText.trim()}
              size="sm"
            >
              {isSorting ? "整理中..." : sortDone ? "整理完了" : "AIで整理提案"}
            </AIButton>
            <button
              onClick={() => setMemoTab("unsorted")}
              className={`chip ${memoTab === "unsorted" ? "chip-active" : "chip-default"}`}
            >
              未整理
            </button>
            <button
              onClick={() => setMemoTab("sorted")}
              className={`chip ${memoTab === "sorted" ? "chip-active" : "chip-default"}`}
            >
              整理済み
              {sortedText.trim() && (
                <span className="ml-1 text-xs opacity-70">
                  ({sortedText.trim().split("\n").filter(line => line.trim()).length})
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 整理提案プレビュー */}
        {showPreview && candidates.length > 0 && (
          <div className="mx-4 mt-4 p-4 bg-cream rounded-lg border border-terracotta/30">
            <div className="flex justify-between items-center mb-3">
              <h2 className="font-bold text-text-primary">整理提案</h2>
              <button
                onClick={() => setShowPreview(false)}
                className="text-text-secondary text-sm"
              >
                閉じる
              </button>
            </div>
            <div className="space-y-2 max-h-40 overflow-auto">
              {candidates.map((candidate) => (
                <div
                  key={candidate.id}
                  className="flex items-center justify-between bg-white p-3 rounded border"
                >
                  <div className="flex-1">
                    <span
                      className={`text-xs px-2 py-0.5 rounded mr-2 ${
                        candidate.suggested_type === "task"
                          ? "bg-terracotta/20 text-terracotta"
                          : "bg-mustard/20 text-mustard"
                      }`}
                    >
                      {candidate.suggested_type === "task" ? "タスク" : "ナレッジ"}
                    </span>
                    <span className="text-sm">{candidate.title}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApplyCandidate(candidate, candidate.suggested_type)}
                      className="text-xs px-2 py-1 bg-terracotta text-white rounded"
                    >
                      適用
                    </button>
                    <button
                      onClick={() => handleSkipCandidate(candidate)}
                      className="text-xs px-2 py-1 bg-gray-300 text-gray-700 rounded"
                    >
                      スキップ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* メモ入力エリア */}
        <div className="flex-1 p-4">
          {memoTab === "unsorted" ? (
            <textarea
              value={unsortedText}
              onChange={(e) => setUnsortedText(e.target.value)}
              placeholder="思いついたことを書き留めましょう..."
              className="w-full h-full resize-none p-4 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none text-base lg:text-lg"
            />
          ) : (
            <textarea
              value={sortedText}
              onChange={(e) => setSortedText(e.target.value)}
              placeholder="整理済みのメモ..."
              className="w-full h-full resize-none p-4 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none text-base lg:text-lg"
            />
          )}
        </div>
      </div>

      {/* 右側: 今日の3つ + 待ち中 + スケジュール (固定幅・PC/モバイル共通) */}
      <div className="w-full lg:w-[360px] lg:min-w-[360px] lg:flex-shrink-0 p-4 lg:pt-0 lg:pb-8 lg:pl-0 lg:pr-0 overflow-y-auto">
        {/* 今やる3つだけ */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-3 gap-2">
            <h3 className="text-2xl font-bold text-text-primary leading-tight whitespace-nowrap">
              今やる3つだけ
            </h3>
            <AIButton
              onClick={handleRepropose}
              disabled={isReproposing || reproposeDone}
              size="sm"
              className="flex-shrink-0"
            >
              {isReproposing ? "提案中..." : reproposeDone ? "更新完了" : "AIで再提案"}
            </AIButton>
          </div>

          {/* 3枚カード (コンパクト版) */}
          <div className="space-y-2">
            {focusSlots.map((task, index) => (
              <FocusCard
                key={index}
                task={task}
                position={index + 1}
                onFocusClick={handleFocusClick}
              />
            ))}
          </div>
        </div>

        {/* 待ち中とスケジュールを横2列 (PC/モバイル共通) */}
        <div className="flex gap-3">
          {/* 待ち中セクション */}
          {waitingTasks.length > 0 && (
            <div className="flex-1">
              <h3 className="text-base font-medium text-text-primary mb-2">
                待ち中
              </h3>
              <div className="space-y-2">
                {waitingTasks.slice(0, 3).map((task) => (
                  <div
                    key={task.id}
                    onClick={() => handleWaitingTaskClick(task)}
                    className="card cursor-pointer py-3 px-3"
                  >
                    <p className="text-sm text-text-primary line-clamp-2">
                      {task.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 今日のスケジュール */}
          <div className="flex-1">
            <h3 className="text-base font-medium text-text-primary mb-2">
              スケジュール
              {calendarSource === "google" && (
                <span className="ml-2 text-terracotta">●</span>
              )}
            </h3>
            {upcomingEvents.length > 0 ? (
              <div className="space-y-2">
                {upcomingEvents.slice(0, 3).map((event) => (
                  <div key={event.id} className="card py-3 px-3">
                    <div className="text-xs text-text-secondary mb-1">
                      {event.isAllDay
                        ? "終日"
                        : new Date(event.start).toLocaleTimeString("ja-JP", {
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: false,
                          })}
                    </div>
                    <p className="text-sm text-text-primary line-clamp-2">
                      {event.summary}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card py-3 px-3">
                <p className="text-sm text-text-secondary">予定なし</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 待ち解除ダイアログ */}
      <WaitingReleaseDialog
        task={selectedWaitingTask}
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        onRelease={handleReleaseWaiting}
      />

      {/* 集中モード */}
      {focusTask && (
        <FocusMode
          task={focusTask}
          isOpen={isFocusModeOpen}
          onClose={handleCloseFocusMode}
          onComplete={handleCompleteTask}
          onWaiting={handleSetWaiting}
        />
      )}
    </div>
  );
}

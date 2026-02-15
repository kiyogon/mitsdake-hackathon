/**
 * DailyFocusPanel - 今やる3つだけ + 待ち中 + スケジュール
 * Phase 35: app/page.tsx から分離
 */

import { ProjectTag } from "@/types/database";
import { FocusCard, FocusCardTask } from "@/components/home/FocusCard";
import { AIButton } from "@/components/ui/AIButton";

/**
 * DailyFocusPanelが必要とする最小限のTask型
 * FocusCardTaskを拡張してproject_tag_id, statusを追加
 */
export interface DailyFocusTask extends FocusCardTask {
  status: string;
  project_tag_id?: string | null;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

interface DailyFocusPanelProps<T extends DailyFocusTask> {
  /** フォーカス対象のタスク（T12-05: 可変表示、空カードなし） */
  focusSlots: T[];
  /** 待ち中タスク */
  waitingTasks: T[];
  /** 今後の予定 */
  upcomingEvents: CalendarEvent[];
  /** カレンダーソース */
  calendarSource: string;
  /** 案件タグ一覧 */
  projectTags: ProjectTag[];
  /** 案件タグマップ（ID -> ProjectTag） */
  projectTagMap: Map<string, ProjectTag>;
  /** 選択中のタグID（null = All） */
  selectedTagId: string | null;
  /** アクティブなフォーカス数（フィルタ適用後） */
  activeFocusCount: number;
  /** 再提案中フラグ */
  isReproposing: boolean;
  /** 再提案完了フラグ */
  reproposeDone: boolean;
  /** タグ選択ハンドラ */
  onSelectTag: (tagId: string | null) => void;
  /** 再提案ハンドラ */
  onRepropose: () => void;
  /** 集中するクリックハンドラ */
  onFocusClick: (task: T) => void;
  /** カードクリックハンドラ（詳細表示） */
  onCardClick: (task: T) => void;
  /** 待ち解除ハンドラ */
  onReleaseWaiting: (taskId: string) => void;
}

export function DailyFocusPanel<T extends DailyFocusTask>({
  focusSlots,
  waitingTasks,
  upcomingEvents,
  calendarSource,
  projectTags,
  projectTagMap,
  selectedTagId,
  activeFocusCount,
  isReproposing,
  reproposeDone,
  onSelectTag,
  onRepropose,
  onFocusClick,
  onCardClick,
  onReleaseWaiting,
}: DailyFocusPanelProps<T>) {
  return (
    <div className="w-full p-4">
      {/* 今やる3つだけ */}
      <div className="mb-4">
        <div className="flex justify-between items-center mb-2 gap-2">
          <h3 className="text-lg font-bold text-text-primary leading-tight whitespace-nowrap">
            今やる3つだけ
          </h3>
          <AIButton
            onClick={onRepropose}
            disabled={isReproposing || reproposeDone}
            size="sm"
            className="flex-shrink-0"
          >
            {isReproposing ? "提案中..." : reproposeDone ? "更新完了" : "AIで再提案"}
          </AIButton>
        </div>

        {/* 案件タグチップ */}
        {projectTags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              onClick={() => onSelectTag(null)}
              className={`text-xs px-3 py-1 rounded-full transition-colors ${
                selectedTagId === null
                  ? 'bg-terracotta text-white'
                  : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
              }`}
            >
              All
            </button>
            {projectTags.map((tag) => (
              <button
                key={tag.id}
                onClick={() => onSelectTag(tag.id)}
                className={`text-xs px-3 py-1 rounded-full transition-colors ${
                  selectedTagId === tag.id
                    ? 'text-white'
                    : 'hover:opacity-80'
                }`}
                style={{
                  backgroundColor: selectedTagId === tag.id ? tag.color : `${tag.color}20`,
                  color: selectedTagId === tag.id ? 'white' : tag.color,
                }}
              >
                {tag.name}
              </button>
            ))}
            <button
              onClick={() => onSelectTag('untagged')}
              className={`text-xs px-3 py-1 rounded-full transition-colors ${
                selectedTagId === 'untagged'
                  ? 'bg-gray-500 text-white'
                  : 'bg-gray-100 text-text-secondary hover:bg-gray-200'
              }`}
            >
              未分類
            </button>
          </div>
        )}

        {/* T12-05: 可変表示カード（空カードなし） */}
        <div className="space-y-2">
          {focusSlots.map((task, index) => {
            const taskTagId = task.project_tag_id;
            const projectTag = taskTagId ? projectTagMap.get(taskTagId) : null;
            return (
              <FocusCard
                key={task.id}
                task={task}
                position={index + 1}
                onFocusClick={onFocusClick}
                onCardClick={onCardClick}
                projectTag={projectTag}
              />
            );
          })}
        </div>

        {/* 未設定時の案内メッセージ */}
        {!selectedTagId && focusSlots.length === 0 && (
          <p className="text-sm text-text-secondary text-center py-4">
            「AIで再提案」をクリックして今日のやることを選びましょう
          </p>
        )}

        {/* フィルタリング時のヒント */}
        {selectedTagId && activeFocusCount === 0 && (
          <p className="text-sm text-text-secondary text-center py-4">
            このタグのやることがありません
          </p>
        )}
      </div>

      {/* 待ち中 & スケジュール（2カラム） */}
      <div className="grid grid-cols-2 gap-3">
        {/* 待ちリスト */}
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-text-primary mb-2">
            待ちリスト
            {waitingTasks.length > 0 && (
              <span className="ml-1 text-text-secondary">({waitingTasks.length})</span>
            )}
          </h3>
          {waitingTasks.length > 0 ? (
            <div className="space-y-1">
              {waitingTasks.slice(0, 3).map((task) => {
                const taskTagId = task?.project_tag_id;
                const taskTag = taskTagId ? projectTagMap.get(taskTagId) : null;
                return (
                  <div key={task.id} className="text-xs text-text-secondary">
                    {taskTag && (
                      <span
                        className="text-xs px-1 py-0.5 rounded mr-1"
                        style={{ backgroundColor: `${taskTag.color}20`, color: taskTag.color, fontSize: '10px' }}
                      >
                        {taskTag.name}
                      </span>
                    )}
                    <button
                      onClick={() => onReleaseWaiting(task.id)}
                      className="hover:text-terracotta text-left"
                    >
                      ・{task.title}
                    </button>
                  </div>
                );
              })}
              {waitingTasks.length > 3 && (
                <p className="text-xs text-text-secondary">
                  +{waitingTasks.length - 3}件
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-text-secondary">なし</p>
          )}
        </div>

        {/* 今日の予定 */}
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-text-primary mb-2">
            今日の予定
            {calendarSource === "google" && (
              <span className="ml-1 text-terracotta">●</span>
            )}
          </h3>
          {upcomingEvents.length > 0 ? (
            <div className="space-y-1">
              {upcomingEvents.slice(0, 3).map((event) => (
                <div key={event.id} className="text-xs text-text-secondary">
                  ・{event.isAllDay
                    ? ""
                    : new Date(event.start).toLocaleTimeString("ja-JP", {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }) + " "}
                  {event.summary}
                </div>
              ))}
              {upcomingEvents.length > 3 && (
                <p className="text-xs text-text-secondary">
                  +{upcomingEvents.length - 3}件
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-text-secondary">なし</p>
          )}
        </div>
      </div>
    </div>
  );
}

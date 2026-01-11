/**
 * Google Calendar API連携
 */

export interface CalendarEvent {
  id: string;
  summary: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
}

export interface CalendarInfo {
  id: string;
  summary: string;
  primary: boolean;
}

const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";

/**
 * ユーザーのカレンダー一覧を取得
 */
export async function getCalendarList(
  accessToken: string
): Promise<CalendarInfo[]> {
  const response = await fetch(`${CALENDAR_API_BASE}/users/me/calendarList`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Calendar list API error:", response.status, errorText);
    throw new Error(`Calendar list fetch failed: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return (data.items || []).map(
    (item: { id: string; summary: string; primary?: boolean }) => ({
      id: item.id,
      summary: item.summary,
      primary: item.primary || false,
    })
  );
}

/**
 * 今日のイベントを取得
 */
export async function getTodayEvents(
  accessToken: string,
  calendarId: string = "primary"
): Promise<CalendarEvent[]> {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );

  const params = new URLSearchParams({
    timeMin: startOfDay.toISOString(),
    timeMax: endOfDay.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
  });

  const response = await fetch(
    `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(
      calendarId
    )}/events?${params}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Calendar events API error:", response.status, errorText);
    throw new Error(`Calendar events fetch failed: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return (data.items || []).map(
    (item: {
      id: string;
      summary?: string;
      start: { dateTime?: string; date?: string };
      end: { dateTime?: string; date?: string };
    }) => ({
      id: item.id,
      summary: item.summary || "(タイトルなし)",
      start: new Date(item.start.dateTime || item.start.date!),
      end: new Date(item.end.dateTime || item.end.date!),
      isAllDay: !item.start.dateTime,
    })
  );
}

/**
 * 複数カレンダーから今日のイベントを取得
 */
export async function getTodayEventsFromMultipleCalendars(
  accessToken: string,
  calendarIds: string[] = ["primary"]
): Promise<CalendarEvent[]> {
  const allEvents: CalendarEvent[] = [];

  for (const calendarId of calendarIds) {
    try {
      const events = await getTodayEvents(accessToken, calendarId);
      allEvents.push(...events);
    } catch (error) {
      console.error(`Failed to fetch events from ${calendarId}:`, error);
    }
  }

  // 開始時刻でソート
  return allEvents.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/**
 * 時刻をフォーマット（HH:MM形式）
 */
export function formatEventTime(date: Date): string {
  return date.toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

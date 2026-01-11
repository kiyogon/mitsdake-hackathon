import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/server";
import {
  getTodayEventsFromMultipleCalendars,
  getCalendarList,
} from "@/lib/google/calendar";
import { getValidAccessToken } from "@/lib/google/token";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    // 有効なアクセストークンを取得（必要に応じてリフレッシュ）
    const accessToken = await getValidAccessToken(userId);

    if (!accessToken) {
      console.log("No valid Google access token available, using mock data");
      // トークンなしの場合はモックデータを返す
      return NextResponse.json({
        events: getMockEvents(),
        source: "mock",
        reason: "no_token",
      });
    }

    // カレンダーIDをクエリパラメータから取得（デフォルトはprimary）
    const calendarIds =
      request.nextUrl.searchParams.get("calendars")?.split(",") || ["primary"];

    console.log("Fetching calendar events with valid token");

    const events = await getTodayEventsFromMultipleCalendars(
      accessToken,
      calendarIds
    );

    console.log(`Fetched ${events.length} events from Google Calendar`);

    return NextResponse.json({
      events: events.map((e) => ({
        id: e.id,
        summary: e.summary,
        start: e.start.toISOString(),
        end: e.end.toISOString(),
        isAllDay: e.isAllDay,
      })),
      source: "google",
    });
  } catch (error) {
    console.error("Calendar events error:", error);
    // エラー時はモックデータを返す
    return NextResponse.json({
      events: getMockEvents(),
      source: "mock",
      error: "Failed to fetch calendar events",
    });
  }
}

// カレンダー一覧取得
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    // 有効なアクセストークンを取得（必要に応じてリフレッシュ）
    const accessToken = await getValidAccessToken(userId);

    if (!accessToken) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const calendars = await getCalendarList(accessToken);

    return NextResponse.json({ calendars });
  } catch (error) {
    console.error("Calendar list error:", error);
    return NextResponse.json(
      { error: "Failed to fetch calendars" },
      { status: 500 }
    );
  }
}

// モックデータ
function getMockEvents() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  return [
    {
      id: "mock-1",
      summary: "週次ミーティング",
      start: new Date(today.getTime() + 10 * 60 * 60 * 1000).toISOString(), // 10:00
      end: new Date(today.getTime() + 11 * 60 * 60 * 1000).toISOString(), // 11:00
      isAllDay: false,
    },
    {
      id: "mock-2",
      summary: "クライアント打合せ",
      start: new Date(today.getTime() + 14 * 60 * 60 * 1000).toISOString(), // 14:00
      end: new Date(today.getTime() + 15 * 60 * 60 * 1000).toISOString(), // 15:00
      isAllDay: false,
    },
  ];
}

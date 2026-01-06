import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  getTodayEventsFromMultipleCalendars,
  getCalendarList,
} from "@/lib/google/calendar";

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      }
    );

    // セッション取得
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.provider_token) {
      // 未認証またはトークンなしの場合はモックデータを返す
      return NextResponse.json({
        events: getMockEvents(),
        source: "mock",
      });
    }

    const accessToken = session.provider_token;

    // カレンダーIDをクエリパラメータから取得（デフォルトはprimary）
    const calendarIds =
      request.nextUrl.searchParams.get("calendars")?.split(",") || ["primary"];

    const events = await getTodayEventsFromMultipleCalendars(
      accessToken,
      calendarIds
    );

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
export async function POST() {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.provider_token) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const calendars = await getCalendarList(session.provider_token);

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

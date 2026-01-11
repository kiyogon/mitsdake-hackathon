import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";

// 単一ユーザー前提のユーザーID
const DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000001";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  console.log("Auth callback received, code:", code ? "present" : "missing");

  if (code) {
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

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error("Auth callback error:", error);
      // エラー時もメイン画面にリダイレクト
      return NextResponse.redirect(requestUrl.origin);
    }

    console.log("Session exchange result:", {
      hasSession: !!data.session,
      hasProviderToken: !!data.session?.provider_token,
      hasProviderRefreshToken: !!data.session?.provider_refresh_token,
      expiresAt: data.session?.expires_at,
    });

    // provider_tokenをDBに保存（Supabase SSRはCookieに保存しないため）
    if (data.session?.provider_token) {
      // Googleトークンの有効期限は通常1時間
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

      const { error: updateError } = await supabaseAdmin
        .from("users")
        .update({
          google_access_token: data.session.provider_token,
          google_refresh_token: data.session.provider_refresh_token || null,
          google_token_expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", DEFAULT_USER_ID);

      if (updateError) {
        console.error("Failed to save Google tokens:", updateError);
      } else {
        console.log("Successfully stored Google tokens for user:", DEFAULT_USER_ID);
        console.log("Token expires at:", expiresAt);
        console.log("Has refresh token:", !!data.session.provider_refresh_token);
      }
    } else {
      console.warn("No provider_token in session after exchange");
    }
  }

  // 認証成功後はメイン画面にリダイレクト
  return NextResponse.redirect(requestUrl.origin);
}

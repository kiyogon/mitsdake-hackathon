import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";

// デフォルトタグ
const DEFAULT_TAGS = [
  "コーディング",
  "画像",
  "動画",
  "プロンプト",
  "その他AI",
  "料理",
  "その他",
];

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
      // エラー時はログインページにリダイレクト
      const url = new URL("/login", requestUrl.origin);
      url.searchParams.set("error", "access_denied");
      return NextResponse.redirect(url);
    }

    console.log("Session exchange result:", {
      hasSession: !!data.session,
      hasProviderToken: !!data.session?.provider_token,
      hasProviderRefreshToken: !!data.session?.provider_refresh_token,
      expiresAt: data.session?.expires_at,
    });

    // ユーザーIDを取得
    const userId = data.session?.user?.id;
    if (!userId) {
      console.error("No user ID in session");
      return NextResponse.redirect(requestUrl.origin);
    }

    // ユーザーレコードをupsert（初回ログイン時に作成）
    const { data: existingUser } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("id", userId)
      .single();

    const isNewUser = !existingUser;

    // Googleトークンの有効期限は通常1時間
    const expiresAt = data.session?.provider_token
      ? new Date(Date.now() + 3600 * 1000).toISOString()
      : null;

    const { error: upsertError } = await supabaseAdmin.from("users").upsert(
      {
        id: userId,
        google_account_id: data.session?.user?.user_metadata?.sub || null,
        name: data.session?.user?.user_metadata?.name || "User",
        google_access_token: data.session?.provider_token || null,
        google_refresh_token: data.session?.provider_refresh_token || null,
        google_token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (upsertError) {
      console.error("Failed to upsert user:", upsertError);
    } else {
      console.log("Successfully upserted user:", userId, isNewUser ? "(new)" : "(existing)");
    }

    // 新規ユーザーの場合、デフォルトタグを作成
    if (isNewUser) {
      const tagsToInsert = DEFAULT_TAGS.map((name) => ({
        name,
        user_id: userId,
      }));

      const { error: tagsError } = await supabaseAdmin.from("tags").insert(tagsToInsert);

      if (tagsError) {
        console.error("Failed to create default tags:", tagsError);
      } else {
        console.log("Created default tags for new user:", userId);
      }

      // 新規ユーザー用のメモレコードを作成
      const { error: memoError } = await supabaseAdmin.from("memos").insert({
        user_id: userId,
        sorted: "",
        unsorted: "",
      });

      if (memoError) {
        console.error("Failed to create memo record:", memoError);
      }

      // 新規ユーザー用のuser_profilesレコードを作成
      const { error: profileError } = await supabaseAdmin.from("user_profiles").insert({
        user_id: userId,
        profile_memo: "",
        profile_summary: "",
      });

      if (profileError) {
        console.error("Failed to create user profile:", profileError);
      }
    }

    if (data.session?.provider_token) {
      console.log("Token expires at:", expiresAt);
      console.log("Has refresh token:", !!data.session.provider_refresh_token);
    } else {
      console.warn("No provider_token in session after exchange");
    }
  }

  // 認証成功後はメイン画面にリダイレクト
  return NextResponse.redirect(requestUrl.origin);
}

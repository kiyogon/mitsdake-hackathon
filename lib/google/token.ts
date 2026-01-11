/**
 * Google OAuth トークン管理
 */

import { supabaseAdmin } from "@/lib/supabase/server";

const DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000001";

interface TokenData {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
}

interface RefreshResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope?: string;
  refresh_token?: string;
}

/**
 * DBからGoogleトークンを取得
 */
export async function getGoogleTokens(): Promise<TokenData> {
  const { data: user, error } = await supabaseAdmin
    .from("users")
    .select("google_access_token, google_refresh_token, google_token_expires_at")
    .eq("id", DEFAULT_USER_ID)
    .single();

  if (error) {
    console.error("Failed to fetch Google tokens:", error);
    return { accessToken: null, refreshToken: null, expiresAt: null };
  }

  return {
    accessToken: user?.google_access_token || null,
    refreshToken: user?.google_refresh_token || null,
    expiresAt: user?.google_token_expires_at || null,
  };
}

/**
 * トークンが期限切れかどうかをチェック
 */
export function isTokenExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return true;

  const expiresDate = new Date(expiresAt);
  const now = new Date();

  // 5分のバッファを持たせる
  const bufferMs = 5 * 60 * 1000;
  return expiresDate.getTime() - bufferMs < now.getTime();
}

/**
 * リフレッシュトークンを使って新しいアクセストークンを取得
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresAt: string } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error("Google OAuth credentials not configured");
    return null;
  }

  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Token refresh failed:", response.status, errorText);
      return null;
    }

    const data: RefreshResponse = await response.json();

    // 新しい有効期限を計算
    const expiresAt = new Date(
      Date.now() + data.expires_in * 1000
    ).toISOString();

    // DBを更新
    const { error: updateError } = await supabaseAdmin
      .from("users")
      .update({
        google_access_token: data.access_token,
        google_token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", DEFAULT_USER_ID);

    if (updateError) {
      console.error("Failed to update tokens in DB:", updateError);
    }

    console.log("Successfully refreshed Google access token");

    return {
      accessToken: data.access_token,
      expiresAt,
    };
  } catch (error) {
    console.error("Token refresh error:", error);
    return null;
  }
}

/**
 * 有効なアクセストークンを取得（必要に応じてリフレッシュ）
 */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = await getGoogleTokens();

  // アクセストークンがない場合
  if (!tokens.accessToken) {
    console.log("No Google access token found");
    return null;
  }

  // トークンが期限切れでない場合はそのまま返す
  if (!isTokenExpired(tokens.expiresAt)) {
    console.log("Using existing access token");
    return tokens.accessToken;
  }

  console.log("Access token expired, attempting refresh");

  // リフレッシュトークンがない場合
  if (!tokens.refreshToken) {
    console.log("No refresh token available");
    return null;
  }

  // リフレッシュを試みる
  const refreshed = await refreshAccessToken(tokens.refreshToken);
  return refreshed?.accessToken || null;
}

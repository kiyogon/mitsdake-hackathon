import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getGoogleTokens, isTokenExpired } from "@/lib/google/token";

const DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000001";

/**
 * GET: Googleトークンの状態を確認（デバッグ用）
 */
export async function GET() {
  try {
    const tokens = await getGoogleTokens();

    const status = {
      hasAccessToken: !!tokens.accessToken,
      hasRefreshToken: !!tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      isExpired: isTokenExpired(tokens.expiresAt),
      accessTokenPreview: tokens.accessToken
        ? `${tokens.accessToken.substring(0, 20)}...`
        : null,
      refreshTokenPreview: tokens.refreshToken
        ? `${tokens.refreshToken.substring(0, 20)}...`
        : null,
    };

    return NextResponse.json({
      status,
      message: status.hasAccessToken
        ? status.isExpired
          ? "Token exists but expired - needs refresh"
          : "Token is valid"
        : "No access token - needs login",
    });
  } catch (error) {
    console.error("Debug token error:", error);
    return NextResponse.json(
      { error: "Failed to check token status" },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Googleトークンをクリア（デバッグ用）
 */
export async function DELETE() {
  try {
    await supabaseAdmin
      .from("users")
      .update({
        google_access_token: null,
        google_refresh_token: null,
        google_token_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", DEFAULT_USER_ID);

    return NextResponse.json({ message: "Tokens cleared" });
  } catch (error) {
    console.error("Debug clear token error:", error);
    return NextResponse.json(
      { error: "Failed to clear tokens" },
      { status: 500 }
    );
  }
}

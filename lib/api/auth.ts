import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

// API 認証ラッパー（既存の requireAuth を使用）
export async function withAuth<T>(
  request: NextRequest,
  handler: (userId: string) => Promise<T>
): Promise<NextResponse> {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;
    const userId = auth.userId;

    const result = await handler(userId);
    return NextResponse.json(result);
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

// Supabase Admin クライアントをエクスポート
export { supabaseAdmin };

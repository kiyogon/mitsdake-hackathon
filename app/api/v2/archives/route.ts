import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: アーカイブ一覧取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const { data: userRecord } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('google_account_id', authUserId)
      .single();

    if (!userRecord) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'ユーザーが見つかりません' } },
        { status: 404 }
      );
    }

    const userId = userRecord.id;
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status'); // 'completed' | 'deleted' | 'auto_archived' | null

    let query = supabaseAdmin
      .from('archives')
      .select('*')
      .eq('user_id', userId)
      .order('archived_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data: archives, error } = await query;

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { archives: archives || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/archives error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

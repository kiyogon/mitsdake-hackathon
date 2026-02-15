import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: アーカイブ一覧取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const archiveReason = searchParams.get('archive_reason'); // 'completed' | 'forgotten' | null
    const sourceType = searchParams.get('source_type'); // 'todo' | 'note' | 'candidate' | null

    let query = supabaseAdmin
      .from('archives')
      .select('*')
      .eq('user_id', userId)
      .order('archived_at', { ascending: false });

    if (archiveReason) {
      query = query.eq('archive_reason', archiveReason);
    }
    if (sourceType) {
      if (sourceType === 'todo') {
        // source_type=todo の場合、candidate も含める（UI上「やるかも」として統合表示）
        query = query.in('source_type', ['todo', 'candidate']);
      } else {
        query = query.eq('source_type', sourceType);
      }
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

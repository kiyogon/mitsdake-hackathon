import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: 雑メモ取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { data: memo } = await supabaseAdmin
      .from('raw_memos')
      .select('*')
      .eq('user_id', userId)
      .single();

    return NextResponse.json({
      success: true,
      data: { memo: memo || { user_id: userId, content: '', updated_at: new Date().toISOString() } },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/memo error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: 雑メモ更新
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const body = await request.json();
    const { content } = body;

    // H1修正: contentの型検証（string以外は400を返す）
    if (typeof content !== 'string') {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'contentは文字列で指定してください' } },
        { status: 400 }
      );
    }

    const { data: memo, error } = await supabaseAdmin
      .from('raw_memos')
      .upsert({
        user_id: userId,
        content: content,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: memo,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('PUT /api/v2/memo error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

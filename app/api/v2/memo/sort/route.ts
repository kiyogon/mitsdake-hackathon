import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { sortMemoWithAI } from '@/lib/ai/gemini-v2';
import type { UserProfile } from '@/types/database';

/**
 * POST: AI整理提案実行
 */
export async function POST(request: NextRequest) {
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

    // 雑メモを取得
    const { data: memo } = await supabaseAdmin
      .from('raw_memos')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (!memo || !memo.content?.trim()) {
      return NextResponse.json({
        success: false,
        error: { code: 'EMPTY_MEMO', message: '雑メモが空です' },
      }, { status: 400 });
    }

    // ユーザープロファイルを取得
    const { data: profile } = await supabaseAdmin
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Gemini API で整理提案
    const candidates = await sortMemoWithAI(memo.content, profile as UserProfile | null);

    // sorting_candidates_v2 に保存
    const { data: savedCandidates, error: insertError } = await supabaseAdmin
      .from('sorting_candidates_v2')
      .insert(candidates.map(c => ({
        user_id: userId,
        original_text: c.original_text,
        kind: c.kind,
        title: c.title,
        suggested_due_date: c.suggested_due_date,
        status: 'pending',
      })))
      .select();

    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      data: { candidates: savedCandidates || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/memo/sort error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

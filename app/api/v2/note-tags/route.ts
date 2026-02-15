import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import type { NoteTag } from '@/types/database';

/**
 * GET: ノートタグ一覧取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { data: noteTags, error } = await supabaseAdmin
      .from('note_tags')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { note_tags: noteTags || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/note-tags error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * POST: ノートタグ作成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();
    const { name, color } = body;

    if (!name) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_INPUT', message: 'タグ名は必須です' } },
        { status: 400 }
      );
    }

    const { data: noteTag, error } = await supabaseAdmin
      .from('note_tags')
      .insert({
        user_id: userId,
        name,
        color: color || '#6B7280',
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { success: false, error: { code: 'DUPLICATE_NAME', message: '同じ名前のタグが既に存在します' } },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json({
      success: true,
      data: { note_tag: noteTag as NoteTag },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/note-tags error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

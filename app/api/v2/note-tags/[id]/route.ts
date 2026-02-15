import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import type { NoteTag } from '@/types/database';

/**
 * GET: ノートタグ詳細取得
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tagId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { data: noteTag, error } = await supabaseAdmin
      .from('note_tags')
      .select('*')
      .eq('id', tagId)
      .eq('user_id', userId)
      .single();

    if (error || !noteTag) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'ノートタグが見つかりません' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { note_tag: noteTag as NoteTag },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/note-tags/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: ノートタグ更新
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tagId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const body = await request.json();
    const { name, color } = body;

    const updateData: Record<string, string> = {};
    if (name !== undefined) updateData.name = name;
    if (color !== undefined) updateData.color = color;

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_INPUT', message: '更新するフィールドがありません' } },
        { status: 400 }
      );
    }

    const { data: noteTag, error } = await supabaseAdmin
      .from('note_tags')
      .update(updateData)
      .eq('id', tagId)
      .eq('user_id', userId)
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
    console.error('PUT /api/v2/note-tags/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * DELETE: ノートタグ削除
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tagId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    // 削除（note_tag_linksはCASCADEで自動削除）
    const { error } = await supabaseAdmin
      .from('note_tags')
      .delete()
      .eq('id', tagId)
      .eq('user_id', userId);

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { deleted: true },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('DELETE /api/v2/note-tags/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

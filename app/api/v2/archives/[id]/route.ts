import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: アーカイブ詳細取得
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;

    const { data: archive, error } = await supabaseAdmin
      .from('archives')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !archive) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'アーカイブが見つかりません' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { archive },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/archives/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * POST: アーカイブから復元
 * source_type に基づいて復元先を決定:
 * - todo → todosテーブルに復元（status=active）
 * - note → notesテーブルに復元
 * - candidate → 雑メモに戻す
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;

    // アーカイブを取得
    const { data: archive, error: fetchError } = await supabaseAdmin
      .from('archives')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (fetchError || !archive) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'アーカイブが見つかりません' } },
        { status: 404 }
      );
    }

    if (archive.source_type === 'todo') {
      // todosテーブルに復元（activeとして）
      const { data: restoredTodo, error: insertError } = await supabaseAdmin
        .from('todos')
        .insert({
          user_id: userId,
          title: archive.title,
          status: 'active',
          next_step: archive.next_step,
          due_date: archive.due_date,
          estimate_min: archive.estimate_min,
          project_tag_id: archive.project_tag_id,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      // アーカイブを削除
      await supabaseAdmin.from('archives').delete().eq('id', id);

      return NextResponse.json({
        success: true,
        data: { restored_to: 'todo', todo: restoredTodo },
        meta: { timestamp: new Date().toISOString() }
      });

    } else if (archive.source_type === 'note') {
      // notesテーブルに復元
      const { data: restoredNote, error: insertError } = await supabaseAdmin
        .from('notes')
        .insert({
          user_id: userId,
          content: archive.title,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await supabaseAdmin.from('archives').delete().eq('id', id);

      return NextResponse.json({
        success: true,
        data: { restored_to: 'note', note: restoredNote },
        meta: { timestamp: new Date().toISOString() }
      });

    } else {
      // candidate → 雑メモに戻す
      const { data: rawMemo } = await supabaseAdmin
        .from('raw_memos')
        .select('*')
        .eq('user_id', userId)
        .single();

      const currentContent = rawMemo?.content || '';
      const newContent = currentContent
        ? `${currentContent}\n${archive.title}`
        : archive.title;

      if (rawMemo) {
        await supabaseAdmin
          .from('raw_memos')
          .update({ content: newContent })
          .eq('user_id', userId);
      } else {
        await supabaseAdmin
          .from('raw_memos')
          .insert({ user_id: userId, content: archive.title });
      }

      await supabaseAdmin.from('archives').delete().eq('id', id);

      return NextResponse.json({
        success: true,
        data: { restored_to: 'memo', memo_content: archive.title },
        meta: { timestamp: new Date().toISOString() }
      });
    }
  } catch (error) {
    console.error('POST /api/v2/archives/[id] (restore) error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * DELETE: アーカイブ完全削除（物理削除）
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;

    const { error } = await supabaseAdmin
      .from('archives')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { deleted: true },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('DELETE /api/v2/archives/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

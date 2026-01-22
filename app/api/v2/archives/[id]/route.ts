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
  const authUserId = auth.userId;

  try {
    const { id } = await params;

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
 * - previous_status が active/waiting/someday → その状態へ戻す
 * - それ以外 → 雑メモへ戻す
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const { id } = await params;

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

    const previousStatus = archive.previous_status as 'active' | 'waiting' | 'someday' | null;

    // previous_status が有効な場合は todo として復元
    if (previousStatus && ['active', 'waiting', 'someday'].includes(previousStatus)) {
      // todosテーブルに復元
      const { data: restoredTodo, error: insertError } = await supabaseAdmin
        .from('todos')
        .insert({
          user_id: userId,
          title: archive.title,
          status: previousStatus === 'someday' ? 'active' : previousStatus, // somedayはactiveとして扱う
          next_step: archive.next_step,
          due_date: archive.due_date,
          estimate_min: archive.estimate_min,
          project_tag_id: archive.project_tag_id,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      // アーカイブを削除
      const { error: deleteError } = await supabaseAdmin
        .from('archives')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;

      return NextResponse.json({
        success: true,
        data: {
          restored_to: 'todo',
          todo: restoredTodo
        },
        meta: { timestamp: new Date().toISOString() }
      });
    } else {
      // previous_status がない場合は雑メモに戻す
      const { data: rawMemo, error: memoFetchError } = await supabaseAdmin
        .from('raw_memos')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (memoFetchError && memoFetchError.code !== 'PGRST116') {
        throw memoFetchError;
      }

      const currentContent = rawMemo?.content || '';
      const newContent = currentContent
        ? `${currentContent}\n${archive.title}`
        : archive.title;

      if (rawMemo) {
        const { error: updateError } = await supabaseAdmin
          .from('raw_memos')
          .update({ content: newContent })
          .eq('user_id', userId);

        if (updateError) throw updateError;
      } else {
        const { error: insertMemoError } = await supabaseAdmin
          .from('raw_memos')
          .insert({
            user_id: userId,
            content: archive.title,
          });

        if (insertMemoError) throw insertMemoError;
      }

      // アーカイブを削除
      const { error: deleteError } = await supabaseAdmin
        .from('archives')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;

      return NextResponse.json({
        success: true,
        data: {
          restored_to: 'memo',
          memo_content: archive.title
        },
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
 * DELETE: アーカイブ完全削除
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const { id } = await params;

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

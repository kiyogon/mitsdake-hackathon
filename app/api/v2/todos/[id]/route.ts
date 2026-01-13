import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: やること詳細取得
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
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

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('id', todoId)
      .eq('user_id', userRecord.id)
      .single();

    if (error || !todo) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'やることが見つかりません' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { todo },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: やること更新
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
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

    const body = await request.json();
    const { title, due_date, estimate_min, next_step, status } = body;

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      last_action_at: new Date().toISOString(),
    };

    if (title !== undefined) updateData.title = title;
    if (due_date !== undefined) updateData.due_date = due_date;
    if (estimate_min !== undefined) updateData.estimate_min = estimate_min;
    if (next_step !== undefined) updateData.next_step = next_step;
    if (status !== undefined) updateData.status = status;

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .update(updateData)
      .eq('id', todoId)
      .eq('user_id', userRecord.id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: todo,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('PUT /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * DELETE: やること削除
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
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

    const now = new Date().toISOString();

    // 1. todo のステータスを deleted に更新
    const { data: todo, error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        status: 'deleted',
        deleted_at: now,
        updated_at: now,
      })
      .eq('id', todoId)
      .eq('user_id', userRecord.id)
      .select()
      .single();

    if (updateError) throw updateError;

    // 2. archive に挿入
    await supabaseAdmin.from('archives').insert({
      user_id: userRecord.id,
      todo_id: todoId,
      title: todo.title,
      status: 'deleted',
      archived_at: now,
    });

    return NextResponse.json({
      success: true,
      data: { deleted: true },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('DELETE /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import type { ProjectTag } from '@/types/database';

/**
 * GET: 案件タグ一覧取得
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

    const { data: projectTags, error } = await supabaseAdmin
      .from('project_tags')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { project_tags: projectTags || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/project-tags error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * POST: 案件タグ作成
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
    const body = await request.json();
    const { name, color, sort_order } = body;

    if (!name) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_INPUT', message: 'タグ名は必須です' } },
        { status: 400 }
      );
    }

    const { data: projectTag, error } = await supabaseAdmin
      .from('project_tags')
      .insert({
        user_id: userId,
        name,
        color: color || '#3B82F6',
        sort_order: sort_order || 0,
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
      data: { project_tag: projectTag as ProjectTag },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/project-tags error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

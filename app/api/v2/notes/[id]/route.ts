import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: ノート詳細取得
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: noteId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { data: note, error } = await supabaseAdmin
      .from('notes')
      .select('*')
      .eq('id', noteId)
      .eq('user_id', userId)
      .single();

    if (error || !note) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'ノートが見つかりません' } },
        { status: 404 }
      );
    }

    // タグ情報を取得
    const [tagResult, projectTagResult] = await Promise.all([
      supabaseAdmin.from('note_tag_links').select('tag_id').eq('note_id', noteId),
      supabaseAdmin.from('note_project_tag_links').select('project_tag_id').eq('note_id', noteId),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        note: {
          ...note,
          tag_ids: (tagResult.data || []).map(l => l.tag_id),
          project_tag_ids: (projectTagResult.data || []).map(l => l.project_tag_id),
        }
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/notes/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: ノート更新
 * project_tag_ids（案件タグ複数）とtag_ids（ノートタグ）に対応
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: noteId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const body = await request.json();
    const { content, pinned, project_tag_ids, tag_ids } = body;

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (content !== undefined) updateData.content = content;
    if (pinned !== undefined) updateData.pinned = pinned;

    const { data: note, error } = await supabaseAdmin
      .from('notes')
      .update(updateData)
      .eq('id', noteId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    // 案件タグリンクの更新（project_tag_idsが指定された場合のみ）
    let currentProjectTagIds: string[] = [];
    if (project_tag_ids !== undefined && Array.isArray(project_tag_ids)) {
      await supabaseAdmin
        .from('note_project_tag_links')
        .delete()
        .eq('note_id', noteId);

      if (project_tag_ids.length > 0) {
        const links = project_tag_ids.map((tagId: string) => ({
          note_id: noteId,
          project_tag_id: tagId,
        }));
        await supabaseAdmin.from('note_project_tag_links').insert(links);
      }
      currentProjectTagIds = project_tag_ids;
    } else {
      const { data: links } = await supabaseAdmin
        .from('note_project_tag_links')
        .select('project_tag_id')
        .eq('note_id', noteId);
      currentProjectTagIds = (links || []).map(l => l.project_tag_id);
    }

    // ノートタグリンクの更新（tag_idsが指定された場合のみ）
    let currentTagIds: string[] = [];
    if (tag_ids !== undefined && Array.isArray(tag_ids)) {
      await supabaseAdmin
        .from('note_tag_links')
        .delete()
        .eq('note_id', noteId);

      if (tag_ids.length > 0) {
        const links = tag_ids.map((tagId: string) => ({
          note_id: noteId,
          tag_id: tagId,
        }));
        await supabaseAdmin.from('note_tag_links').insert(links);
      }
      currentTagIds = tag_ids;
    } else {
      const { data: links } = await supabaseAdmin
        .from('note_tag_links')
        .select('tag_id')
        .eq('note_id', noteId);
      currentTagIds = (links || []).map(l => l.tag_id);
    }

    return NextResponse.json({
      success: true,
      data: {
        note: {
          ...note,
          project_tag_ids: currentProjectTagIds,
          tag_ids: currentTagIds,
        }
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('PUT /api/v2/notes/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * DELETE: ノート削除
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: noteId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { error } = await supabaseAdmin
      .from('notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', userId);

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { deleted: true },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('DELETE /api/v2/notes/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

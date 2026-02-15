import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import type { Note } from '@/types/database';

/**
 * GET: ノート一覧取得
 * ノートタグ（tag_ids）と案件タグ（project_tag_ids）を含めて返す
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    // ノート一覧取得
    const { data: notes, error } = await supabaseAdmin
      .from('notes')
      .select('*')
      .eq('user_id', userId)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) throw error;

    const noteIds = (notes || []).map(n => n.id);

    // ノートタグリンク取得（全ノート分）
    let tagLinks: { note_id: string; tag_id: string }[] = [];
    let projectTagLinks: { note_id: string; project_tag_id: string }[] = [];

    if (noteIds.length > 0) {
      const [tagResult, projectTagResult] = await Promise.all([
        supabaseAdmin
          .from('note_tag_links')
          .select('note_id, tag_id')
          .in('note_id', noteIds),
        supabaseAdmin
          .from('note_project_tag_links')
          .select('note_id, project_tag_id')
          .in('note_id', noteIds),
      ]);
      tagLinks = tagResult.data || [];
      projectTagLinks = projectTagResult.data || [];
    }

    // ノートにtag_idsとproject_tag_idsを追加
    const notesWithTags: Note[] = (notes || []).map(note => ({
      ...note,
      tag_ids: tagLinks.filter(l => l.note_id === note.id).map(l => l.tag_id),
      project_tag_ids: projectTagLinks.filter(l => l.note_id === note.id).map(l => l.project_tag_id),
    }));

    return NextResponse.json({
      success: true,
      data: { notes: notesWithTags },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/notes error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * POST: ノート作成
 * project_tag_ids（案件タグ複数）とtag_ids（ノートタグ）に対応
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();
    const { content, pinned, project_tag_ids, tag_ids } = body;

    // ノート作成
    const { data: note, error } = await supabaseAdmin
      .from('notes')
      .insert({
        user_id: userId,
        content: content || '',
        pinned: pinned || false,
      })
      .select()
      .single();

    if (error) throw error;

    // 案件タグリンク作成
    if (project_tag_ids && Array.isArray(project_tag_ids) && project_tag_ids.length > 0) {
      const links = project_tag_ids.map((tagId: string) => ({
        note_id: note.id,
        project_tag_id: tagId,
      }));
      await supabaseAdmin.from('note_project_tag_links').insert(links);
    }

    // ノートタグリンク作成
    if (tag_ids && Array.isArray(tag_ids) && tag_ids.length > 0) {
      const links = tag_ids.map((tagId: string) => ({
        note_id: note.id,
        tag_id: tagId,
      }));
      await supabaseAdmin.from('note_tag_links').insert(links);
    }

    return NextResponse.json({
      success: true,
      data: {
        note: {
          ...note,
          project_tag_ids: project_tag_ids || [],
          tag_ids: tag_ids || [],
        }
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/notes error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

// GET: ナレッジ詳細を取得
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;
    const supabase = supabaseAdmin;

    const { data, error } = await supabase
      .from('knowledge_items')
      .select(`
        *,
        knowledge_tags (
          tags (
            id,
            name
          )
        )
      `)
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'ナレッジが見つかりません' },
          { status: 404 }
        );
      }
      throw error;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dataAny = data as any;
    const result = {
      id: dataAny.id,
      user_id: dataAny.user_id,
      title: dataAny.title,
      url: dataAny.url,
      stage: dataAny.stage,
      created_at: dataAny.created_at,
      updated_at: dataAny.updated_at,
      tags: dataAny.knowledge_tags?.map((kt: { tags: { id: string; name: string } }) => kt.tags).filter(Boolean) ?? [],
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('GET /api/knowledge/[id] error:', error);
    return NextResponse.json(
      { error: 'ナレッジの取得に失敗しました' },
      { status: 500 }
    );
  }
}

// PUT: ナレッジを更新
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { title, url, stage, tagIds } = body;

    // ナレッジが存在するか確認
    const { data: existing, error: fetchError } = await supabase
      .from('knowledge_items')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: 'ナレッジが見つかりません' },
        { status: 404 }
      );
    }

    // ステージの降格は許可しない（trial → proved のみ）
    if (stage && existing.stage === 'proved' && stage === 'trial') {
      return NextResponse.json(
        { error: 'ステージの降格は許可されていません' },
        { status: 400 }
      );
    }

    // ナレッジを更新
    const { data: updated, error: updateError } = await supabase
      .from('knowledge_items')
      .update({
        title: title ?? existing.title,
        url: url !== undefined ? url : existing.url,
        stage: stage ?? existing.stage,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      throw updateError;
    }

    // タグの更新（指定された場合）
    if (tagIds !== undefined) {
      // 既存のタグ関連を削除
      await supabase
        .from('knowledge_tags')
        .delete()
        .eq('knowledge_id', id);

      // 新しいタグ関連を追加
      if (tagIds.length > 0) {
        const tagRelations = tagIds.map((tagId: string) => ({
          knowledge_id: id,
          tag_id: tagId,
        }));

        await supabase.from('knowledge_tags').insert(tagRelations);
      }
    }

    // タグ情報を含めて返す
    const { data: itemWithTags } = await supabase
      .from('knowledge_items')
      .select(`
        *,
        knowledge_tags (
          tags (
            id,
            name
          )
        )
      `)
      .eq('id', id)
      .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const itemAny = itemWithTags as any;
    const result = {
      ...updated,
      tags: itemAny?.knowledge_tags?.map((kt: { tags: { id: string; name: string } }) => kt.tags).filter(Boolean) ?? [],
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('PUT /api/knowledge/[id] error:', error);
    return NextResponse.json(
      { error: 'ナレッジの更新に失敗しました' },
      { status: 500 }
    );
  }
}

// DELETE: ナレッジを削除
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await params;
    const supabase = supabaseAdmin;

    // タグ関連を先に削除
    await supabase.from('knowledge_tags').delete().eq('knowledge_id', id);

    // ナレッジを削除
    const { error } = await supabase
      .from('knowledge_items')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/knowledge/[id] error:', error);
    return NextResponse.json(
      { error: 'ナレッジの削除に失敗しました' },
      { status: 500 }
    );
  }
}

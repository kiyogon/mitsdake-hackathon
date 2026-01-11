import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

// GET: ナレッジ一覧を取得
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const { searchParams } = new URL(request.url);

    // フィルタパラメータ
    const stage = searchParams.get('stage'); // 'trial', 'proved', or null for all
    const tagId = searchParams.get('tagId');

    let query = supabase
      .from('knowledge_items')
      .select(`
        *,
        knowledge_tags (
          tag_id,
          tags (
            id,
            name
          )
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    // ステージでフィルタ
    if (stage && (stage === 'trial' || stage === 'proved')) {
      query = query.eq('stage', stage);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    // タグ情報をフラット化
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const items = (data as any[]).map((item) => ({
      id: item.id,
      user_id: item.user_id,
      title: item.title,
      url: item.url,
      stage: item.stage,
      created_at: item.created_at,
      updated_at: item.updated_at,
      tags: item.knowledge_tags?.map((kt: { tags: { id: string; name: string } }) => kt.tags).filter(Boolean) ?? [],
    }));

    // タグIDでフィルタ（サーバー側でフィルタ）
    let filteredItems = items;
    if (tagId) {
      filteredItems = items.filter((item) =>
        item.tags.some((tag: { id: string }) => tag.id === tagId)
      );
    }

    return NextResponse.json(filteredItems);
  } catch (error) {
    console.error('GET /api/knowledge error:', error);
    return NextResponse.json(
      { error: 'ナレッジの取得に失敗しました' },
      { status: 500 }
    );
  }
}

// POST: ナレッジを作成
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { title, url, stage, tagIds } = body;

    if (!title) {
      return NextResponse.json(
        { error: 'タイトルは必須です' },
        { status: 400 }
      );
    }

    // ナレッジアイテムを作成
    const { data: newItem, error: insertError } = await supabase
      .from('knowledge_items')
      .insert({
        user_id: userId,
        title,
        url: url || null,
        stage: stage || 'trial',
      })
      .select()
      .single();

    if (insertError) {
      throw insertError;
    }

    // タグを関連付け
    if (tagIds && tagIds.length > 0) {
      const tagRelations = tagIds.map((tagId: string) => ({
        knowledge_id: newItem.id,
        tag_id: tagId,
      }));

      const { error: tagError } = await supabase
        .from('knowledge_tags')
        .insert(tagRelations);

      if (tagError) {
        console.error('Tag relation error:', tagError);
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
      .eq('id', newItem.id)
      .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const itemAny = itemWithTags as any;
    const result = {
      ...newItem,
      tags: itemAny?.knowledge_tags?.map((kt: { tags: { id: string; name: string } }) => kt.tags).filter(Boolean) ?? [],
    };

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('POST /api/knowledge error:', error);
    return NextResponse.json(
      { error: 'ナレッジの作成に失敗しました' },
      { status: 500 }
    );
  }
}

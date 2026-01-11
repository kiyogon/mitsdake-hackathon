import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { DEFAULT_TAG_NAMES } from '@/lib/utils/tags';

// GET: タグ一覧を取得
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    const { data, error } = await supabase
      .from('tags')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/tags error:', error);
    return NextResponse.json(
      { error: 'タグの取得に失敗しました' },
      { status: 500 }
    );
  }
}

// POST: タグを作成
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { name } = body;

    if (!name || name.trim() === '') {
      return NextResponse.json(
        { error: 'タグ名は必須です' },
        { status: 400 }
      );
    }

    const normalizedName = name.trim();

    // 既存タグとの重複チェック
    const { data: existing } = await supabase
      .from('tags')
      .select('id')
      .eq('user_id', userId)
      .ilike('name', normalizedName)
      .single();

    if (existing) {
      return NextResponse.json(
        { error: 'このタグ名は既に存在します' },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('tags')
      .insert({
        user_id: userId,
        name: normalizedName,
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error('POST /api/tags error:', error);
    return NextResponse.json(
      { error: 'タグの作成に失敗しました' },
      { status: 500 }
    );
  }
}

// DELETE: タグを削除（クエリパラメータでIDを指定）
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'タグIDが必要です' },
        { status: 400 }
      );
    }

    // タグに関連するナレッジの関連を先に削除
    await supabase.from('knowledge_tags').delete().eq('tag_id', id);

    // タグを削除
    const { error } = await supabase
      .from('tags')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/tags error:', error);
    return NextResponse.json(
      { error: 'タグの削除に失敗しました' },
      { status: 500 }
    );
  }
}

// PUT: デフォルトタグを初期化
export async function PUT(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    // 既存のタグを取得
    const { data: existingTags } = await supabase
      .from('tags')
      .select('name')
      .eq('user_id', userId);

    const existingNames = existingTags?.map((t) => t.name.toLowerCase()) ?? [];

    // 存在しないデフォルトタグを追加
    const tagsToAdd = DEFAULT_TAG_NAMES.filter(
      (name) => !existingNames.includes(name.toLowerCase())
    );

    if (tagsToAdd.length > 0) {
      const { error } = await supabase.from('tags').insert(
        tagsToAdd.map((name) => ({
          user_id: userId,
          name,
        }))
      );

      if (error) {
        throw error;
      }
    }

    // 全タグを返す
    const { data: allTags } = await supabase
      .from('tags')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });

    return NextResponse.json({
      added: tagsToAdd.length,
      tags: allTags,
    });
  } catch (error) {
    console.error('PUT /api/tags error:', error);
    return NextResponse.json(
      { error: 'デフォルトタグの初期化に失敗しました' },
      { status: 500 }
    );
  }
}

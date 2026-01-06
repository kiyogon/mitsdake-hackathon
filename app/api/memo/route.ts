import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001';

// GET: メモを取得
export async function GET() {
  try {
    const supabase = supabaseAdmin;

    const { data, error } = await supabase
      .from('memos')
      .select('*')
      .eq('user_id', DEFAULT_USER_ID)
      .single();

    if (error) {
      // レコードが存在しない場合は空のメモを返す
      if (error.code === 'PGRST116') {
        return NextResponse.json({
          id: null,
          user_id: DEFAULT_USER_ID,
          sorted: '',
          unsorted: '',
          created_at: null,
          updated_at: null,
        });
      }
      throw error;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/memo error:', error);
    return NextResponse.json(
      { error: 'メモの取得に失敗しました' },
      { status: 500 }
    );
  }
}

// PUT: メモを更新（全体を置き換え）
export async function PUT(request: NextRequest) {
  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { sorted, unsorted } = body;

    // 既存のメモを確認
    const { data: existing } = await supabase
      .from('memos')
      .select('id')
      .eq('user_id', DEFAULT_USER_ID)
      .single();

    let result;

    if (existing) {
      // 更新
      result = await supabase
        .from('memos')
        .update({
          sorted: sorted ?? '',
          unsorted: unsorted ?? '',
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', DEFAULT_USER_ID)
        .select()
        .single();
    } else {
      // 新規作成
      result = await supabase
        .from('memos')
        .insert({
          user_id: DEFAULT_USER_ID,
          sorted: sorted ?? '',
          unsorted: unsorted ?? '',
        })
        .select()
        .single();
    }

    if (result.error) {
      throw result.error;
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error('PUT /api/memo error:', error);
    return NextResponse.json(
      { error: 'メモの更新に失敗しました' },
      { status: 500 }
    );
  }
}

// PATCH: メモの一部を更新
export async function PATCH(request: NextRequest) {
  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    // 既存のメモを取得
    const { data: existing, error: fetchError } = await supabase
      .from('memos')
      .select('*')
      .eq('user_id', DEFAULT_USER_ID)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      throw fetchError;
    }

    const updateData: Record<string, string> = {
      updated_at: new Date().toISOString(),
    };

    // 指定されたフィールドのみ更新
    if (body.sorted !== undefined) {
      updateData.sorted = body.sorted;
    }
    if (body.unsorted !== undefined) {
      updateData.unsorted = body.unsorted;
    }

    let result;

    if (existing) {
      result = await supabase
        .from('memos')
        .update(updateData)
        .eq('user_id', DEFAULT_USER_ID)
        .select()
        .single();
    } else {
      // 新規作成（PATCHでも作成を許可）
      result = await supabase
        .from('memos')
        .insert({
          user_id: DEFAULT_USER_ID,
          sorted: body.sorted ?? '',
          unsorted: body.unsorted ?? '',
        })
        .select()
        .single();
    }

    if (result.error) {
      throw result.error;
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error('PATCH /api/memo error:', error);
    return NextResponse.json(
      { error: 'メモの更新に失敗しました' },
      { status: 500 }
    );
  }
}

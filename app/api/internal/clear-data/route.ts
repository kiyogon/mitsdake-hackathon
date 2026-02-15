import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * POST: 既存データをすべて削除
 * デモデータの挿入は行わない
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    // ========================================
    // 既存データを削除（FK依存関係の順で子→親）
    // ========================================

    // --- 現行テーブル（Phase 2+） ---
    // リンクテーブル（FK子）を先に削除
    await supabase.from('note_tag_links').delete().neq('note_id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('note_project_tag_links').delete().neq('note_id', '00000000-0000-0000-0000-000000000000');
    // operation_logs（user_idフィルタ）
    await supabase.from('operation_logs').delete().eq('user_id', userId);
    // FK子テーブル
    await supabase.from('sorting_candidates_v2').delete().eq('user_id', userId);
    await supabase.from('daily_focus_v2').delete().eq('user_id', userId);
    await supabase.from('archives').delete().eq('user_id', userId);
    await supabase.from('todos').delete().eq('user_id', userId);
    await supabase.from('notes').delete().eq('user_id', userId);
    await supabase.from('raw_memos').delete().eq('user_id', userId);
    // FK親テーブル（子を先に削除済み）
    await supabase.from('note_tags').delete().eq('user_id', userId);
    await supabase.from('google_calendars').delete().eq('user_id', userId);
    await supabase.from('project_tags').delete().eq('user_id', userId);

    // --- Legacy テーブル ---
    await supabase.from('knowledge_tags').delete().neq('knowledge_id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('sorting_candidates').delete().eq('user_id', userId);
    await supabase.from('daily_focus').delete().eq('user_id', userId);
    await supabase.from('task_scores').delete().eq('user_id', userId);
    await supabase.from('tasks').delete().eq('user_id', userId);
    await supabase.from('knowledge_items').delete().eq('user_id', userId);
    await supabase.from('tags').delete().eq('user_id', userId);
    await supabase.from('memos').delete().eq('user_id', userId);
    await supabase.from('user_profiles').delete().eq('user_id', userId);
    await supabase.from('today_schedules').delete().eq('user_id', userId);

    return NextResponse.json({
      message: 'すべてのデータを削除しました',
    });
  } catch (error) {
    console.error('POST /api/internal/clear-data error:', error);
    return NextResponse.json(
      { error: 'データの削除に失敗しました' },
      { status: 500 }
    );
  }
}

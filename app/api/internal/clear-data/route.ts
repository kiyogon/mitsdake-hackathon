import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001';

/**
 * POST: 既存データをすべて削除
 * デモデータの挿入は行わない
 */
export async function POST() {
  try {
    const supabase = supabaseAdmin;

    // ========================================
    // 既存データを削除（順序が重要）
    // ========================================

    // 依存関係のある順に削除
    await supabase.from('knowledge_tags').delete().eq('knowledge_id', DEFAULT_USER_ID).neq('knowledge_id', DEFAULT_USER_ID); // ダミー条件
    await supabase.from('sorting_candidates').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('daily_focus').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('task_scores').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('tasks').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('knowledge_items').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('tags').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('memos').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('user_profiles').delete().eq('user_id', DEFAULT_USER_ID);
    await supabase.from('today_schedules').delete().eq('user_id', DEFAULT_USER_ID);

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

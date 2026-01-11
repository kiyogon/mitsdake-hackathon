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
    // 既存データを削除（順序が重要）
    // ========================================

    // 依存関係のある順に削除
    await supabase.from('knowledge_tags').delete().eq('knowledge_id', userId).neq('knowledge_id', userId); // ダミー条件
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

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { organizeProfileWithAI } from '@/lib/ai/gemini-v2';

/**
 * POST: 【AI】プロフィール整理
 * プロフィールメモをAIが整理して ai_organized_profile を更新
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json().catch(() => ({}));
    const fromBody = typeof body?.profile_memo === 'string' ? body.profile_memo.trim() : '';
    let profileMemo = fromBody;

    if (!profileMemo) {
      const { data: profile, error: fetchError } = await supabaseAdmin
        .from('user_profiles')
        .select('profile_memo')
        .eq('user_id', userId)
        .maybeSingle();

      if (fetchError) throw fetchError;
      profileMemo = profile?.profile_memo?.trim() || '';
    }

    if (!profileMemo) {
      return NextResponse.json(
        { success: false, error: { code: 'NO_PROFILE', message: 'プロフィールメモが未設定です' } },
        { status: 400 }
      );
    }

    const aiOrganizedProfile = await organizeProfileWithAI(profileMemo);

    const { error: updateError } = await supabaseAdmin
      .from('user_profiles')
      .upsert({
        user_id: userId,
        profile_memo: profileMemo,
        ai_organized_profile: aiOrganizedProfile,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      data: { ai_organized_profile: aiOrganizedProfile },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/profile/organize error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

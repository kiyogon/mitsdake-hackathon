import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { DEFAULT_SCORING_PROMPT, resolveScoringPrompt } from '@/lib/constants/scoring';
import { DEFAULT_AI_ORGANIZED_PROFILE, resolveAiOrganizedProfile } from '@/lib/constants/profile';

/**
 * GET: プロフィール取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { data: profile, error } = await supabaseAdmin
      .from('user_profiles')
      .select('profile_memo, ai_organized_profile, scoring_prompt, updated_at')
      .eq('user_id', userId)
      .single();

    // PGRST116 = レコードが見つからない（正常）
    if (error && error.code !== 'PGRST116') throw error;

    return NextResponse.json({
      success: true,
      data: {
        profile_memo: profile?.profile_memo || '',
        ai_organized_profile: resolveAiOrganizedProfile(profile?.ai_organized_profile),
        scoring_prompt: resolveScoringPrompt(profile?.scoring_prompt),
        updated_at: profile?.updated_at || null,
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: プロフィールメモ更新
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();

    const updateData: {
      user_id: string;
      updated_at: string;
      profile_memo?: string;
      ai_organized_profile?: string;
      scoring_prompt?: string;
    } = {
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    if ('profile_memo' in body) updateData.profile_memo = body.profile_memo;
    if ('scoring_prompt' in body) {
      updateData.scoring_prompt = resolveScoringPrompt(body.scoring_prompt);
    }
    if (!('scoring_prompt' in body)) {
      const { data: existingProfile, error: profileCheckError } = await supabaseAdmin
        .from('user_profiles')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();

      if (profileCheckError) throw profileCheckError;
      if (!existingProfile) {
        updateData.scoring_prompt = DEFAULT_SCORING_PROMPT;
        updateData.ai_organized_profile = DEFAULT_AI_ORGANIZED_PROFILE;
      }
    }

    const { error } = await supabaseAdmin
      .from('user_profiles')
      .upsert(updateData, { onConflict: 'user_id' });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('PUT /api/v2/profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

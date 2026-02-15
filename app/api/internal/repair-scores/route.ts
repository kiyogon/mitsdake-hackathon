import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { scoreTodoStrict } from '@/lib/scoring/score-todo';

const REQUIRED_AXES = ['due', 'impact', 'urgency', 'ease', 'project_priority', 'independence'] as const;

function hasRequiredAxes(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  return REQUIRED_AXES.every((key) => key in (value as Record<string, unknown>));
}

function isAllZeroBreakdown(value: unknown): boolean {
  if (!hasRequiredAxes(value)) return false;
  const obj = value as Record<string, unknown>;
  return REQUIRED_AXES.every((key) => Number(obj[key]) === 0);
}

interface RepairTargetTodo {
  id: string;
  user_id: string;
  title: string;
  due_date: string | null;
  estimate_min: number | null;
  priority_score: number | null;
  score_breakdown: unknown;
}

/**
 * POST /api/internal/repair-scores
 * active/waiting の未採点・不正採点 Todo を再採点する
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json().catch(() => ({}));
    const scope: 'all' | 'self' = body.scope === 'self' ? 'self' : 'all';
    const limitRaw = Number(body.limit ?? 0);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.floor(limitRaw) : 0;

    let todoQuery = supabaseAdmin
      .from('todos')
      .select('id, user_id, title, due_date, estimate_min, priority_score, score_breakdown, status')
      .in('status', ['active', 'waiting'])
      .order('created_at', { ascending: true });

    if (scope === 'self') {
      todoQuery = todoQuery.eq('user_id', auth.userId);
    }

    const { data: todos, error: fetchTodosError } = await todoQuery;
    if (fetchTodosError) throw fetchTodosError;

    const sourceTodos: RepairTargetTodo[] = (todos || []) as RepairTargetTodo[];
    const allZeroCountBefore = sourceTodos.filter((t) => isAllZeroBreakdown(t.score_breakdown)).length;

    const targets = sourceTodos.filter((todo) => (
      todo.priority_score == null
      || !hasRequiredAxes(todo.score_breakdown)
      || isAllZeroBreakdown(todo.score_breakdown)
    ));

    const limitedTargets = limit > 0 ? targets.slice(0, limit) : targets;

    const userIds = [...new Set(limitedTargets.map((t) => t.user_id))];
    const profileMap = new Map<string, { scoring_prompt: string | null; ai_organized_profile: string | null }>();

    if (userIds.length > 0) {
      const { data: profiles, error: profileError } = await supabaseAdmin
        .from('user_profiles')
        .select('user_id, scoring_prompt, ai_organized_profile')
        .in('user_id', userIds);
      if (profileError) throw profileError;
      (profiles || []).forEach((p) => {
        profileMap.set(p.user_id, {
          scoring_prompt: p.scoring_prompt ?? null,
          ai_organized_profile: p.ai_organized_profile ?? null,
        });
      });
    }

    let repairedCount = 0;
    let failedCount = 0;
    const failures: Array<{ todo_id: string; user_id: string; error: string }> = [];

    for (const todo of limitedTargets) {
      const profile = profileMap.get(todo.user_id);
      try {
        const result = await scoreTodoStrict(
          {
            title: todo.title,
            due_date: todo.due_date,
            estimate_min: todo.estimate_min,
          },
          {
            scoringPrompt: profile?.scoring_prompt,
            profileSummary: profile?.ai_organized_profile,
          }
        );

        const { error: updateError } = await supabaseAdmin
          .from('todos')
          .update({
            priority_score: result.priority_score,
            score_breakdown: result.score_breakdown as any,
            next_step: result.next_step || null,
            reason: result.reason || null,
            updated_at: new Date().toISOString(),
          } as any)
          .eq('id', todo.id);

        if (updateError) throw updateError;
        repairedCount += 1;
      } catch (error) {
        failedCount += 1;
        failures.push({
          todo_id: todo.id,
          user_id: todo.user_id,
          error: error instanceof Error ? error.message : 'unknown_error',
        });
      }
    }

    let verifyQuery = supabaseAdmin
      .from('todos')
      .select('id, score_breakdown', { count: 'exact' })
      .in('status', ['active', 'waiting']);

    if (scope === 'self') {
      verifyQuery = verifyQuery.eq('user_id', auth.userId);
    }

    const { data: verifyTodos, count: verifyCount, error: verifyError } = await verifyQuery;
    if (verifyError) throw verifyError;
    const allZeroCountAfter = (verifyTodos || []).filter((t) => isAllZeroBreakdown(t.score_breakdown)).length;

    return NextResponse.json({
      success: true,
      data: {
        scope,
        total_active_waiting: verifyCount || 0,
        target_count: limitedTargets.length,
        repaired_count: repairedCount,
        failed_count: failedCount,
        all_zero_count_before: allZeroCountBefore,
        all_zero_count_after: allZeroCountAfter,
        failures: failures.slice(0, 50),
      },
      meta: { timestamp: new Date().toISOString() },
    });
  } catch (error) {
    console.error('POST /api/internal/repair-scores error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'スコア修復に失敗しました' } },
      { status: 500 }
    );
  }
}

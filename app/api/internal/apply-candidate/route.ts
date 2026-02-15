import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

const REQUIRED_AXES = ['due', 'impact', 'urgency', 'ease', 'project_priority', 'independence'] as const;

function hasRequiredScoreAxes(v: unknown): v is Record<string, number> {
  if (!v || typeof v !== 'object') return false;
  const raw = v as Record<string, unknown>;
  return REQUIRED_AXES.every((k) => Number.isFinite(Number(raw[k])));
}

function clampScore(n: unknown): number {
  const value = Number(n);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function buildFallbackScoreBreakdown(dueDate: string | null, hasNextStep: boolean): Record<string, number> {
  let due = 0;
  if (dueDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueAt = new Date(`${dueDate}T00:00:00`);
    const diffDays = Math.floor((dueAt.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) due = 100;
    else if (diffDays === 1) due = 85;
    else if (diffDays <= 3) due = 70;
    else if (diffDays <= 7) due = 55;
    else if (diffDays <= 14) due = 40;
    else due = 20;
  }

  return {
    due,
    impact: 50,
    urgency: Math.max(35, due - 15),
    ease: hasNextStep ? 75 : 55,
    project_priority: 50,
    independence: 55,
  };
}

// POST: 候補を適用（タスクまたはナレッジに変換）
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { candidateId, action, overrides } = body;
    // overrides: { title?, suggested_due_date?, suggested_project_tag_id?, scoring? } - S07編集値

    if (!candidateId) {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: '候補IDが必要です' } },
        { status: 400 }
      );
    }

    // 候補を取得
    const { data: candidate, error: fetchError } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('id', candidateId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !candidate) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: '候補が見つかりません' } },
        { status: 404 }
      );
    }

    if (candidate.status !== 'pending') {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'この候補は既に処理済みです' } },
        { status: 400 }
      );
    }

    let result;

    if (action === 'forget') {
      // 忘れる: アーカイブに保存（source_type=candidate）
      await supabaseAdmin
        .from('archives')
        .insert({
          user_id: userId,
          source_type: 'candidate',
          source_id: candidateId,
          title: candidate.title,
          archive_reason: 'forgotten',
          archived_at: new Date().toISOString(),
        });

      await supabase
        .from('sorting_candidates_v2')
        .update({
          status: 'skipped',
          applied_at: new Date().toISOString(),
        })
        .eq('id', candidateId);

      result = { action: 'forgotten', candidateId };
    } else if (action === 'delete' || action === 'skip' || action === 'back_to_memo') {
      // スキップ/戻す: 雑メモに元のテキストを戻す
      const { data: rawMemo } = await supabase
        .from('raw_memos')
        .select('content')
        .eq('user_id', userId)
        .single();

      const newContent = (rawMemo?.content || '') + '\n' + candidate.original_text;

      await supabase
        .from('raw_memos')
        .upsert({
          user_id: userId,
          content: newContent.trim(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });

      await supabase
        .from('sorting_candidates_v2')
        .update({
          status: 'skipped',
          applied_at: new Date().toISOString(),
        })
        .eq('id', candidateId);

      result = { action: 'skipped', candidateId };
    } else {
      // タスクまたはノートとして適用
      // action: 'task' または 'note' が明示的に指定されていればそれを使用、なければcandidate.kindを使用
      const targetType = action === 'task' || action === 'todo' ? 'todo' : action === 'note' ? 'note' : candidate.kind;

      if (targetType === 'todo') {
        // T11-02: S07編集値を優先
        const finalTitle = overrides?.title || candidate.title;
        const finalDueDate = overrides?.suggested_due_date !== undefined ? overrides.suggested_due_date : candidate.suggested_due_date;
        const finalProjectTagId = overrides?.suggested_project_tag_id !== undefined ? overrides.suggested_project_tag_id : candidate.project_tag_id;

        // H2修正: タイトル正規化（trim, 連続空白圧縮, lower-case）で重複判定
        const normalizeTitle = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase();
        const normalizedTitle = normalizeTitle(finalTitle);

        // active/waiting の全ステータスで重複チェック
        const { data: existingTodos } = await supabase
          .from('todos')
          .select('id, title')
          .eq('user_id', userId)
          .in('status', ['active', 'waiting']);

        // 正規化後のタイトルで比較
        const hasDuplicate = existingTodos?.some(t => normalizeTitle(t.title) === normalizedTitle) ?? false;

        if (hasDuplicate) {
          // 重複 → 候補をskippedにして返す
          await supabase
            .from('sorting_candidates_v2')
            .update({
              status: 'skipped',
              applied_at: new Date().toISOString(),
            })
            .eq('id', candidateId);

          result = { action: 'skipped', candidateId, reason: 'duplicate_title' };
        } else {
        // スコアリングは「AIで整理整頓」時のみ実施。
        // todo化時は、渡された採点結果を利用し、なければ軽量なフォールバック値を使う。
        const dueDate = finalDueDate ?? null;
        let scoringResult: {
          priority_score: number;
          score_breakdown: Record<string, number>;
          next_step: string;
          reason: string;
        };

        const overrideScoring = overrides?.scoring;
        const candidateAny = candidate as any;

        if (hasRequiredScoreAxes(overrideScoring?.score_breakdown)) {
          // S07で渡された採点済み結果を最優先で利用
          const sb = Object.fromEntries(
            REQUIRED_AXES.map((k) => [k, clampScore((overrideScoring.score_breakdown as Record<string, unknown>)[k])])
          ) as Record<string, number>;
          const avg = Math.round(REQUIRED_AXES.reduce((sum, k) => sum + sb[k], 0) / REQUIRED_AXES.length);
          scoringResult = {
            priority_score: clampScore(overrideScoring.priority_score ?? avg),
            score_breakdown: sb,
            next_step: (overrideScoring.next_step || '').trim(),
            reason: (overrideScoring.reason || '').trim(),
          };
        } else if (hasRequiredScoreAxes(candidateAny.score_breakdown)) {
          // 互換: 候補に採点情報が保持されている場合
          const sb = Object.fromEntries(
            REQUIRED_AXES.map((k) => [k, clampScore((candidateAny.score_breakdown as Record<string, unknown>)[k])])
          ) as Record<string, number>;
          const avg = Math.round(REQUIRED_AXES.reduce((sum, k) => sum + sb[k], 0) / REQUIRED_AXES.length);
          scoringResult = {
            priority_score: clampScore(candidateAny.priority_score ?? avg),
            score_breakdown: sb,
            next_step: (candidateAny.next_step || '').trim(),
            reason: (candidateAny.reason || '').trim(),
          };
        } else {
          // フォールバック: AI再実行は行わない
          const fallbackBreakdown = buildFallbackScoreBreakdown(dueDate, Boolean(candidateAny.next_step));
          const avg = Math.round(REQUIRED_AXES.reduce((sum, k) => sum + fallbackBreakdown[k], 0) / REQUIRED_AXES.length);
          scoringResult = {
            priority_score: avg,
            score_breakdown: fallbackBreakdown,
            next_step: '',
            reason: '',
          };
        }

        // 採点後にTodoを作成（スコア込み）
        const todoInsert: Record<string, unknown> = {
            user_id: userId,
            title: finalTitle,
            status: 'active',
            due_date: dueDate,
            last_action_at: new Date().toISOString(),
            priority_score: scoringResult.priority_score,
            score_breakdown: scoringResult.score_breakdown,
            next_step: scoringResult.next_step,
            reason: scoringResult.reason,
        };
        if (finalProjectTagId) {
          todoInsert.project_tag_id = finalProjectTagId;
        }

        const { data: newTodo, error: todoError } = await supabase
          .from('todos')
          .insert(todoInsert as any)
          .select()
          .single();

        if (todoError) {
          throw todoError;
        }

        result = { action: 'todo', todoId: newTodo.id, todo: newTodo };
        }
      } else {
        // notesテーブルにノートを作成
        const { data: newNote, error: noteError } = await supabase
          .from('notes')
          .insert({
            user_id: userId,
            content: candidate.title,
            pinned: false,
          })
          .select()
          .single();

        if (noteError) {
          throw noteError;
        }

        result = { action: 'note', noteId: newNote.id, note: newNote };
      }

      // 候補を適用済みに更新（重複スキップ時は既に更新済み）
      if (result.action !== 'skipped') {
        await supabase
          .from('sorting_candidates_v2')
          .update({
            status: 'applied',
            applied_at: new Date().toISOString(),
          })
          .eq('id', candidateId);
      }
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('POST /api/internal/apply-candidate error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '候補の適用に失敗しました' } },
      { status: 500 }
    );
  }
}

// DELETE: 候補の適用を取り消し（5秒以内）
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const { searchParams } = new URL(request.url);
    const candidateId = searchParams.get('candidateId');
    const createdTodoId = searchParams.get('todoId');
    const createdNoteId = searchParams.get('noteId');

    if (!candidateId) {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: '候補IDが必要です' } },
        { status: 400 }
      );
    }

    // 候補を取得（所有者検証付き）
    const { data: candidate } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('id', candidateId)
      .eq('user_id', userId)
      .single();

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: '候補が見つかりません' } },
        { status: 404 }
      );
    }

    // 5秒以内かチェック
    if (!candidate.applied_at) {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: '適用日時が設定されていません' } },
        { status: 400 }
      );
    }

    const appliedAt = new Date(candidate.applied_at);
    const now = new Date();
    const diffSeconds = (now.getTime() - appliedAt.getTime()) / 1000;

    if (diffSeconds > 5) {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: '取り消し可能な時間を超過しました' } },
        { status: 400 }
      );
    }

    // 作成されたアイテムを削除（所有者検証付き）
    if (createdTodoId) {
      await supabase.from('todos').delete().eq('id', createdTodoId).eq('user_id', userId);
    }
    if (createdNoteId) {
      await supabase.from('notes').delete().eq('id', createdNoteId).eq('user_id', userId);
    }

    // 候補を元に戻す（所有者検証付き）
    await supabase
      .from('sorting_candidates_v2')
      .update({
        status: 'pending',
        applied_at: null,
      })
      .eq('id', candidateId)
      .eq('user_id', userId);

    return NextResponse.json({ success: true, message: '取り消しました' });
  } catch (error) {
    console.error('DELETE /api/internal/apply-candidate error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '取り消しに失敗しました' } },
      { status: 500 }
    );
  }
}

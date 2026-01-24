import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth, getOrCreateUserId } from '@/lib/supabase/server';
import { generateNextStepWithAI } from '@/lib/ai/gemini-v2';

// POST: 候補を適用（タスクまたはナレッジに変換）
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { candidateId, action } = body;

    if (!candidateId) {
      return NextResponse.json(
        { error: '候補IDが必要です' },
        { status: 400 }
      );
    }

    // users テーブルの内部IDを取得
    const userResult = await getOrCreateUserId(authUserId);
    if (userResult.error) return userResult.error;
    const internalUserId = userResult.userId;

    // 候補を取得（sorting_candidates_v2テーブル、内部user_idを使用）
    const { data: candidate, error: fetchError } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('id', candidateId)
      .eq('user_id', internalUserId)
      .single();

    if (fetchError || !candidate) {
      return NextResponse.json(
        { error: '候補が見つかりません' },
        { status: 404 }
      );
    }

    if (candidate.status !== 'pending') {
      return NextResponse.json(
        { error: 'この候補は既に処理済みです' },
        { status: 400 }
      );
    }

    let result;

    if (action === 'delete' || action === 'skip') {
      // スキップ: 雑メモに元のテキストを戻す
      const { data: rawMemo } = await supabase
        .from('raw_memos')
        .select('content')
        .eq('user_id', internalUserId)
        .single();

      const newContent = (rawMemo?.content || '') + '\n' + candidate.original_text;

      await supabase
        .from('raw_memos')
        .upsert({
          user_id: internalUserId,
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
        // todosテーブルにタスクを作成（内部user_idを使用）
        // sorting_candidates_v2のsuggested_due_dateを使用
        const dueDate = candidate.suggested_due_date ?? null;

        const { data: newTodo, error: todoError } = await supabase
          .from('todos')
          .insert({
            user_id: internalUserId, // 内部user_idを使用
            title: candidate.title,
            status: 'active',
            due_date: dueDate,
            last_action_at: new Date().toISOString(),
          })
          .select()
          .single();

        if (todoError) {
          throw todoError;
        }

        // AIで次の一手を生成（非同期・バックグラウンド実行）
        // レスポンス遅延を防ぐため、待機せずに実行
        const todoId = newTodo.id;
        const todoTitle = newTodo.title;
        (async () => {
          try {
            const nextStep = await generateNextStepWithAI(todoTitle, null);
            await supabase
              .from('todos')
              .update({
                next_step: nextStep,
                updated_at: new Date().toISOString(),
              })
              .eq('id', todoId);
          } catch (aiError) {
            console.error('Failed to generate next step (background):', aiError);
          }
        })();

        result = { action: 'todo', todoId: newTodo.id, todo: newTodo, generatedNextStep: null };
      } else {
        // notesテーブルにノートを作成（内部user_idを使用）
        const { data: newNote, error: noteError } = await supabase
          .from('notes')
          .insert({
            user_id: internalUserId,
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

      // 候補を適用済みに更新
      await supabase
        .from('sorting_candidates_v2')
        .update({
          status: 'applied',
          applied_at: new Date().toISOString(),
        })
        .eq('id', candidateId);
    }

    // 適用後、残りの pending 候補数をチェック（全体）- 並列実行
    const countQueries = [
      supabase
        .from('sorting_candidates_v2')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', internalUserId)
        .eq('status', 'pending')
        .eq('kind', 'todo'),
      supabase
        .from('sorting_candidates_v2')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', internalUserId)
        .eq('status', 'pending')
        .eq('kind', 'note'),
    ];

    // セッションIDがある場合は追加クエリ
    if (candidate.session_id) {
      countQueries.push(
        supabase
          .from('sorting_candidates_v2')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', internalUserId)
          .eq('status', 'pending')
          .eq('kind', 'todo')
          .eq('session_id', candidate.session_id),
        supabase
          .from('sorting_candidates_v2')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', internalUserId)
          .eq('status', 'applied')
          .eq('kind', 'todo')
          .eq('session_id', candidate.session_id)
      );
    }

    const countResults = await Promise.all(countQueries);
    const pendingTodoCount = countResults[0].count || 0;
    const pendingNoteCount = countResults[1].count || 0;
    const sessionPendingTodoCount = countResults[2]?.count || 0;
    const appliedTodoCount = countResults[3]?.count || 0;

    // レスポンスにダイアログ表示フラグを追加
    // 現在のセッションのやること候補が全て処理され、1件以上適用された場合
    const shouldPromptDailyFocusUpdate = (
      sessionPendingTodoCount === 0 &&
      appliedTodoCount > 0
    );

    return NextResponse.json({
      ...result,
      pending_todo_count: pendingTodoCount || 0,
      pending_note_count: pendingNoteCount || 0,
      should_prompt_daily_focus_update: shouldPromptDailyFocusUpdate,
    });
  } catch (error) {
    console.error('POST /api/internal/apply-candidate error:', error);
    return NextResponse.json(
      { error: '候補の適用に失敗しました' },
      { status: 500 }
    );
  }
}

// DELETE: 候補の適用を取り消し（5秒以内）
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const supabase = supabaseAdmin;
    const { searchParams } = new URL(request.url);
    const candidateId = searchParams.get('candidateId');
    const createdTodoId = searchParams.get('todoId');
    const createdNoteId = searchParams.get('noteId');

    if (!candidateId) {
      return NextResponse.json(
        { error: '候補IDが必要です' },
        { status: 400 }
      );
    }

    // 候補を取得（sorting_candidates_v2テーブル）
    const { data: candidate } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('id', candidateId)
      .single();

    if (!candidate) {
      return NextResponse.json(
        { error: '候補が見つかりません' },
        { status: 404 }
      );
    }

    // 5秒以内かチェック
    if (!candidate.applied_at) {
      return NextResponse.json(
        { error: '適用日時が設定されていません' },
        { status: 400 }
      );
    }

    const appliedAt = new Date(candidate.applied_at);
    const now = new Date();
    const diffSeconds = (now.getTime() - appliedAt.getTime()) / 1000;

    if (diffSeconds > 5) {
      return NextResponse.json(
        { error: '取り消し可能な時間を超過しました' },
        { status: 400 }
      );
    }

    // 作成されたアイテムを削除
    if (createdTodoId) {
      await supabase.from('todos').delete().eq('id', createdTodoId);
    }
    if (createdNoteId) {
      await supabase.from('notes').delete().eq('id', createdNoteId);
    }

    // 候補を元に戻す
    await supabase
      .from('sorting_candidates_v2')
      .update({
        status: 'pending',
        applied_at: null,
      })
      .eq('id', candidateId);

    return NextResponse.json({ success: true, message: '取り消しました' });
  } catch (error) {
    console.error('DELETE /api/internal/apply-candidate error:', error);
    return NextResponse.json(
      { error: '取り消しに失敗しました' },
      { status: 500 }
    );
  }
}

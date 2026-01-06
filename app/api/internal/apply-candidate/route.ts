import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001';

// POST: 候補を適用（タスクまたはナレッジに変換）
export async function POST(request: NextRequest) {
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

    // 候補を取得
    const { data: candidate, error: fetchError } = await supabase
      .from('sorting_candidates')
      .select('*')
      .eq('id', candidateId)
      .eq('user_id', DEFAULT_USER_ID)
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
      // 候補を削除/スキップ
      await supabase
        .from('sorting_candidates')
        .update({
          status: 'deleted',
          applied_at: new Date().toISOString(),
        })
        .eq('id', candidateId);

      result = { action: 'deleted', candidateId };
    } else {
      // タスクまたはナレッジとして適用
      const targetType = action === 'task' ? 'task' : action === 'knowledge' ? 'knowledge' : candidate.suggested_type;

      if (targetType === 'task') {
        // タスクを作成
        const { data: newTask, error: taskError } = await supabase
          .from('tasks')
          .insert({
            user_id: DEFAULT_USER_ID,
            title: candidate.title,
            category: 'その他',
            status: 'active',
            due_type: candidate.due_type ?? 'someday',
            estimate_min: 30,
          })
          .select()
          .single();

        if (taskError) {
          throw taskError;
        }

        result = { action: 'task', taskId: newTask.id, task: newTask };
      } else {
        // ナレッジを作成
        const { data: newKnowledge, error: knowledgeError } = await supabase
          .from('knowledge_items')
          .insert({
            user_id: DEFAULT_USER_ID,
            title: candidate.title,
            stage: 'trial',
          })
          .select()
          .single();

        if (knowledgeError) {
          throw knowledgeError;
        }

        result = { action: 'knowledge', knowledgeId: newKnowledge.id, knowledge: newKnowledge };
      }

      // 候補を適用済みに更新
      await supabase
        .from('sorting_candidates')
        .update({
          status: 'applied',
          applied_at: new Date().toISOString(),
        })
        .eq('id', candidateId);
    }

    return NextResponse.json(result);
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
  try {
    const supabase = supabaseAdmin;
    const { searchParams } = new URL(request.url);
    const candidateId = searchParams.get('candidateId');
    const createdTaskId = searchParams.get('taskId');
    const createdKnowledgeId = searchParams.get('knowledgeId');

    if (!candidateId) {
      return NextResponse.json(
        { error: '候補IDが必要です' },
        { status: 400 }
      );
    }

    // 候補を取得
    const { data: candidate } = await supabase
      .from('sorting_candidates')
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
    if (createdTaskId) {
      await supabase.from('tasks').delete().eq('id', createdTaskId);
    }
    if (createdKnowledgeId) {
      await supabase.from('knowledge_items').delete().eq('id', createdKnowledgeId);
    }

    // 候補を元に戻す
    await supabase
      .from('sorting_candidates')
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

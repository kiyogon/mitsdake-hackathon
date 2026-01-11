import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001';

/**
 * POST: デモデータをリセット＆挿入
 * テスト用およびデモ用のデータを挿入する
 */
export async function POST() {
  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // ========================================
    // Step 1: 既存データを削除（順序が重要）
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

    // ========================================
    // Step 2: デモデータを挿入
    // ========================================

    // タグを挿入
    const { data: tags } = await supabase
      .from('tags')
      .insert([
        { user_id: DEFAULT_USER_ID, name: 'コーディング' },
        { user_id: DEFAULT_USER_ID, name: '画像' },
        { user_id: DEFAULT_USER_ID, name: '動画' },
        { user_id: DEFAULT_USER_ID, name: 'プロンプト' },
        { user_id: DEFAULT_USER_ID, name: 'その他AI' },
        { user_id: DEFAULT_USER_ID, name: '料理' },
        { user_id: DEFAULT_USER_ID, name: 'その他' },
      ])
      .select();

    // タスクを挿入（様々なステータス・期限タイプ）
    const { data: tasks } = await supabase
      .from('tasks')
      .insert([
        // アクティブタスク
        {
          user_id: DEFAULT_USER_ID,
          title: '週次ミーティング用の資料を印刷する',
          category: '仕事',
          status: 'active',
          due_type: 'tomorrow',
          estimate_min: 15,
          next_step: 'プリンターの用紙を確認する',
          completion_criteria: '資料が10部印刷され、会議室に配置されている',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: '経費精算用に領収書をまとめる',
          category: '仕事',
          status: 'active',
          due_type: 'week',
          estimate_min: 10,
        },
        {
          user_id: DEFAULT_USER_ID,
          title: '週末の予定を家族と相談する',
          category: 'プライベート',
          status: 'active',
          due_type: 'someday',
          estimate_min: 15,
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'プロジェクトの進捗報告メールを送る',
          category: '仕事',
          status: 'active',
          due_type: 'today',
          estimate_min: 20,
          next_step: '今週の成果をリストアップする',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: '新しいライブラリのドキュメントを読む',
          category: '仕事',
          status: 'active',
          due_type: 'someday',
          estimate_min: 45,
        },
        // 待ちタスク
        {
          user_id: DEFAULT_USER_ID,
          title: '忘年会の会場予約を確認する',
          category: 'プライベート',
          status: 'waiting',
          due_type: 'week',
          estimate_min: 5,
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'クライアントからの返信を待つ',
          category: '仕事',
          status: 'waiting',
          due_type: 'someday',
          estimate_min: 10,
        },
        // いつかタスク
        {
          user_id: DEFAULT_USER_ID,
          title: 'Rustを勉強する',
          category: 'その他',
          status: 'someday',
          due_type: 'someday',
          estimate_min: 120,
        },
        {
          user_id: DEFAULT_USER_ID,
          title: '部屋の模様替えを検討する',
          category: 'プライベート',
          status: 'someday',
          due_type: 'someday',
          estimate_min: 60,
        },
        // 完了タスク
        {
          user_id: DEFAULT_USER_ID,
          title: '先週の議事録を整理した',
          category: '仕事',
          status: 'done',
          due_type: 'someday',
          estimate_min: 30,
          completed_at: new Date(Date.now() - 86400000).toISOString(), // 昨日
        },
      ])
      .select();

    // タスクスコアを挿入
    if (tasks && tasks.length > 0) {
      const scores = tasks.slice(0, 5).map((task, index) => ({
        user_id: DEFAULT_USER_ID,
        task_id: task.id,
        impact_score: Math.max(1, 5 - index),
        urgency_score: Math.max(1, 4 - Math.floor(index / 2)),
        priority_score: 50 + (5 - index) * 10,
      }));
      await supabase.from('task_scores').insert(scores);

      // 今日のフォーカスを設定
      await supabase.from('daily_focus').insert({
        user_id: DEFAULT_USER_ID,
        focus_date: today,
        task_id_1: tasks[0]?.id || null,
        task_id_2: tasks[1]?.id || null,
        task_id_3: tasks[2]?.id || null,
        completed_count: 0,
      });
    }

    // ナレッジを挿入
    const { data: knowledgeItems } = await supabase
      .from('knowledge_items')
      .insert([
        {
          user_id: DEFAULT_USER_ID,
          title: 'VSCodeでマルチカーソル: Cmd+D',
          stage: 'proved',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'Git stashで作業を一時保存',
          stage: 'proved',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'TypeScriptのPartial<T>で全プロパティをオプショナルに',
          stage: 'trial',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'Reactの useCallback で関数をメモ化',
          stage: 'trial',
        },
        {
          user_id: DEFAULT_USER_ID,
          title: 'Tailwind CSSのgap-*でflexboxの間隔調整',
          url: 'https://tailwindcss.com/docs/gap',
          stage: 'proved',
        },
      ])
      .select();

    // ナレッジとタグを紐付け
    if (knowledgeItems && tags) {
      const codingTag = tags.find(t => t.name === 'コーディング');
      if (codingTag && knowledgeItems.length > 0) {
        const knowledgeTags = knowledgeItems.slice(0, 4).map(k => ({
          knowledge_id: k.id,
          tag_id: codingTag.id,
        }));
        await supabase.from('knowledge_tags').insert(knowledgeTags);
      }
    }

    // メモを挿入
    await supabase.from('memos').insert({
      user_id: DEFAULT_USER_ID,
      sorted: '# 整理済みメモ\n\n- 週末は家族と公園に行く\n- 来月の目標を考える',
      unsorted: '豚の確認のレシピを調べる\n今度の飲み会で話すネタを考える\nAmazonで買うものリスト確認',
    });

    // プロファイルを挿入
    await supabase.from('user_profiles').insert({
      user_id: DEFAULT_USER_ID,
      profile_memo: 'Webエンジニア、スタートアップ勤務、新規プロダクト開発担当',
      profile_summary: '',
    });

    return NextResponse.json({
      message: 'デモデータをリセットしました',
      counts: {
        tasks: tasks?.length || 0,
        knowledge: knowledgeItems?.length || 0,
        tags: tags?.length || 0,
      },
    });
  } catch (error) {
    console.error('POST /api/internal/reset-demo-data error:', error);
    return NextResponse.json(
      { error: 'デモデータのリセットに失敗しました' },
      { status: 500 }
    );
  }
}

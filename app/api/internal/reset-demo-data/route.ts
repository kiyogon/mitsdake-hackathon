import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';
import { DEFAULT_SCORING_PROMPT } from '@/lib/constants/scoring';
import { DEFAULT_AI_ORGANIZED_PROFILE } from '@/lib/constants/profile';

/**
 * POST: デモデータをリセット＆挿入
 * ?mode=smoke | full（デフォルト: full）
 *
 * 仕様: docs/05_test/demo_data_spec.md
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode') === 'smoke' ? 'smoke' : 'full';

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // 日付ヘルパー
    const addDays = (base: string, days: number): string => {
      const d = new Date(base + 'T00:00:00+09:00');
      d.setDate(d.getDate() + days);
      return d.toISOString().split('T')[0];
    };
    const daysAgoISO = (days: number): string => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return d.toISOString();
    };

    // ========================================
    // Step 1: 既存データを全削除（FK依存順: 子→親）
    // ========================================
    // --- 現行テーブル（Phase 2+） ---
    await supabase.from('note_tag_links').delete().neq('note_id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('note_project_tag_links').delete().neq('note_id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('operation_logs').delete().eq('user_id', userId);
    await supabase.from('sorting_candidates_v2').delete().eq('user_id', userId);
    await supabase.from('daily_focus_v2').delete().eq('user_id', userId);
    await supabase.from('archives').delete().eq('user_id', userId);
    await supabase.from('todos').delete().eq('user_id', userId);
    await supabase.from('notes').delete().eq('user_id', userId);
    await supabase.from('raw_memos').delete().eq('user_id', userId);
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

    // ========================================
    // Step 2: デモデータを挿入（親→子）
    // ========================================

    // --- project_tags ---
    const projectTagRows = [
      { user_id: userId, name: 'A社', color: '#C4785C', sort_order: 1 }, // terracotta
      { user_id: userId, name: 'B社', color: '#7D8B6A', sort_order: 2 }, // olive
      { user_id: userId, name: 'C社', color: '#D4A84B', sort_order: 3 }, // mustard
    ];
    const { data: projectTags } = await supabase
      .from('project_tags')
      .insert(projectTagRows)
      .select();

    const tagByName = (name: string) => projectTags?.find(t => t.name === name);

    // --- todos ---
    // BUG-4対策: Supabaseバッチinsertでは一部の行だけフィールドを持つと
    // 持たない行で null が送信されDEFAULTが効かないため、全行に明示設定
    const now = new Date().toISOString();

    // T11-06: score_breakdown (6軸) を全Todoに設定
    // 3つだけ画面でタグ切替しても常に3件表示されるよう、A/B/C/未分類でactiveを3件以上用意
    const todoRows = [
      // --- B社 (active 3件以上) ---
      {
        user_id: userId,
        title: '2月請求差分を当日中に返答する',
        status: 'active',
        due_date: today,
        next_step: '請求書No.2026-02と稼働CSVを突合する',
        project_tag_id: tagByName('B社')?.id,
        reason: '今日中の返答が必要',
        priority_score: 92,
        score_breakdown: { due: 100, impact: 90, urgency: 98, ease: 78, project_priority: 94, independence: 90 },
        estimate_min: 20,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: '配信停止案件を一次切り分けする',
        status: 'active',
        due_date: addDays(today, 1),
        next_step: '直近24hログでエラー上位3件を抽出する',
        project_tag_id: tagByName('B社')?.id,
        reason: null as string | null,
        priority_score: 82,
        score_breakdown: { due: 80, impact: 84, urgency: 82, ease: 78, project_priority: 84, independence: 84 },
        estimate_min: 25,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: '除外設定の更新理由を共有用にまとめる',
        status: 'active',
        due_date: addDays(today, 1),
        next_step: '更新前後の差分を3行でメモする',
        project_tag_id: tagByName('B社')?.id,
        reason: null as string | null,
        priority_score: 77,
        score_breakdown: { due: 80, impact: 76, urgency: 74, ease: 76, project_priority: 78, independence: 78 },
        estimate_min: 20,
        last_action_at: now,
      },

      // --- A社 (active 3件以上) ---
      {
        user_id: userId,
        title: '初回離脱の上位3理由を確定する',
        status: 'active',
        due_date: addDays(today, 1),
        next_step: 'GA4で初回ステップ離脱率を抽出する',
        project_tag_id: tagByName('A社')?.id,
        reason: '明日のMTG前に確定が必要',
        priority_score: 88,
        score_breakdown: { due: 80, impact: 92, urgency: 82, ease: 84, project_priority: 92, independence: 96 },
        estimate_min: 25,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: 'CS週次レポート1ページを作る',
        status: 'active',
        due_date: addDays(today, 2),
        next_step: 'テンプレートを開いてKPI3つを入力する',
        project_tag_id: tagByName('A社')?.id,
        reason: null as string | null,
        priority_score: 76,
        score_breakdown: { due: 60, impact: 80, urgency: 68, ease: 82, project_priority: 84, independence: 82 },
        estimate_min: 15,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: 'A社1on1の相談論点を箇条書き化',
        status: 'active',
        due_date: addDays(today, 2),
        next_step: 'Notionに相談項目を3行で書く',
        project_tag_id: tagByName('A社')?.id,
        reason: null as string | null,
        priority_score: 73,
        score_breakdown: { due: 60, impact: 74, urgency: 66, ease: 84, project_priority: 76, independence: 78 },
        estimate_min: 10,
        last_action_at: now,
      },

      // --- C社 (active 3件以上) ---
      {
        user_id: userId,
        title: '採用LP見出し2案を作成する',
        status: 'active',
        due_date: addDays(today, 1),
        next_step: '既存LP見出しを抜き出して2案に書き換える',
        project_tag_id: tagByName('C社')?.id,
        reason: 'レビュー前に叩き台が必要',
        priority_score: 85,
        score_breakdown: { due: 80, impact: 88, urgency: 78, ease: 82, project_priority: 90, independence: 92 },
        estimate_min: 30,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: '候補者返信テンプレを更新する',
        status: 'active',
        due_date: addDays(today, 2),
        next_step: '最新FAQ3件を返信テンプレへ反映する',
        project_tag_id: tagByName('C社')?.id,
        reason: null as string | null,
        priority_score: 74,
        score_breakdown: { due: 60, impact: 78, urgency: 66, ease: 80, project_priority: 82, independence: 78 },
        estimate_min: 20,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: '面談記事の構成メモを作る',
        status: 'active',
        due_date: addDays(today, 3),
        next_step: '既存記事3本から見出しを抜き出す',
        project_tag_id: tagByName('C社')?.id,
        reason: null as string | null,
        priority_score: 69,
        score_breakdown: { due: 50, impact: 72, urgency: 60, ease: 72, project_priority: 74, independence: 86 },
        estimate_min: 20,
        last_action_at: now,
      },

      // --- 未分類 (private想定, active 3件以上) ---
      {
        user_id: userId,
        title: '週末デート候補を3件に絞る',
        status: 'active',
        due_date: addDays(today, 4),
        next_step: '地図アプリで候補店を3件保存する',
        project_tag_id: undefined as string | undefined,
        reason: null as string | null,
        priority_score: 68,
        score_breakdown: { due: 50, impact: 70, urgency: 52, ease: 90, project_priority: 50, independence: 96 },
        estimate_min: 15,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: 'クリーニング受け取り日時を決める',
        status: 'active',
        due_date: addDays(today, 2),
        next_step: '店舗の営業時間を確認して受け取り時間を連絡する',
        project_tag_id: undefined as string | undefined,
        reason: null as string | null,
        priority_score: 62,
        score_breakdown: { due: 70, impact: 50, urgency: 58, ease: 76, project_priority: 42, independence: 76 },
        estimate_min: 10,
        last_action_at: now,
      },
      {
        user_id: userId,
        title: 'ランニングシューズ比較メモを作る',
        status: 'active',
        due_date: null,
        next_step: '候補3足の重量と価格をメモする',
        project_tag_id: undefined as string | undefined,
        reason: null as string | null,
        priority_score: 59,
        score_breakdown: { due: 0, impact: 62, urgency: 48, ease: 62, project_priority: 38, independence: 84 },
        estimate_min: 25,
        last_action_at: now,
      },

      // --- waiting（待ちリスト表示用） ---
      {
        user_id: userId,
        title: '広告配信面の除外設定を更新する',
        status: 'waiting',
        due_date: addDays(today, 3),
        next_step: '除外プレースメントを5件追加する',
        project_tag_id: tagByName('B社')?.id,
        reason: null as string | null,
        priority_score: 65,
        score_breakdown: { due: 60, impact: 72, urgency: 62, ease: 68, project_priority: 70, independence: 58 },
        estimate_min: 20,
        last_action_at: now,
      },
    ];

    const { data: todos } = await supabase
      .from('todos')
      .insert(todoRows)
      .select();

    // デモ要件: A社/B社/C社/未分類それぞれで active が3件以上あることを保証
    if (todos) {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const activeTodos = todos.filter((t) =>
        t.status === 'active'
        && (!!t.last_action_at ? new Date(t.last_action_at) >= sevenDaysAgo : true)
      );

      const aTagId = tagByName('A社')?.id ?? null;
      const bTagId = tagByName('B社')?.id ?? null;
      const cTagId = tagByName('C社')?.id ?? null;

      const countsByBucket = {
        'A社': activeTodos.filter((t) => t.project_tag_id === aTagId).length,
        'B社': activeTodos.filter((t) => t.project_tag_id === bTagId).length,
        'C社': activeTodos.filter((t) => t.project_tag_id === cTagId).length,
        '未分類': activeTodos.filter((t) => !t.project_tag_id).length,
      };

      const insufficient = Object.entries(countsByBucket)
        .filter(([, count]) => count < 3)
        .map(([bucket, count]) => `${bucket}:${count}`);

      if (insufficient.length > 0) {
        throw new Error(`デモデータ不足: ${insufficient.join(', ')}`);
      }
    }

    // --- daily_focus_v2 ---
    // T12-06: priority_score DESC で上位3件のactiveを選出（7日放置は除外）
    let dailyFocusCount = 0;
    if (todos && todos.length >= 3) {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const activeTodos = todos
        .filter(t => t.status === 'active' && new Date(t.last_action_at) >= sevenDaysAgo)
        .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0));
      const top3Ids = activeTodos.slice(0, 3).map(t => t.id);
      if (top3Ids.length > 0) {
        await supabase.from('daily_focus_v2').insert({
          user_id: userId,
          date: today,
          todo_ids: top3Ids,
        });
        dailyFocusCount = 1;
      }
    }

    // --- raw_memos ---
    await supabase.from('raw_memos').upsert({
      user_id: userId,
      content: `A社: 1on1で相談する論点を3行で整理
B社: 週次定例までに除外設定の更新理由をまとめる
C社: プロトタイプのデモ導線を見直す`,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    // --- user_profiles ---
    await supabase.from('user_profiles').insert({
      user_id: userId,
      profile_memo: `40歳、フリーランスエンジニア、3社（A社、B社、C社）の案件を掛け持ち
A社: AIコンサル
B社: DXコンサル
C社: プロトタイプ開発`,
      ai_organized_profile: DEFAULT_AI_ORGANIZED_PROFILE,
      scoring_prompt: DEFAULT_SCORING_PROMPT,
    });

    // --- full モード追加データ ---
    let notesCount = 0;
    let noteTagsCount = 0;
    let archivesCount = 0;

    if (mode === 'full') {
      // --- note_tags ---
      const { data: noteTags } = await supabase
        .from('note_tags')
        .insert([
          { user_id: userId, name: '会議', color: '#C4785C' },
          { user_id: userId, name: '個人', color: '#8B7E74' },
        ])
        .select();
      noteTagsCount = noteTags?.length || 0;

      const meetingTag = noteTags?.find(t => t.name === '会議');
      const personalTag = noteTags?.find(t => t.name === '個人');

      // --- notes ---
      const { data: notes } = await supabase
        .from('notes')
        .insert([
          // #1 pinned, project_tag: A社
          {
            user_id: userId,
            content: `週次レビューテンプレート

## 今週やったこと
-

## 今週学んだこと
-

## 来週やりたいこと
-`,
            pinned: true,
          },
          // #2 project_tag: B社
          {
            user_id: userId,
            content: `B社 請求運用チェックリスト

## 締め日
- 毎月末日 18:00

## 手順
- 請求書番号と稼働CSVを突合
- 差分があればSlackで確認`,
            pinned: false,
          },
          // #3 pinned, project_tag: C社
          {
            user_id: userId,
            content: `C社 プロトタイプデモ導線メモ

## 導線
- LP -> フォーム -> 完了画面

## 改善案
- フォーム項目を2つ削減
- 完了画面に次アクションを追加`,
            pinned: true,
          },
          // #4 プライベート（未分類）
          {
            user_id: userId,
            content: `週末候補メモ

## 行きたい場所
- 美術館
- カフェ
- 散歩コース`,
            pinned: false,
          },
          // #5 pinned, project_tag: B社
          {
            user_id: userId,
            content: `配信停止時の一次切り分け手順

## 30分版
- 配信設定の最終更新時刻を確認
- 直近24hの配信ログを抽出
- エラー上位3件を共有`,
            pinned: true,
          },
        ])
        .select();
      notesCount = notes?.length || 0;

      // --- note_project_tag_links ---
      if (notes) {
        const aTag = tagByName('A社');
        const bTag = tagByName('B社');
        const cTag = tagByName('C社');

        const projectTagLinks = [];
        if (notes[0] && aTag) {
          projectTagLinks.push({ note_id: notes[0].id, project_tag_id: aTag.id });
        }
        if (notes[1] && bTag) {
          projectTagLinks.push({ note_id: notes[1].id, project_tag_id: bTag.id });
        }
        if (notes[2] && cTag) {
          projectTagLinks.push({ note_id: notes[2].id, project_tag_id: cTag.id });
        }
        if (notes[4] && bTag) {
          projectTagLinks.push({ note_id: notes[4].id, project_tag_id: bTag.id });
        }
        if (projectTagLinks.length > 0) {
          await supabase.from('note_project_tag_links').insert(projectTagLinks);
        }
      }

      // --- note_tag_links ---
      if (notes && noteTags) {
        const noteTagLinks = [];
        if (notes[0] && meetingTag) {
          noteTagLinks.push({ note_id: notes[0].id, tag_id: meetingTag.id });
        }
        if (notes[1] && meetingTag) {
          noteTagLinks.push({ note_id: notes[1].id, tag_id: meetingTag.id });
        }
        if (notes[3] && personalTag) {
          noteTagLinks.push({ note_id: notes[3].id, tag_id: personalTag.id });
        }
        if (noteTagLinks.length > 0) {
          await supabase.from('note_tag_links').insert(noteTagLinks);
        }
      }

      // --- archives ---
      const aTagForArchive = tagByName('A社');
      await supabase.from('archives').insert([
        {
          user_id: userId,
          source_type: 'todo',
          source_id: '00000000-0000-0000-0000-000000000001',
          title: '月次の1on1ミーティング資料を作成',
          archive_reason: 'completed',
          archived_at: daysAgoISO(2),
          project_tag_id: aTagForArchive?.id || null,
          next_step: 'Notionで資料テンプレートを開く',
        },
        {
          user_id: userId,
          source_type: 'todo',
          source_id: '00000000-0000-0000-0000-000000000002',
          title: 'ブログ記事のアイデアを考える',
          archive_reason: 'forgotten',
          archived_at: daysAgoISO(5),
        },
      ]);
      archivesCount = 2;
    }

    return NextResponse.json({
      message: `デモデータをリセットしました（mode: ${mode}）`,
      mode,
      counts: {
        project_tags: projectTags?.length || 0,
        todos: todos?.length || 0,
        daily_focus_v2: dailyFocusCount,
        raw_memos: 1,
        notes: notesCount,
        note_tags: noteTagsCount,
        archives: archivesCount,
        user_profiles: 1,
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

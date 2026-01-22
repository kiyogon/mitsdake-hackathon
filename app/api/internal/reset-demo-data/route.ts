import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';

/**
 * POST: デモデータをリセット＆挿入
 * テスト用およびデモ用のデータを挿入する
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // usersテーブルから内部user_idを取得（todosテーブル用）
    let internalUserId: string | null = null;
    const { data: userRecord } = await supabase
      .from('users')
      .select('id')
      .eq('google_account_id', userId)
      .single();

    if (userRecord) {
      internalUserId = userRecord.id;
    }

    // ========================================
    // Step 1: 既存データを削除（順序が重要）
    // ========================================

    // 依存関係のある順に削除
    await supabase.from('knowledge_tags').delete().eq('knowledge_id', userId).neq('knowledge_id', userId); // ダミー条件
    await supabase.from('sorting_candidates').delete().eq('user_id', userId);
    await supabase.from('daily_focus').delete().eq('user_id', userId);
    await supabase.from('daily_focus_v2').delete().eq('user_id', userId);
    await supabase.from('task_scores').delete().eq('user_id', userId);
    await supabase.from('tasks').delete().eq('user_id', userId);
    // todosテーブルは内部user_idを使用
    if (internalUserId) {
      await supabase.from('todos').delete().eq('user_id', internalUserId);
    }
    await supabase.from('knowledge_items').delete().eq('user_id', userId);
    await supabase.from('tags').delete().eq('user_id', userId);
    await supabase.from('memos').delete().eq('user_id', userId);
    await supabase.from('user_profiles').delete().eq('user_id', userId);
    await supabase.from('today_schedules').delete().eq('user_id', userId);

    // ========================================
    // Step 2: デモデータを挿入
    // ========================================

    // タグを挿入
    const { data: tags } = await supabase
      .from('tags')
      .insert([
        { user_id: userId, name: '開発' },
        { user_id: userId, name: 'AI活用' },
        { user_id: userId, name: 'デザイン' },
        { user_id: userId, name: '料理レシピ' },
        { user_id: userId, name: '読書メモ' },
        { user_id: userId, name: 'ツール' },
        { user_id: userId, name: '副業' },
        { user_id: userId, name: '健康' },
      ])
      .select();

    // タスクを挿入（様々なステータス・期限タイプ）
    const { data: tasks } = await supabase
      .from('tasks')
      .insert([
        // === アクティブタスク（仕事） ===
        {
          user_id: userId,
          title: 'ECサイトの商品一覧ページのパフォーマンス改善',
          category: '仕事',
          status: 'active',
          due_type: 'today',
          estimate_min: 45,
          next_step: 'Chrome DevToolsのLighthouseでCurrent Scoreを確認する',
          completion_criteria: 'LCP 2.5秒以下、FID 100ms以下を達成',
        },
        {
          user_id: userId,
          title: '新機能のAPI設計書をNotionにまとめる',
          category: '仕事',
          status: 'active',
          due_type: 'tomorrow',
          estimate_min: 60,
          next_step: 'Notionを開いて「API設計」ページを新規作成する',
          completion_criteria: 'エンドポイント一覧、リクエスト/レスポンス例、認証方式が記載されている',
        },
        {
          user_id: userId,
          title: '金曜日のスプリントレビューのデモ準備',
          category: '仕事',
          status: 'active',
          due_type: 'week',
          estimate_min: 30,
          next_step: 'デモで見せる機能を3つピックアップする',
        },
        {
          user_id: userId,
          title: '新人エンジニアのコードレビュー（PR #234）',
          category: '仕事',
          status: 'active',
          due_type: 'today',
          estimate_min: 20,
          next_step: 'GitHubを開いてPR #234を表示する',
        },
        // === アクティブタスク（副業） ===
        {
          user_id: userId,
          title: 'クライアントA社のLP改修見積もり作成',
          category: '副業',
          status: 'active',
          due_type: 'week',
          estimate_min: 40,
          next_step: 'スプレッドシートで見積もりテンプレートを開く',
        },
        {
          user_id: userId,
          title: 'ポートフォリオサイトに最新の実績を追加',
          category: '副業',
          status: 'active',
          due_type: 'someday',
          estimate_min: 30,
        },
        // === アクティブタスク（プライベート） ===
        {
          user_id: userId,
          title: '来週の歯医者予約を取る',
          category: 'プライベート',
          status: 'active',
          due_type: 'tomorrow',
          estimate_min: 5,
          next_step: '電話帳から歯医者の番号を探す',
        },
        {
          user_id: userId,
          title: '確定申告用の医療費レシートを整理',
          category: 'プライベート',
          status: 'active',
          due_type: 'week',
          estimate_min: 20,
        },
        {
          user_id: userId,
          title: '週末に作る料理のレシピを決める',
          category: 'プライベート',
          status: 'active',
          due_type: 'week',
          estimate_min: 10,
          next_step: 'クックパッドで「鶏肉 簡単」で検索する',
        },
        // === 待ちタスク ===
        {
          user_id: userId,
          title: 'インフラチームからのAWS権限付与を待つ',
          category: '仕事',
          status: 'waiting',
          due_type: 'week',
          estimate_min: 5,
        },
        {
          user_id: userId,
          title: 'クライアントB社からのフィードバック待ち',
          category: '副業',
          status: 'waiting',
          due_type: 'someday',
          estimate_min: 10,
        },
        {
          user_id: userId,
          title: '注文した技術書の到着待ち',
          category: 'プライベート',
          status: 'waiting',
          due_type: 'week',
          estimate_min: 5,
        },
        // === いつかタスク ===
        {
          user_id: userId,
          title: 'Rustの基礎をUdemyで学ぶ',
          category: '学習',
          status: 'someday',
          due_type: 'someday',
          estimate_min: 180,
        },
        {
          user_id: userId,
          title: 'キッチンの収納を見直す',
          category: 'プライベート',
          status: 'someday',
          due_type: 'someday',
          estimate_min: 60,
        },
        {
          user_id: userId,
          title: 'ブログ記事「Next.js 15のServer Actions実践ガイド」を書く',
          category: '副業',
          status: 'someday',
          due_type: 'someday',
          estimate_min: 120,
        },
        // === 完了タスク ===
        {
          user_id: userId,
          title: '月次の1on1ミーティング資料を作成',
          category: '仕事',
          status: 'done',
          due_type: 'someday',
          estimate_min: 30,
          completed_at: new Date(Date.now() - 86400000).toISOString(),
        },
        {
          user_id: userId,
          title: 'チームSlackのカスタム絵文字を追加',
          category: '仕事',
          status: 'done',
          due_type: 'someday',
          estimate_min: 10,
          completed_at: new Date(Date.now() - 172800000).toISOString(),
        },
      ])
      .select();

    // タスクスコアを挿入
    if (tasks && tasks.length > 0) {
      const scores = tasks.slice(0, 5).map((task, index) => ({
        user_id: userId,
        task_id: task.id,
        impact_score: Math.max(1, 5 - index),
        urgency_score: Math.max(1, 4 - Math.floor(index / 2)),
        priority_score: 50 + (5 - index) * 10,
      }));
      await supabase.from('task_scores').insert(scores);
    }

    // 案件タグを挿入
    let projectTags: Array<{ id: string; name: string }> | null = null;
    if (internalUserId) {
      // 既存の案件タグを削除
      await supabase.from('project_tags').delete().eq('user_id', internalUserId);

      const { data: projectTagsData } = await supabase
        .from('project_tags')
        .insert([
          { user_id: internalUserId, name: 'A社', color: '#3B82F6', sort_order: 1 },
          { user_id: internalUserId, name: 'B社', color: '#10B981', sort_order: 2 },
          { user_id: internalUserId, name: 'C社', color: '#F59E0B', sort_order: 3 },
          { user_id: internalUserId, name: 'Private', color: '#8B5CF6', sort_order: 4 },
        ])
        .select();
      projectTags = projectTagsData;
    }

    // todosテーブルにデモデータを挿入（内部user_idを使用、案件タグ付き）
    let todos: Array<{ id: string }> | null = null;
    if (internalUserId && projectTags) {
      const aTag = projectTags.find(t => t.name === 'A社');
      const bTag = projectTags.find(t => t.name === 'B社');
      const cTag = projectTags.find(t => t.name === 'C社');
      const privateTag = projectTags.find(t => t.name === 'Private');

      const { data: todosData } = await supabase
        .from('todos')
        .insert([
          // === A社の案件 ===
          {
            user_id: internalUserId,
            title: '1週間後の勉強会の企画をする',
            status: 'active',
            due_date: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            next_step: '過去の勉強会資料を開く',
            project_tag_id: aTag?.id,
            reason: '来週の勉強会に間に合わせる必要があります',
          },
          {
            user_id: internalUserId,
            title: 'API設計レビューを依頼する',
            status: 'active',
            due_date: today,
            next_step: 'Slackでチームに連絡を入れる',
            project_tag_id: aTag?.id,
            reason: '今日が期限です',
          },
          // === B社の案件 ===
          {
            user_id: internalUserId,
            title: '引っ越しにかかる費用を表にまとめる',
            status: 'active',
            due_date: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
            next_step: 'スプレッドシートを新規作成する',
            project_tag_id: bTag?.id,
          },
          {
            user_id: internalUserId,
            title: 'クライアントへ進捗報告メールを送る',
            status: 'waiting',
            due_date: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
            next_step: 'Gmailを開いて下書きを作成する',
            project_tag_id: bTag?.id,
          },
          // === C社の案件 ===
          {
            user_id: internalUserId,
            title: '金融庁向けドキュメントのシステム方針を書く',
            status: 'active',
            due_date: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
            next_step: '要件一覧を読み直す',
            project_tag_id: cTag?.id,
          },
          // === Privateの案件 ===
          {
            user_id: internalUserId,
            title: '豚の角煮の作り方を調べる',
            status: 'active',
            due_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
            next_step: 'レシピサイトで材料を確認する',
            project_tag_id: privateTag?.id,
            reason: '明日の夕飯に作りたい',
          },
          {
            user_id: internalUserId,
            title: '来週の歯医者予約を取る',
            status: 'active',
            due_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
            next_step: '電話帳から歯医者の番号を探す',
            project_tag_id: privateTag?.id,
          },
          {
            user_id: internalUserId,
            title: '確定申告用の医療費レシートを整理',
            status: 'active',
            due_date: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
            project_tag_id: privateTag?.id,
          },
        ])
        .select();
      todos = todosData;

      // 今日のフォーカスを設定（daily_focus_v2テーブル）
      if (todos && todos.length >= 3) {
        await supabase.from('daily_focus_v2').insert({
          user_id: userId,
          date: today,
          todo_ids: [todos[0].id, todos[2].id, todos[4].id],
        });
      }
    }

    // ナレッジを挿入（より具体的な知識メモ）
    const { data: knowledgeItems } = await supabase
      .from('knowledge_items')
      .insert([
        // === 開発関連 ===
        {
          user_id: userId,
          title: 'Next.js App RouterでのRSC (React Server Components) の使い分け',
          url: 'https://nextjs.org/docs/app/building-your-application/rendering/server-components',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: 'Prismaでトランザクション: $transaction([]) でバッチ処理',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: 'TanStack Query v5の新機能: useQueryのgcTime設定',
          url: 'https://tanstack.com/query/latest',
          stage: 'trial',
        },
        {
          user_id: userId,
          title: 'VSCodeでマルチカーソル: Cmd+D で同じ単語を選択',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: 'Git rebase -i で直近のコミットを整理する方法',
          stage: 'proved',
        },
        // === AI関連 ===
        {
          user_id: userId,
          title: 'Claude APIのストリーミングレスポンス実装パターン',
          stage: 'trial',
        },
        {
          user_id: userId,
          title: 'プロンプト設計: Few-shot examplesで精度向上',
          stage: 'proved',
        },
        // === 料理レシピ ===
        {
          user_id: userId,
          title: '鶏むね肉を柔らかくする方法: 塩麹に30分漬ける',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: 'パスタを茹でる時の塩分: 水1Lに対して塩10g',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: '野菜炒めのコツ: 強火で短時間、水分を出さない',
          stage: 'trial',
        },
        // === ツール ===
        {
          user_id: userId,
          title: 'Notion AI: / コマンドでAI機能を呼び出せる',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: 'Arc ブラウザ: Cmd+T で新しいタブ、Cmd+S でスプリット',
          stage: 'proved',
        },
        // === 読書メモ ===
        {
          user_id: userId,
          title: '「エンジニアリングマネージャーの仕事」: 1on1は週1回30分が基本',
          stage: 'proved',
        },
        {
          user_id: userId,
          title: '「リファクタリング」: 小さなステップで安全に変更',
          stage: 'proved',
        },
      ])
      .select();

    // ナレッジとタグを紐付け
    if (knowledgeItems && tags) {
      const devTag = tags.find(t => t.name === '開発');
      const aiTag = tags.find(t => t.name === 'AI活用');
      const recipeTag = tags.find(t => t.name === '料理レシピ');
      const toolTag = tags.find(t => t.name === 'ツール');
      const bookTag = tags.find(t => t.name === '読書メモ');

      const tagMappings: { knowledge_id: string; tag_id: string }[] = [];

      // 開発関連（最初の5件）
      if (devTag) {
        knowledgeItems.slice(0, 5).forEach(k => {
          tagMappings.push({ knowledge_id: k.id, tag_id: devTag.id });
        });
      }
      // AI関連（6-7件目）
      if (aiTag) {
        knowledgeItems.slice(5, 7).forEach(k => {
          tagMappings.push({ knowledge_id: k.id, tag_id: aiTag.id });
        });
      }
      // 料理レシピ（8-10件目）
      if (recipeTag) {
        knowledgeItems.slice(7, 10).forEach(k => {
          tagMappings.push({ knowledge_id: k.id, tag_id: recipeTag.id });
        });
      }
      // ツール（11-12件目）
      if (toolTag) {
        knowledgeItems.slice(10, 12).forEach(k => {
          tagMappings.push({ knowledge_id: k.id, tag_id: toolTag.id });
        });
      }
      // 読書メモ（13-14件目）
      if (bookTag) {
        knowledgeItems.slice(12, 14).forEach(k => {
          tagMappings.push({ knowledge_id: k.id, tag_id: bookTag.id });
        });
      }

      if (tagMappings.length > 0) {
        await supabase.from('knowledge_tags').insert(tagMappings);
      }
    }

    // メモを挿入（より現実的な内容）
    await supabase.from('memos').insert({
      user_id: userId,
      sorted: '# 整理済みメモ\n\n## 今週の目標\n- ECサイトのパフォーマンス改善を完了させる\n- 副業の見積もりを提出する\n\n## 買い物リスト\n- 無印良品でファイルボックス\n- ダイソーで100円クリップ',
      unsorted: `来週の1on1で話すこと: キャリアの方向性について相談
新しいモニターアームが欲しい、Amazonで調べる
週末の晩ごはん: 鶏肉の照り焼き、副菜は小松菜のおひたし
確定申告の書類、2月中に整理する
チームの飲み会、金曜日に設定したい
Next.js 15のキャッシュ戦略について記事を書く
ジムの契約更新、来月まで
親の誕生日プレゼント何にしよう
Claude MCPサーバーの作り方を調べる
歯医者の予約、午後がいい
美容院の予約を取る（前回から2ヶ月経った）
冷蔵庫の野菜室の整理
会社の健康診断の結果を確認
友人の結婚式のご祝儀袋を買う
車検の見積もり、3社比較する
部屋の模様替えのアイデアをPinterestで探す`,
    });

    // ノートを挿入（多様なデモデータ）
    if (internalUserId) {
      await supabase.from('notes').delete().eq('user_id', internalUserId);
      await supabase.from('notes').insert([
        {
          user_id: internalUserId,
          content: `週次レビューテンプレート

## 今週やったこと
-

## 今週学んだこと
-

## 来週やりたいこと
-

## 振り返り（KPT）
### Keep（続けたいこと）
-

### Problem（改善したいこと）
-

### Try（挑戦したいこと）
- `,
          pinned: true,
        },
        {
          user_id: internalUserId,
          content: `1on1 ミーティングメモ

## 相手: 山田さん
## 日時: 2026/1/13

### 話したこと
- キャリアの方向性について
- 現在のプロジェクトの進捗
- スキルアップしたい領域

### ネクストアクション
- 技術書の輪読会を提案する
- 次回は2週間後`,
          pinned: false,
        },
        {
          user_id: internalUserId,
          content: `鶏肉の照り焼きレシピ

## 材料（2人分）
- 鶏もも肉 300g
- しょうゆ 大さじ2
- みりん 大さじ2
- 酒 大さじ1
- 砂糖 小さじ1

## 作り方
1. 鶏肉を一口大に切る
2. フライパンに油を熱し、皮目から焼く
3. 両面に焼き色がついたら調味料を加える
4. 煮詰めながら絡める
5. 完成！

## コツ
- 皮目をカリカリに焼くと美味しい
- 火が強すぎると焦げるので注意`,
          pinned: true,
        },
        {
          user_id: internalUserId,
          content: `読書メモ: エンジニアリングマネージャーの仕事

## 概要
エンジニアリングマネージャーの役割と実践について書かれた本。

## 印象に残った点
- 1on1は週1回30分が基本
- フィードバックは具体的に、すぐに
- チームの心理的安全性が最優先

## 実践したいこと
- 週次の1on1を習慣化
- 称賛は公の場で、指摘は1対1で`,
          pinned: false,
        },
        {
          user_id: internalUserId,
          content: `プロジェクト振り返り: ECサイトリニューアル

## プロジェクト概要
- 期間: 2025/10 〜 2026/1
- チーム: 5名
- 技術: Next.js, Prisma, PostgreSQL

## よかった点
- スプリント単位でのリリースが機能した
- デザイナーとの連携がスムーズだった

## 改善点
- テストカバレッジが低かった
- ドキュメント整備が後回しになった

## 次に活かすこと
- テストファーストで進める
- 週1でドキュメント更新タイムを設ける`,
          pinned: false,
        },
        {
          user_id: internalUserId,
          content: `旅行計画: 京都 3月中旬

## 日程
3月15日(土) 〜 17日(月) 2泊3日

## 宿泊先候補
- ホテルA（京都駅徒歩5分）
- 町家ゲストハウス（祇園エリア）

## 行きたい場所
- 清水寺（朝イチがおすすめ）
- 嵐山 竹林の道
- 伏見稲荷大社
- 錦市場で食べ歩き

## 予算
- 宿泊: 25,000円
- 交通: 15,000円
- 食事・観光: 20,000円
合計: 約60,000円`,
          pinned: false,
        },
        {
          user_id: internalUserId,
          content: `副業の確定申告メモ

## 必要書類
- 源泉徴収票（本業）
- 支払調書（副業クライアントから）
- 経費の領収書（PC、書籍、サーバー代など）
- 青色申告決算書

## 経費として計上できるもの
- PC周辺機器
- 技術書・参考書
- サーバー/ドメイン代
- 勉強会参加費
- 交通費（打ち合わせ用）

## 締め切り
2026年3月15日まで`,
          pinned: true,
        },
        {
          user_id: internalUserId,
          content: `筋トレメニュー

## 月・木（上半身）
- ベンチプレス 10x3
- ダンベルフライ 12x3
- ショルダープレス 10x3
- ラットプルダウン 12x3

## 火・金（下半身）
- スクワット 10x3
- レッグプレス 12x3
- レッグカール 12x3
- カーフレイズ 15x3

## 目標
- 3ヶ月でベンチプレス60kg
- 体脂肪率15%以下`,
          pinned: false,
        },
      ]);
    }

    // プロファイルを挿入（詳細な情報）
    await supabase.from('user_profiles').insert({
      user_id: userId,
      profile_memo: `【基本情報】
32歳、Webエンジニア、東京在住

【仕事】
- スタートアップで新規プロダクト開発リーダー
- フロントエンド: Next.js / React / TypeScript
- バックエンド: Node.js / PostgreSQL
- チームメンバー5名のマネジメント

【副業】
- フリーランスでWeb制作を月2-3件受注
- LP制作、コーポレートサイト改修など

【性格・作業スタイル】
- 朝型、午前中に集中作業したい
- 細かいタスクは後回しにしがち
- ドキュメント作成が苦手
- 新しい技術を試すのが好き

【プライベート】
- 趣味: 料理、読書（技術書・ビジネス書）
- 週2回ジムに通いたい（なかなか行けてない）
- 確定申告は毎年ギリギリ`,
      profile_summary: '朝型のWebエンジニア。新技術好きだがドキュメントは苦手。細かいタスクを後回しにする傾向あり。',
    });

    return NextResponse.json({
      message: 'デモデータをリセットしました',
      counts: {
        tasks: tasks?.length || 0,
        todos: todos?.length || 0,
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

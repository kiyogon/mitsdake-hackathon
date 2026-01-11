/**
 * AI プロンプト構築ユーティリティ
 * Gemini API用のプロンプトテンプレートを管理
 */

import { Task, KnowledgeItem } from '@/types/database';

// ==================== タスク評価プロンプト ====================

export interface TaskForEvaluation {
  id: string;
  title: string;
  next_step: string | null;
  done_definition: string | null;
  category: string;
  due_type: string;
  estimate_min: number | null;
  status: string;
  created_at: string;
}

/**
 * タスク評価用プロンプトを生成
 * タスクのインパクトスコアと緊急度スコアを1-5で評価
 */
export function buildTaskEvaluationPrompt(tasks: TaskForEvaluation[]): string {
  const taskList = tasks
    .map(
      (t, i) =>
        `${i + 1}. [${t.id}] ${t.title}
   - カテゴリ: ${t.category}
   - 期限タイプ: ${t.due_type}
   - 見積もり時間: ${t.estimate_min != null ? `${t.estimate_min}分` : '未設定'}
   - 次の一手: ${t.next_step || 'なし'}
   - 完了条件: ${t.done_definition || 'なし'}`
    )
    .join('\n\n');

  return `あなたはタスク管理の専門家です。以下のタスクを評価してください。

## 評価基準

### インパクトスコア (impact_score: 1-5)
- 5: 人生・キャリアを大きく左右する重要タスク
- 4: 業務・生活に大きな影響がある
- 3: 標準的な重要度
- 2: やらなくても大きな問題にはならない
- 1: 些細なタスク

### 緊急度スコア (urgency_score: 1-5)
- 5: 今日中に対応必須
- 4: 明日までに対応が必要
- 3: 今週中に対応
- 2: いつかやればよい
- 1: 期限なし

## タスク一覧

${taskList}

## 出力形式

以下のJSON形式で出力してください。他のテキストは不要です。

\`\`\`json
{
  "evaluations": [
    {
      "task_id": "タスクID",
      "impact_score": 1-5の数値,
      "urgency_score": 1-5の数値,
      "reason": "評価理由（1文）"
    }
  ]
}
\`\`\``;
}

// ==================== 次の一手生成プロンプト ====================

export interface TaskForNextStep {
  id: string;
  title: string;
  next_step: string | null;
  done_definition: string | null;
  category: string;
}

export interface CompletedStep {
  step: string;
  completed_at: string;
}

export interface TaskForNextStepWithHistory {
  id: string;
  title: string;
  next_step: string | null;
  done_definition: string | null;
  category: string;
  completed_next_steps: CompletedStep[];
}

/**
 * 次の一手生成用プロンプトを生成
 */
export function buildNextStepPrompt(task: TaskForNextStep): string {
  return `あなたはGTD（Getting Things Done）の専門家です。以下のタスクに対して「次の一手」と「完了条件」を提案してください。

## タスク情報

- タイトル: ${task.title}
- カテゴリ: ${task.category}
- 現在の次の一手: ${task.next_step || 'なし'}
- 現在の完了条件: ${task.done_definition || 'なし'}

## 提案のガイドライン

### 次の一手 (next_step)
- 具体的で即座に実行可能なアクション
- 動詞で始める（例: 「〜を開く」「〜に電話する」「〜を書く」）
- 曖昧な表現は避ける（×「検討する」→○「A案とB案の比較表を作成する」）
- 15分以内で完了できる粒度が理想

### 完了条件 (done_definition)
- タスクが完了したと判断できる明確な状態
- 客観的に確認可能な条件
- 例: 「メールを送信完了」「ファイルをGoogleドライブにアップロード済み」

## 出力形式

以下のJSON形式で出力してください。他のテキストは不要です。

\`\`\`json
{
  "next_step": "具体的な次の一手",
  "done_definition": "明確な完了条件"
}
\`\`\``;
}

/**
 * 次の一手生成用プロンプト（履歴とプロファイル考慮版）
 * 既に完了した次の一手を考慮して、次のステップを提案
 */
export function buildNextStepWithHistoryPrompt(
  task: TaskForNextStepWithHistory,
  profileSummary?: string
): string {
  const completedStepsText = task.completed_next_steps.length > 0
    ? task.completed_next_steps
        .map((s, i) => `${i + 1}. ${s.step}`)
        .join('\n')
    : 'なし';

  const profileSection = profileSummary
    ? `## ユーザープロファイル

${profileSummary}

`
    : '';

  return `あなたはGTD（Getting Things Done）の専門家です。以下のタスクに対して「次の一手」と「完了条件」を提案してください。

${profileSection}## タスク情報

- タイトル: ${task.title}
- カテゴリ: ${task.category}
- 現在の完了条件: ${task.done_definition || 'なし'}

## 既に完了した次の一手

${completedStepsText}

## 提案のガイドライン

### 次の一手 (next_step)
- 具体的で即座に実行可能なアクション
- 動詞で始める（例: 「〜を開く」「〜に電話する」「〜を書く」）
- 曖昧な表現は避ける（×「検討する」→○「A案とB案の比較表を作成する」）
- 15分以内で完了できる粒度が理想
- **重要**: 既に完了した次の一手とは異なる、次のステップを提案すること
- ユーザーの作業スタイルに合わせた提案を心がける

### 完了条件 (done_definition)
- タスクが完了したと判断できる明確な状態
- 客観的に確認可能な条件
- 例: 「メールを送信完了」「ファイルをGoogleドライブにアップロード済み」

## 出力形式

以下のJSON形式で出力してください。他のテキストは不要です。

\`\`\`json
{
  "next_step": "具体的な次の一手",
  "done_definition": "明確な完了条件"
}
\`\`\``;
}

// ==================== メモ整理プロンプト ====================

/**
 * メモ整理用プロンプトを生成
 * Phase 3でルールベースモックからAIに置き換え
 */
export function buildMemoSortingPrompt(memoText: string): string {
  return `あなたはタスク管理の専門家です。以下のメモを分析し、タスクとナレッジに分類してください。

## メモ内容

${memoText}

## 分類ガイドライン

### タスク (task)
- やるべきこと、アクションが必要な項目
- 期限があるもの
- 動詞を含む文（〜する、〜を買う、〜に連絡する）

### ナレッジ (knowledge)
- 学んだこと、気づき、参考情報
- URL、リンク
- TIP:、MEMO:、参考: で始まる項目
- 「〜がわかった」「〜を知った」などの学び

### 期限タイプ (due_type) ※タスクの場合のみ
- today: 「今日」「本日」「至急」「ASAP」を含む
- tomorrow: 「明日」「翌日」を含む
- week: 「今週」「週末」「週内」を含む
- someday: 上記以外

## 出力形式

以下のJSON形式で出力してください。他のテキストは不要です。

\`\`\`json
{
  "candidates": [
    {
      "title": "項目のテキスト",
      "kind": "task" または "knowledge",
      "due_type": "today/tomorrow/week/someday（タスクの場合のみ）",
      "reason": "分類理由（1文）"
    }
  ]
}
\`\`\``;
}

// ==================== プロファイル要約プロンプト ====================

export interface ProfileData {
  completedTaskCount: number;
  averageCompletionTime: number;
  topCategories: string[];
  knowledgeCount: number;
  recentKnowledge: Pick<KnowledgeItem, 'title' | 'stage'>[];
}

/**
 * プロファイル要約用プロンプトを生成
 * タスク優先順位付けに活用するための情報を抽出
 */
export function buildProfileSummaryPrompt(
  memoText: string,
  profileData: ProfileData
): string {
  const recentKnowledgeList = profileData.recentKnowledge
    .map((k) => `- ${k.title} (${k.stage === 'proved' ? '実証済み' : 'お試し'})`)
    .join('\n');

  return `あなたはタスク管理の専門家です。以下の情報を分析し、ユーザーのプロファイルを抽出してください。
このプロファイルは、タスクの優先順位決定や「次の一手」の提案に活用されます。

## ユーザーのメモ（自己紹介・活動内容）

${memoText}

## 統計データ

- 完了タスク数: ${profileData.completedTaskCount}件
- 平均完了時間: ${profileData.averageCompletionTime}分
- よく使うカテゴリ: ${profileData.topCategories.join(', ') || 'なし'}
- ナレッジ数: ${profileData.knowledgeCount}件

## 最近のナレッジ

${recentKnowledgeList || 'なし'}

## 抽出のガイドライン

### summary（プロファイル要約）
- ユーザーが**どんな仕事**をしているか（職種、役割、クライアント名）を明記
- **個人開発プロジェクト**があれば名前を含める
- **趣味**も含める
- 3-4文で具体的にまとめる（抽象的な表現は避ける）

### interests（興味・関心）
- 具体的な技術領域（AI、DX、セキュリティ等）
- 取り組んでいるプロジェクト名
- 趣味・プライベートの関心事

### work_style（作業スタイル）
- 複数のクライアント/プロジェクトを並行している場合はその旨を含める
- 統計データからわかる傾向（タスク完了ペース等）

## 出力形式

以下のJSON形式で出力してください。他のテキストは不要です。

\`\`\`json
{
  "summary": "具体的なプロファイル要約（職種・プロジェクト・趣味を含む3-4文）",
  "interests": ["具体的な興味・関心1", "具体的な興味・関心2", "具体的な興味・関心3", "具体的な興味・関心4", "具体的な興味・関心5"],
  "work_style": "作業スタイルの特徴（並行プロジェクト数など）"
}
\`\`\``;
}

// ==================== 共通ユーティリティ ====================

/**
 * システムプロンプトを取得
 */
export function getSystemPrompt(): string {
  return `あなたはMITSUDAKEというタスク管理アプリのAIアシスタントです。
ユーザーの生産性向上をサポートするため、以下の原則に従ってください：

1. 具体的で実行可能なアドバイスを提供する
2. GTD（Getting Things Done）の考え方を取り入れる
3. シンプルで分かりやすい日本語を使う
4. 必ず指定されたJSON形式で出力する
5. JSON以外のテキストは出力しない`;
}

/**
 * プロンプトのトークン数を概算（日本語は1文字≒2トークン）
 */
export function estimateTokenCount(text: string): number {
  // 英数字は1文字≒0.25トークン、日本語は1文字≒2トークン
  const asciiChars = (text.match(/[\x00-\x7F]/g) || []).length;
  const nonAsciiChars = text.length - asciiChars;
  return Math.ceil(asciiChars * 0.25 + nonAsciiChars * 2);
}

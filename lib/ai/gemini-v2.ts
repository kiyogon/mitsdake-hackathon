/**
 * Phase 2: AI連携実装
 * Gemini API を使用した新コンセプト向けAI関数
 */

import { callGeminiWithFallback, GeminiAPIError } from './client';
import type { Todo, UserProfile, SortingCandidateV2 } from '@/types/database';

// ==================== プロンプト ====================

const SELECT_DAILY_FOCUS_PROMPT = `
あなたはタスク管理のエキスパートです。GTDとタスク管理の概念に基づき、
以下のやることリストから「今やるべき3つ」を選んでください。

【選定基準】
1. 早めに手を付けるべきものを優先
   - 期限が近いもの
   - 長期間放置されているもの
2. ユーザーがやりたくなさそうなものを優先
   - 億劫そうなタスク
   - 先延ばしにしがちなタスク

【ユーザープロファイル】
{profileSummary}

【やることリスト】
{todoList}

【出力形式】
JSON形式で3件のtodo_idを返してください。他の説明は不要です。
{"todo_ids": ["id1", "id2", "id3"]}
`;

const GENERATE_NEXT_STEP_PROMPT = `
あなたはタスク実行のコーチです。
以下のやることを始めるための「最初の一手（Baby Step）」を提案してください。

【やること】
{todoTitle}

【ユーザープロファイル】
{profileSummary}

【要件】
- 5分以内で完了できる具体的な行動
- 道具や場所を明示（例: "Notionを開いて"、"メールアプリで"）
- 成果物を明示（例: "タイトルを書く"、"1件送る"）

【出力形式】
JSON形式で返してください。他の説明は不要です。
{"next_step": "具体的な行動"}
`;

const SORT_MEMO_PROMPT = `
あなたはメモ整理のエキスパートです。
以下の雑メモから「やること」と「ノート（知識メモ）」を抽出してください。

【雑メモ】
{rawMemoContent}

【ユーザープロファイル】
{profileSummary}

【抽出ルール】
- やること: 行動を伴うもの、期限があるもの
- ノート: 知識、参考情報、レシピなど
- 期限の認識:
  - "明日" → 翌日の日付
  - "明後日" → 2日後
  - "今度の土曜日" → 次の土曜日
  - "来週" → 来週の月曜日
  - 認識できない場合は null

【今日の日付】
{today}

【出力形式】
JSON形式で返してください。他の説明は不要です。
{
  "candidates": [
    {
      "original_text": "元のテキスト",
      "kind": "todo" または "note",
      "title": "抽出されたタイトル",
      "suggested_due_date": "YYYY-MM-DD" または null
    }
  ]
}
`;

// ==================== 型定義 ====================

interface SelectDailyFocusResponse {
  todo_ids: string[];
}

interface NextStepResponse {
  next_step: string;
}

interface SortMemoResponse {
  candidates: Array<{
    original_text: string;
    kind: 'todo' | 'note';
    title: string;
    suggested_due_date: string | null;
  }>;
}

// ==================== ユーティリティ ====================

/**
 * 安全なJSONパース（AIレスポンスのマークダウンコードブロックを除去）
 */
function safeParseJson<T = unknown>(text: string): T | null {
  try {
    const cleaned = text
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

// ==================== AI関数 ====================

/**
 * 3つだけ選定（AIで今日やるべき3つを選ぶ）
 */
export async function selectDailyFocusWithAI(
  todos: Todo[],
  profile: UserProfile | null
): Promise<string[]> {
  const todoList = todos.map(t => ({
    id: t.id,
    title: t.title,
    due_date: t.due_date,
    last_action_at: t.last_action_at,
  }));

  const prompt = SELECT_DAILY_FOCUS_PROMPT
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）')
    .replace('{todoList}', JSON.stringify(todoList, null, 2));

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<SelectDailyFocusResponse>(text);

    if (!json || !Array.isArray(json.todo_ids)) {
      console.error('Invalid AI response for selectDailyFocus:', text);
      // フォールバック: 最初の3件を返す
      return todos.slice(0, 3).map(t => t.id);
    }

    return json.todo_ids;
  } catch (error) {
    console.error('AI selection failed:', error);
    // フォールバック: 最初の3件を返す
    return todos.slice(0, 3).map(t => t.id);
  }
}

/**
 * 次の一手生成（AIで具体的なBaby Stepを提案）
 */
export async function generateNextStepWithAI(
  title: string,
  profile: UserProfile | null
): Promise<string> {
  const prompt = GENERATE_NEXT_STEP_PROMPT
    .replace('{todoTitle}', title)
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）');

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<NextStepResponse>(text);

    if (!json || !json.next_step) {
      console.error('Invalid AI response for generateNextStep:', text);
      return `「${title}」を始める準備をする`;  // フォールバック
    }

    return json.next_step;
  } catch (error) {
    console.error('AI next step generation failed:', error);
    return `「${title}」を始める準備をする`;  // フォールバック
  }
}

/**
 * 雑メモ整理（AIでやること/ノートを抽出）
 */
export async function sortMemoWithAI(
  content: string,
  profile: UserProfile | null
): Promise<SortMemoResponse['candidates']> {
  const today = new Date().toISOString().split('T')[0];
  const prompt = SORT_MEMO_PROMPT
    .replace('{rawMemoContent}', content)
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）')
    .replace('{today}', today);

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<SortMemoResponse>(text);

    if (!json || !Array.isArray(json.candidates)) {
      console.error('Invalid AI response for sortMemo:', text);
      return [];  // フォールバック: 空配列
    }

    return json.candidates;
  } catch (error) {
    console.error('AI sort memo failed:', error);
    return [];  // フォールバック: 空配列
  }
}

/**
 * プロファイル要約生成（旧API、後方互換のため残す）
 */
export async function summarizeProfileWithAI(profileMemo: string): Promise<string> {
  return organizeProfileWithAI(profileMemo);
}

/**
 * 【AI】プロフィール整理（Phase 3 新規）
 * 出力は150文字以内に制限（REQ-007: 3つだけ選定の参考情報として活用しやすい長さ）
 */
const MAX_PROFILE_LENGTH = 150;

export async function organizeProfileWithAI(profileMemo: string): Promise<string> {
  const prompt = `
以下のプロフィールメモを整理してください。
やること選定の参考になるよう、性格や作業スタイルの特徴を簡潔にまとめてください。

【プロフィールメモ】
${profileMemo}

【出力形式】
JSON形式で返してください。他の説明は不要です。
{"ai_organized_profile": "整理されたプロフィール（150文字以内）"}
`;

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<{ ai_organized_profile: string }>(text);

    if (!json || !json.ai_organized_profile) {
      return profileMemo.slice(0, MAX_PROFILE_LENGTH);  // フォールバック
    }

    // AI応答が150文字を超えた場合も切り捨て
    const result = json.ai_organized_profile;
    if (result.length > MAX_PROFILE_LENGTH) {
      console.warn(`AI organized profile exceeded ${MAX_PROFILE_LENGTH} chars, truncating`);
      return result.slice(0, MAX_PROFILE_LENGTH);
    }

    return result;
  } catch (error) {
    console.error('AI organize profile failed:', error);
    return profileMemo.slice(0, MAX_PROFILE_LENGTH);  // フォールバック
  }
}

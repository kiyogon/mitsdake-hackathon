/**
 * Phase 2: AI連携実装
 * Gemini API を使用した新コンセプト向けAI関数
 */

import { callGeminiWithFallback } from './client';
import { extractJsonFromResponse } from './parser';
import type { UserProfile } from '@/types/database';
import { resolveScoringPrompt } from '@/lib/constants/scoring';

// ==================== プロンプト ====================

const SORT_MEMO_PROMPT = `
あなたはメモ整理のエキスパートです。
以下の雑メモから「やること」と「ノート（知識メモ）」を抽出してください。

【雑メモ】
{rawMemoContent}

【ユーザープロファイル】
{profileSummary}

【スコアリング設定】
{scoringPrompt}

【抽出ルール】
- やること: 行動を伴うもの、期限があるもの
- ノート: 知識、参考情報、レシピなど
- 期限の認識:
  - "明日" → 翌日の日付
  - "明後日" → 2日後
  - "今度の土曜日" → 次の土曜日
  - "来週" → 来週の月曜日
  - 認識できない場合は null
- やること候補にはスコアリング情報を付与:
  - score_breakdown: 6軸スコア（各0-100整数）
    - due: 期限緊急度（期限なし=0、今日=100、明日=80、今週=50）
    - impact: ビジネス・キャリア・生活への影響度
    - urgency: 期限以外の緊急性
    - ease: 取り掛かりやすさ（短時間で着手できるほど高い）
    - project_priority: 案件の重要度
    - independence: 独立性（他者依存が少ないほど高い）
  - priority_score: 6軸の平均値（round）
  - next_step: 最初の一手（5分以内で完了できる具体的な行動）
  - reason: このタスクを優先すべき理由（1文）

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
      "suggested_due_date": "YYYY-MM-DD" または null,
      "score_breakdown": {"due": 50, "impact": 60, "urgency": 40, "ease": 70, "project_priority": 30, "independence": 80},
      "priority_score": 55,
      "next_step": "具体的な最初の一手（todoの場合のみ）",
      "reason": "優先理由（todoの場合のみ）"
    }
  ]
}
`;

// ==================== 型定義 ====================

interface SortMemoResponse {
  candidates: Array<{
    original_text: string;
    kind: 'todo' | 'note';
    title: string;
    suggested_due_date: string | null;
    score_breakdown?: { due: number; impact: number; urgency: number; ease: number; project_priority: number; independence: number };
    priority_score?: number;
    next_step?: string;
    reason?: string;
  }>;
}

// ==================== ユーティリティ ====================

/**
 * 安全なJSONパース（共通ユーティリティ extractJsonFromResponse を使用）
 * 失敗時は raw レスポンスを warn ログに残して null を返す
 */
function safeParseJson<T = unknown>(text: string): T | null {
  try {
    const jsonStr = extractJsonFromResponse(text);
    return JSON.parse(jsonStr) as T;
  } catch (err) {
    console.warn('[Gemini] JSON parse failed:', err instanceof Error ? err.message : err, '| raw:', text.slice(0, 200));
    return null;
  }
}

// ==================== AI関数 ====================

/**
 * 雑メモ整理（AIでやること/ノートを抽出）
 * T13-03: 戻り値を { candidates, aiSuccess } に変更。失敗を無音化しない。
 */
export async function sortMemoWithAI(
  content: string,
  profile: UserProfile | null,
  scoringPrompt?: string
): Promise<{ candidates: SortMemoResponse['candidates']; aiSuccess: boolean }> {
  const today = new Date().toISOString().split('T')[0];
  const prompt = SORT_MEMO_PROMPT
    .replace('{rawMemoContent}', content)
    .replace('{profileSummary}', profile?.ai_organized_profile || '（プロファイル未設定）')
    .replace('{scoringPrompt}', resolveScoringPrompt(scoringPrompt))
    .replace('{today}', today);

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<SortMemoResponse>(text);

    if (!json || !Array.isArray(json.candidates)) {
      console.error('Invalid AI response for sortMemo:', text);
      return { candidates: [], aiSuccess: false };
    }

    return { candidates: json.candidates, aiSuccess: true };
  } catch (error) {
    console.error('AI sort memo failed:', error);
    return { candidates: [], aiSuccess: false };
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
 * 出力はコンパクトな構造化メモに制限
 */
const MAX_PROFILE_LENGTH = 220;

export async function organizeProfileWithAI(profileMemo: string): Promise<string> {
  const prompt = `
以下のプロフィールメモから、タスク判断に必要な最小情報だけを抽出して構造化してください。
推測で情報を足さず、入力にある事実だけを書くこと。

【プロフィールメモ】
${profileMemo}

【要件】
- 長文説明は不要。短く、機械が参照しやすい構造にする
- 1項目は1行
- 必須で含める項目:
  - 基本: 年齢（あれば）/職種/働き方
  - 案件: 案件名と役割（複数ある場合は全件）
  - 優先軸: 作業判断に使える軸を1〜2行

【出力形式】
JSON形式で返してください。他の説明は不要です。
{
  "ai_organized_profile": "基本\\n- 40歳 / フリーランスエンジニア / 複業\\n案件\\n- A社: AIコンサル\\n- B社: DXコンサル\\n- C社: プロトタイプ開発\\n優先軸\\n- 案件切替コストを下げる\\n- 最初の一手が明確なタスクを優先"
}
`;

  try {
    const text = await callGeminiWithFallback(prompt);
    const json = safeParseJson<{ ai_organized_profile: string }>(text);

    if (!json || !json.ai_organized_profile) {
      return profileMemo.slice(0, MAX_PROFILE_LENGTH);  // フォールバック
    }

    // AI応答が上限を超えた場合は切り捨て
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

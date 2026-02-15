/**
 * Gemini API クライアント（SDK + モデルフォールバック）
 *
 * 参照: 20260131mogi/lib/gemini.ts
 * 仕様: docs/feedback/feedback_2026-02-15-1146GeminiAPI実装指示書.md
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { getSystemPrompt } from './prompts';

// ==================== 設定 ====================

const API_KEY = process.env.GEMINI_API_KEY;

/**
 * モデル候補（優先順に試行）
 * 先頭モデルが503/429でダウンしている場合、次のモデルへフォールバック
 */
const MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

// ==================== エラー ====================

export class GeminiAPIError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'GeminiAPIError';
  }
}

// ==================== SDK クライアント ====================

/**
 * 指定インデックスのモデルを取得（SDK）
 */
function getGeminiModel(modelIndex = 0) {
  if (!API_KEY) {
    throw new GeminiAPIError(
      'GEMINI_API_KEY が設定されていません。.env.local に GEMINI_API_KEY を設定してください。'
    );
  }
  const modelName = MODELS[modelIndex] || MODELS[MODELS.length - 1];
  const genAI = new GoogleGenerativeAI(API_KEY);
  return {
    model: genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }),
    modelName,
  };
}

/**
 * フォールバック判定: 503/429/overloaded なら次モデルへ
 */
function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('503') || msg.includes('429') || msg.includes('overloaded');
}

// ==================== メイン API ====================

export interface GeminiConfig {
  apiKey?: string;
  maxRetries?: number;
  retryDelayMs?: number;
}

/**
 * Gemini APIをモデルフォールバック付きで呼び出す
 *
 * - モデル候補を順に試行（gemini-2.5-flash → gemini-2.0-flash）
 * - 503/429/overloaded は次モデルへフォールバック
 * - その他エラーは即時失敗
 * - responseMimeType: "application/json" を常時設定
 */
export async function callGeminiWithFallback(
  prompt: string,
  _config?: Partial<GeminiConfig>
): Promise<string> {
  if (!API_KEY) {
    throw new GeminiAPIError(
      'GEMINI_API_KEY is not configured. Please set it in .env.local'
    );
  }

  const systemPrompt = getSystemPrompt();
  const fullPrompt = `${systemPrompt}\n\n${prompt}`;

  let lastError: unknown;

  for (let i = 0; i < MODELS.length; i++) {
    try {
      const { model, modelName } = getGeminiModel(i);
      const result = await model.generateContent(fullPrompt);
      const text = result.response.text();

      if (!text) {
        throw new GeminiAPIError('Empty response from Gemini API');
      }

      return text;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);

      if (isRetryableError(err)) {
        // G-04: フォールバック発生時のログ（モデル名と理由を記録）
        console.warn(
          `[Gemini] Model ${i}/${MODELS.length - 1} (${MODELS[i]}) failed: ${msg} → trying next model`
        );
        continue;
      }

      // リトライ不可なエラーは即時失敗
      throw err instanceof GeminiAPIError
        ? err
        : new GeminiAPIError(msg, undefined, err);
    }
  }

  throw lastError instanceof GeminiAPIError
    ? lastError
    : new GeminiAPIError(
        'すべてのモデルが利用できません',
        undefined,
        lastError
      );
}

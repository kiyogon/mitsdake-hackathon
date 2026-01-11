/**
 * Gemini API クライアント
 * AI機能のバックエンドとしてGemini APIを使用
 */

import { getSystemPrompt } from './prompts';

// ==================== 設定 ====================

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

export interface GeminiConfig {
  apiKey: string;
  maxRetries?: number;
  retryDelayMs?: number;
}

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

// ==================== レスポンス型 ====================

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
    finishReason?: string;
  }>;
  error?: {
    code: number;
    message: string;
    status: string;
  };
}

// ==================== クライアント ====================

/**
 * Gemini APIにプロンプトを送信してレスポンスを取得
 */
export async function callGemini(
  prompt: string,
  config: GeminiConfig
): Promise<string> {
  const { apiKey, maxRetries = 3, retryDelayMs = 1000 } = config;

  if (!apiKey) {
    throw new GeminiAPIError('GEMINI_API_KEY is not configured');
  }

  const systemPrompt = getSystemPrompt();

  const requestBody = {
    contents: [
      {
        parts: [
          {
            text: `${systemPrompt}\n\n${prompt}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 2048,
    },
  };

  let lastError: Error | undefined;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      const data: GeminiResponse = await response.json();

      if (!response.ok) {
        throw new GeminiAPIError(
          data.error?.message || 'Gemini API error',
          response.status,
          data.error
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        throw new GeminiAPIError('Empty response from Gemini API');
      }

      return text;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // リトライ可能なエラーかチェック
      if (error instanceof GeminiAPIError) {
        // 4xxエラーはリトライしない
        if (error.status && error.status >= 400 && error.status < 500) {
          throw error;
        }
      }

      // 最後の試行でなければ待機してリトライ
      if (attempt < maxRetries - 1) {
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  throw lastError || new GeminiAPIError('Unknown error after retries');
}

// ==================== ユーティリティ ====================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gemini APIを呼び出す
 * GEMINI_API_KEYが未設定の場合はエラーをスロー
 */
export async function callGeminiWithFallback(
  prompt: string,
  config?: Partial<GeminiConfig>
): Promise<string> {
  const apiKey = config?.apiKey || process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new GeminiAPIError('GEMINI_API_KEY is not configured. Please set it in .env.local');
  }

  return await callGemini(prompt, { ...config, apiKey });
}

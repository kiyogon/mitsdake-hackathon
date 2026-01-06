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

/**
 * モック実装（テスト・開発用）
 * 環境変数が未設定の場合やテスト時に使用
 */
export async function callGeminiMock(prompt: string): Promise<string> {
  // プロンプトの内容に基づいてモックレスポンスを生成
  if (prompt.includes('タスクを評価')) {
    return JSON.stringify({
      evaluations: [
        {
          task_id: 'mock-task-1',
          impact_score: 4,
          urgency_score: 3,
          reason: 'モックレスポンス',
        },
      ],
    });
  }

  if (prompt.includes('次の一手')) {
    return JSON.stringify({
      next_step: 'モック次の一手',
      done_definition: 'モック完了条件',
    });
  }

  if (prompt.includes('メモを分析') || prompt.includes('分類')) {
    return JSON.stringify({
      candidates: [
        {
          title: 'モックタスク',
          kind: 'task',
          due_type: 'someday',
          reason: 'モックレスポンス',
        },
      ],
    });
  }

  if (prompt.includes('プロファイル') || prompt.includes('要約')) {
    return JSON.stringify({
      summary: 'モックプロファイル要約',
      interests: ['興味1', '興味2'],
      work_style: 'モック作業スタイル',
    });
  }

  // デフォルトのモックレスポンス
  return JSON.stringify({ message: 'mock response' });
}

// ==================== ユーティリティ ====================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gemini APIを呼び出す（環境に応じてモックを使用）
 */
export async function callGeminiWithFallback(
  prompt: string,
  config?: Partial<GeminiConfig>
): Promise<string> {
  const apiKey = config?.apiKey || process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.warn('GEMINI_API_KEY not set, using mock response');
    return callGeminiMock(prompt);
  }

  try {
    return await callGemini(prompt, { ...config, apiKey });
  } catch (error) {
    console.error('Gemini API error, falling back to mock:', error);
    return callGeminiMock(prompt);
  }
}

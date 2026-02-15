/**
 * X-Operation-Id サーバー側冪等処理
 *
 * クライアント（syncedFetch/Pending Queue）が付与する X-Operation-Id ヘッダーを使い、
 * 同一操作の重複実行を防止する。
 *
 * フロー（TOCTOU防止のため「予約insert」方式）:
 * 1. リクエストの X-Operation-Id を確認
 * 2. operation_logs へ status_code=0 で予約 insert
 *    → UNIQUE制約違反なら既に処理中/済み → 409
 * 3. 本処理を実行
 * 4. 成功後に status_code と response_body を update
 * 5. 失敗時は releaseReservation で予約レコードを削除（再試行可能にする）
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Json } from '@/types/database';

/** Pending Queue が 409 レスポンスの成功/リトライを判別するためのコード */
export const IDEMPOTENCY_CODE = {
  /** 処理完了済み → dequeue して良い */
  ALREADY_PROCESSED: 'ALREADY_PROCESSED',
  /** 別リクエストが処理中 → リトライすべき */
  PROCESSING: 'PROCESSING',
} as const;

interface IdempotencyResult {
  /** 既に処理済みの場合のレスポンス */
  existingResponse: NextResponse | null;
  /** 操作ID（記録用） */
  operationId: string | null;
}

/**
 * X-Operation-Id の重複チェック（予約insert方式）
 *
 * UNIQUE(user_id, operation_id) 制約を利用してTOCTOUを防止:
 * - insert成功 → 新規操作。status_code=0 の予約レコードが作られる
 * - insert失敗（23505 unique_violation）→ 既存レコードを確認して409
 *
 * @returns existingResponse が non-null なら重複 → そのまま返す。null なら新規処理を続行。
 */
export async function checkIdempotency(
  request: NextRequest,
  userId: string,
  endpoint: string,
  method: string,
): Promise<IdempotencyResult> {
  const operationId = request.headers.get('X-Operation-Id');

  // ヘッダーがなければ冪等チェックをスキップ（通常のリクエスト）
  if (!operationId) {
    return { existingResponse: null, operationId: null };
  }

  try {
    // 予約 insert（status_code=0 = 処理中マーカー）
    const { error: insertError } = await supabaseAdmin
      .from('operation_logs')
      .insert({
        operation_id: operationId,
        user_id: userId,
        endpoint,
        method,
        status_code: 0, // 処理中
      });

    if (!insertError) {
      // insert成功 → 新規操作として続行
      return { existingResponse: null, operationId };
    }

    // UNIQUE制約違反 → 既に同一操作が存在
    if (insertError.code === '23505') {
      // 既存レコードを取得してレスポンスを返す
      const { data: existing } = await supabaseAdmin
        .from('operation_logs')
        .select('status_code, response_body')
        .eq('operation_id', operationId)
        .eq('user_id', userId)
        .single();

      if (existing && existing.status_code > 0) {
        // 処理完了済み → 409 ALREADY_PROCESSED（Pending Queue は dequeue して良い）
        return {
          existingResponse: NextResponse.json(
            {
              ...(existing.response_body as Record<string, unknown> || { success: true }),
              code: IDEMPOTENCY_CODE.ALREADY_PROCESSED,
              message: '既に処理済みです',
            },
            { status: 409 }
          ),
          operationId,
        };
      }

      // status_code=0（別リクエストが処理中） → 409 PROCESSING（Pending Queue はリトライすべき）
      return {
        existingResponse: NextResponse.json(
          { success: false, code: IDEMPOTENCY_CODE.PROCESSING, message: '同一操作が処理中です' },
          { status: 409 }
        ),
        operationId,
      };
    }

    // その他のDBエラー → ログ出力して処理続行（冪等チェックのみ失敗）
    console.warn('[Idempotency] 予約insert失敗:', insertError.message);
  } catch (err) {
    console.warn('[Idempotency] 冪等チェック例外:', err);
  }

  return { existingResponse: null, operationId };
}

/**
 * 操作完了をログに更新（予約レコードを完了マークに変更）
 */
export async function recordOperation(
  operationId: string,
  userId: string,
  statusCode: number,
  responseBody?: unknown,
): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('operation_logs')
      .update({
        status_code: statusCode,
        response_body: responseBody as Json,
      })
      .eq('operation_id', operationId)
      .eq('user_id', userId);

    if (error) {
      console.warn('[Idempotency] 操作ログ更新失敗:', error.message);
    }
  } catch (err) {
    console.warn('[Idempotency] 操作ログ更新例外:', err);
  }
}

/**
 * 予約レコードを削除（ハンドラの処理失敗時に呼ぶ）
 *
 * status_code=0 の予約レコードが残ると、同じ operationId での再試行が
 * 永久にブロックされる。失敗時はこの関数で予約を解放し、再試行可能にする。
 */
export async function releaseReservation(
  operationId: string,
  userId: string,
): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('operation_logs')
      .delete()
      .eq('operation_id', operationId)
      .eq('user_id', userId)
      .eq('status_code', 0); // 処理中のもののみ削除（完了済みは触らない）

    if (error) {
      console.warn('[Idempotency] 予約解放失敗:', error.message);
    }
  } catch (err) {
    console.warn('[Idempotency] 予約解放例外:', err);
  }
}

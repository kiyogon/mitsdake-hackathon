-- operation_logs: X-Operation-Id 冪等化用テーブル
-- 同一 operation_id + user_id の重複処理を防止する

CREATE TABLE IF NOT EXISTS public.operation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id TEXT NOT NULL,
  user_id UUID NOT NULL,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INT NOT NULL DEFAULT 0,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- TOCTOU防止: 予約insertで同時到達を排除
  CONSTRAINT uq_operation_logs_user_op UNIQUE (user_id, operation_id)
);

-- 検索用インデックス（operation_id 単体でも引けるように）
CREATE INDEX IF NOT EXISTS idx_operation_logs_operation_id
  ON public.operation_logs (operation_id);

-- 古いログの掃除用（cronで定期削除する場合向け）
CREATE INDEX IF NOT EXISTS idx_operation_logs_created_at
  ON public.operation_logs (created_at);

-- RLS有効化
ALTER TABLE public.operation_logs ENABLE ROW LEVEL SECURITY;

-- サーバー側（service_role）のみアクセスするためポリシーは不要
-- クライアント直接アクセスは禁止（RLS enabled + ポリシーなし = 全拒否）

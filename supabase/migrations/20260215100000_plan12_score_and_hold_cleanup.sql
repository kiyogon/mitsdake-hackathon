-- Plan12: hold ステータス廃止 + スコア必須化

-- 1. hold ステータスを active に正規化
UPDATE todos SET status = 'active' WHERE status = 'hold';

-- 2. CHECK制約を4値に更新（holdを除去）
ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_status_check;
ALTER TABLE todos ADD CONSTRAINT todos_status_check
CHECK (status IN ('active', 'waiting', 'completed', 'deleted'));

-- 3. priority_score 未設定の active/waiting Todo にデフォルト0を設定
UPDATE todos
SET priority_score = 0
WHERE status IN ('active', 'waiting')
  AND priority_score IS NULL;

-- 4. priority_score にデフォルト値を設定（新規作成時の安全装置）
ALTER TABLE todos ALTER COLUMN priority_score SET DEFAULT 0;

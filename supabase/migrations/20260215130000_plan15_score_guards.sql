-- Plan15: scoring guards (strict mode)
-- 目的:
-- 1) score_breakdown の必須キーを新規/更新時に保証
-- 2) 未採点検知クエリを高速化

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'todos_score_breakdown_required_axes_check'
  ) THEN
    ALTER TABLE todos
    ADD CONSTRAINT todos_score_breakdown_required_axes_check
    CHECK (
      score_breakdown ? 'due'
      AND score_breakdown ? 'impact'
      AND score_breakdown ? 'urgency'
      AND score_breakdown ? 'ease'
      AND score_breakdown ? 'project_priority'
      AND score_breakdown ? 'independence'
    ) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_todos_unscored_active_waiting
ON todos (user_id, status, updated_at)
WHERE status IN ('active', 'waiting')
  AND (
    priority_score IS NULL
    OR score_breakdown IS NULL
    OR score_breakdown = '{"due":0,"impact":0,"urgency":0,"ease":0,"project_priority":0,"independence":0}'::jsonb
  );

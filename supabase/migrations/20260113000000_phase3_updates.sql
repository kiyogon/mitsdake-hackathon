-- Phase 3: use_cases.md 刷新に伴う差分マイグレーション
-- Based on docs/04_impl/implementation_plan3.md

-- ============================================
-- 15.0 todos テーブルへの waiting ステータス追加
-- ============================================

-- status 制約を更新（waiting を追加）
ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_status_check;
ALTER TABLE todos ADD CONSTRAINT todos_status_check
  CHECK (status IN ('active', 'waiting', 'completed', 'deleted'));

COMMENT ON COLUMN todos.status IS 'やることのステータス。active: アクティブ、waiting: 待ち、completed: 完了、deleted: 削除済み';

-- ============================================
-- 15.1 todos テーブルへの elapsed_seconds カラム追加
-- ============================================

-- 経過時間保存用カラム追加（保留ボタン対応）
ALTER TABLE todos ADD COLUMN IF NOT EXISTS elapsed_seconds INTEGER DEFAULT 0;

COMMENT ON COLUMN todos.elapsed_seconds IS '集中モードでの累計経過時間（秒）。保留ボタンで保存される。';

-- ============================================
-- 15.2 sorting_candidates_v2 テーブルへの session_id カラム追加と status 制約更新
-- ============================================

-- AI整理セッションを識別するカラム追加
ALTER TABLE sorting_candidates_v2 ADD COLUMN IF NOT EXISTS session_id UUID;

CREATE INDEX IF NOT EXISTS idx_sorting_candidates_v2_session ON sorting_candidates_v2(session_id);

COMMENT ON COLUMN sorting_candidates_v2.session_id IS 'AI整理実行時に生成されるセッションID。同一整理セッション内の候補を識別する。';

-- status 制約を更新（discarded/restored → skipped に変更）
ALTER TABLE sorting_candidates_v2 DROP CONSTRAINT IF EXISTS sorting_candidates_v2_status_check;
ALTER TABLE sorting_candidates_v2 ADD CONSTRAINT sorting_candidates_v2_status_check
  CHECK (status IN ('pending', 'applied', 'skipped'));

-- 既存データのマイグレーション（discarded/restored → skipped）
UPDATE sorting_candidates_v2 SET status = 'skipped' WHERE status IN ('discarded', 'restored');

COMMENT ON COLUMN sorting_candidates_v2.status IS '候補のステータス。pending: 未処理、applied: 採用済み、skipped: スキップ（雑メモに戻す）';

-- ============================================
-- 15.3 user_profiles テーブルのカラム名変更
-- ============================================

-- 用語変更: profile_summary → ai_organized_profile
ALTER TABLE user_profiles RENAME COLUMN profile_summary TO ai_organized_profile;

COMMENT ON COLUMN user_profiles.ai_organized_profile IS '【AI】整理済みプロフィール。プロフィールメモをAIが整理した結果。';

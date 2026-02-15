-- =============================================
-- FB-009 Phase 1b: Drop Deprecated Columns
-- Applied via Supabase MCP on 2026-02-14
-- =============================================

-- 1. archives: Drop old columns (data already migrated to source_type/source_id)
ALTER TABLE archives DROP CONSTRAINT IF EXISTS archives_status_check;
ALTER TABLE archives DROP CONSTRAINT IF EXISTS archives_previous_status_check;
ALTER TABLE archives DROP COLUMN IF EXISTS status;
ALTER TABLE archives DROP COLUMN IF EXISTS previous_status;
ALTER TABLE archives DROP COLUMN IF EXISTS todo_id;

-- 2. notes: Drop single project_tag_id (now using note_project_tag_links)
ALTER TABLE notes DROP CONSTRAINT IF EXISTS notes_project_tag_id_fkey;
DROP INDEX IF EXISTS idx_notes_project_tag_id;
ALTER TABLE notes DROP COLUMN IF EXISTS project_tag_id;

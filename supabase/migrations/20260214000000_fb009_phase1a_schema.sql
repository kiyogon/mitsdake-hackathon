-- =============================================
-- FB-009 Phase 1a: Schema Additions (Non-breaking)
-- Applied via Supabase MCP on 2026-02-14
-- =============================================

-- 1. user_profiles: Add scoring_prompt column [FB-009-2]
ALTER TABLE user_profiles
ADD COLUMN IF NOT EXISTS scoring_prompt TEXT NOT NULL DEFAULT '';

COMMENT ON COLUMN user_profiles.scoring_prompt IS 'スコアリングプロンプト: やるかも登録時にAIが点数をつける基準。ユーザー編集可能。';

-- 2. todos: Add priority_score column [FB-009-2]
ALTER TABLE todos
ADD COLUMN IF NOT EXISTS priority_score INTEGER;

ALTER TABLE todos
ADD CONSTRAINT todos_priority_score_check
CHECK (priority_score >= 0 AND priority_score <= 100);

COMMENT ON COLUMN todos.priority_score IS '優先度スコア（0-100）。登録時にAIが算出し、以降は再計算しない。';

-- 3. todos: Update status CHECK to include focusing/hold [FB-009-4]
ALTER TABLE todos DROP CONSTRAINT todos_status_check;
ALTER TABLE todos ADD CONSTRAINT todos_status_check
CHECK (status IN ('active', 'focusing', 'waiting', 'hold', 'completed', 'deleted'));

-- 4. note_project_tag_links: Create multi-tag table [FB-009-9]
CREATE TABLE IF NOT EXISTS note_project_tag_links (
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  project_tag_id UUID NOT NULL REFERENCES project_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, project_tag_id)
);

-- Migrate existing data from notes.project_tag_id (if any)
INSERT INTO note_project_tag_links (note_id, project_tag_id)
SELECT id, project_tag_id FROM notes WHERE project_tag_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Enable RLS on note_project_tag_links
ALTER TABLE note_project_tag_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own note project tag links"
  ON note_project_tag_links FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM notes WHERE notes.id = note_project_tag_links.note_id AND notes.user_id = auth.uid()
  ));

CREATE POLICY "Users can insert own note project tag links"
  ON note_project_tag_links FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM notes WHERE notes.id = note_project_tag_links.note_id AND notes.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete own note project tag links"
  ON note_project_tag_links FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM notes WHERE notes.id = note_project_tag_links.note_id AND notes.user_id = auth.uid()
  ));

-- Indexes
CREATE INDEX IF NOT EXISTS idx_note_project_tag_links_note_id
  ON note_project_tag_links(note_id);
CREATE INDEX IF NOT EXISTS idx_note_project_tag_links_project_tag_id
  ON note_project_tag_links(project_tag_id);

-- 5. daily_focus_v2: Add completed_count [FB-1805]
ALTER TABLE daily_focus_v2
ADD COLUMN IF NOT EXISTS completed_count INTEGER NOT NULL DEFAULT 0;

-- 6. daily_focus_v2: Update CHECK to exactly 3 items [FB-1805]
ALTER TABLE daily_focus_v2 DROP CONSTRAINT daily_focus_v2_todo_ids_check;
ALTER TABLE daily_focus_v2 ADD CONSTRAINT daily_focus_v2_todo_ids_check
CHECK (array_length(todo_ids, 1) = 3);

-- 7. archives: Add source_type/source_id [FB-2010]
ALTER TABLE archives ADD COLUMN IF NOT EXISTS source_type TEXT;
ALTER TABLE archives ADD COLUMN IF NOT EXISTS source_id UUID;

-- Migrate existing data: todo_id → source_id, source_type = 'todo'
UPDATE archives SET source_type = 'todo', source_id = todo_id
WHERE source_type IS NULL AND todo_id IS NOT NULL;

-- Make columns NOT NULL
ALTER TABLE archives ALTER COLUMN source_type SET NOT NULL;
ALTER TABLE archives ALTER COLUMN source_id SET NOT NULL;

-- Add source_type CHECK constraint
ALTER TABLE archives ADD CONSTRAINT archives_source_type_check
CHECK (source_type IN ('todo', 'note', 'candidate'));

-- Make archive_reason NOT NULL
ALTER TABLE archives ALTER COLUMN archive_reason SET NOT NULL;

-- Add index for source lookups
CREATE INDEX IF NOT EXISTS idx_archives_source
  ON archives(source_type, source_id);

-- Add index for todos.priority_score (for 3つだけ selection)
CREATE INDEX IF NOT EXISTS idx_todos_priority_score
  ON todos(user_id, priority_score DESC NULLS LAST)
  WHERE status = 'active';

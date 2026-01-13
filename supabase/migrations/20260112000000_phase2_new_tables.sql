-- Phase 2: New Concept Refactoring - New Tables
-- Based on docs/04_impl/implementation_plan2.md

-- ============================================
-- 10.1 New Tables
-- ============================================

-- 10.1.1 todos table (replaces tasks with simpler structure)
CREATE TABLE IF NOT EXISTS todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'deleted')),
  due_date DATE,
  estimate_min INTEGER,
  next_step TEXT,  -- AI generated only
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_action_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_todos_user_status ON todos(user_id, status);
CREATE INDEX IF NOT EXISTS idx_todos_last_action ON todos(user_id, last_action_at);

-- 10.1.2 daily_focus_v2 table (with todo_ids array)
CREATE TABLE IF NOT EXISTS daily_focus_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  todo_ids UUID[] NOT NULL CHECK (
    COALESCE(array_length(todo_ids, 1), 0) BETWEEN 1 AND 3
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

-- 10.1.3 raw_memos table (replaces memos.unsorted)
CREATE TABLE IF NOT EXISTS raw_memos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10.1.4 sorting_candidates_v2 table (simplified)
CREATE TABLE IF NOT EXISTS sorting_candidates_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_text TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('todo', 'note')),
  title TEXT NOT NULL,
  suggested_due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'discarded', 'restored')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  applied_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sorting_candidates_v2_user ON sorting_candidates_v2(user_id, status);

-- 10.1.5 notes table (replaces knowledge_items with simpler structure)
CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_id);
CREATE INDEX IF NOT EXISTS idx_notes_pinned ON notes(user_id, pinned DESC, updated_at DESC);

-- 10.1.6 note_tags junction table
CREATE TABLE IF NOT EXISTS note_tags (
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);

-- 10.1.7 archives table
CREATE TABLE IF NOT EXISTS archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  todo_id UUID NOT NULL,  -- No FK: keep archive even if todo deleted
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'deleted', 'auto_archived')),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_archives_user ON archives(user_id, archived_at DESC);

-- ============================================
-- Triggers for updated_at
-- ============================================

CREATE TRIGGER update_todos_updated_at
    BEFORE UPDATE ON todos
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_daily_focus_v2_updated_at
    BEFORE UPDATE ON daily_focus_v2
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_raw_memos_updated_at
    BEFORE UPDATE ON raw_memos
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notes_updated_at
    BEFORE UPDATE ON notes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- RLS Policies
-- ============================================

ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_focus_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_memos ENABLE ROW LEVEL SECURITY;
ALTER TABLE sorting_candidates_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE note_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE archives ENABLE ROW LEVEL SECURITY;

-- Simple policies (authenticated users can access all for now)
CREATE POLICY "Allow all for authenticated users" ON todos FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON daily_focus_v2 FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON raw_memos FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON sorting_candidates_v2 FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON notes FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON note_tags FOR ALL USING (true);
CREATE POLICY "Allow all for authenticated users" ON archives FOR ALL USING (true);

-- ============================================
-- Transaction Functions
-- ============================================

-- Complete todo transaction
CREATE OR REPLACE FUNCTION complete_todo(p_todo_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- 1. Update todo status
  UPDATE todos
  SET status = 'completed',
      completed_at = NOW(),
      last_action_at = NOW(),
      updated_at = NOW()
  WHERE id = p_todo_id AND user_id = p_user_id;

  -- 2. Insert into archives
  INSERT INTO archives (user_id, todo_id, title, status, archived_at)
  SELECT user_id, id, title, 'completed', NOW()
  FROM todos
  WHERE id = p_todo_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Delete todo transaction
CREATE OR REPLACE FUNCTION delete_todo(p_todo_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- 1. Update todo status
  UPDATE todos
  SET status = 'deleted',
      deleted_at = NOW(),
      last_action_at = NOW(),
      updated_at = NOW()
  WHERE id = p_todo_id AND user_id = p_user_id;

  -- 2. Insert into archives
  INSERT INTO archives (user_id, todo_id, title, status, archived_at)
  SELECT user_id, id, title, 'deleted', NOW()
  FROM todos
  WHERE id = p_todo_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION complete_todo(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_todo(UUID, UUID) TO authenticated;

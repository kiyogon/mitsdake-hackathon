-- Phase 2: Data Migration from old tables to new tables
-- Run AFTER 20260112_phase2_new_tables.sql

-- ============================================
-- 10.2 Existing Data Migration
-- ============================================

-- 1. Migrate active tasks -> todos
INSERT INTO todos (id, user_id, title, status, due_date, estimate_min, next_step, created_at, updated_at, last_action_at)
SELECT
  id,
  user_id,
  title,
  'active',
  COALESCE(
    due_at::DATE,
    CASE due_type
      WHEN 'today' THEN CURRENT_DATE
      WHEN 'tomorrow' THEN CURRENT_DATE + 1
      WHEN 'week' THEN CURRENT_DATE + 7
      ELSE NULL
    END
  ),
  estimate_min,
  next_step,
  created_at,
  updated_at,
  COALESCE(last_touched_at, updated_at, created_at)
FROM tasks
WHERE status IN ('active', 'waiting', 'someday')
ON CONFLICT (id) DO NOTHING;

-- 2. Migrate completed tasks -> todos + archives
INSERT INTO todos (id, user_id, title, status, due_date, estimate_min, next_step, created_at, updated_at, last_action_at, completed_at)
SELECT
  id,
  user_id,
  title,
  'completed',
  COALESCE(
    due_at::DATE,
    CASE due_type
      WHEN 'today' THEN CURRENT_DATE
      WHEN 'tomorrow' THEN CURRENT_DATE + 1
      WHEN 'week' THEN CURRENT_DATE + 7
      ELSE NULL
    END
  ),
  estimate_min,
  next_step,
  created_at,
  updated_at,
  COALESCE(completed_at, updated_at),
  COALESCE(completed_at, updated_at)
FROM tasks
WHERE status = 'done'
ON CONFLICT (id) DO NOTHING;

-- 3. Create archives for completed tasks
INSERT INTO archives (user_id, todo_id, title, status, archived_at)
SELECT
  user_id,
  id,
  title,
  'completed',
  COALESCE(completed_at, updated_at)
FROM tasks
WHERE status = 'done'
ON CONFLICT DO NOTHING;

-- 4. Migrate knowledge_items -> notes
INSERT INTO notes (id, user_id, content, pinned, created_at, updated_at)
SELECT
  id,
  user_id,
  COALESCE(title, '') || CASE WHEN url IS NOT NULL AND url != '' THEN E'\n' || url ELSE '' END,
  FALSE,
  created_at,
  updated_at
FROM knowledge_items
ON CONFLICT (id) DO NOTHING;

-- 5. Migrate memos -> raw_memos
INSERT INTO raw_memos (user_id, content, updated_at)
SELECT
  user_id,
  COALESCE(unsorted, ''),
  updated_at
FROM memos
ON CONFLICT (user_id) DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = EXCLUDED.updated_at;

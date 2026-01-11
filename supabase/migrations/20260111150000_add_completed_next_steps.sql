-- Add completed_next_steps column to tasks table
-- Stores history of completed next steps as JSON array
-- Format: [{"step": "...", "completed_at": "2026-01-11T12:00:00Z"}, ...]

ALTER TABLE tasks
ADD COLUMN completed_next_steps JSONB DEFAULT '[]'::jsonb;

-- Add comment for documentation
COMMENT ON COLUMN tasks.completed_next_steps IS 'History of completed next steps with timestamps';

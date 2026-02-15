-- T11-05: Add score_breakdown JSONB column to todos table
-- 6-axis scoring: due, impact, urgency, ease, project_priority, independence (0-100 each)
-- priority_score = round(avg of 6 axes)

ALTER TABLE todos
ADD COLUMN IF NOT EXISTS score_breakdown JSONB NOT NULL DEFAULT '{"due":0,"impact":0,"urgency":0,"ease":0,"project_priority":0,"independence":0}';

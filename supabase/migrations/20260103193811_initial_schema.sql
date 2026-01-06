-- MITSUDAKE Initial Schema
-- Based on docs/02_design/domain_model.md

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- Phase 1: Core Tables
-- ============================================

-- Users table (single user, but future-proof)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    google_account_id TEXT UNIQUE,
    name TEXT NOT NULL DEFAULT 'User',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tasks table (flat structure, no parent concept)
CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'その他' CHECK (category IN ('仕事', 'プライベート', 'その他')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'waiting', 'someday', 'done')),
    due_type TEXT NOT NULL DEFAULT 'someday' CHECK (due_type IN ('overdue', 'today', 'tomorrow', 'week', 'someday')),
    due_at TIMESTAMPTZ,
    estimate_min INTEGER DEFAULT 30,
    priority_score INTEGER DEFAULT 0,
    completion_criteria TEXT,  -- AI generated
    next_step TEXT,            -- AI generated
    last_touched_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Task scores (for priority calculation)
CREATE TABLE task_scores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    impact_score INTEGER NOT NULL DEFAULT 3 CHECK (impact_score BETWEEN 1 AND 5),
    urgency_score INTEGER NOT NULL DEFAULT 3 CHECK (urgency_score BETWEEN 1 AND 5),
    dislike_score INTEGER DEFAULT 1 CHECK (dislike_score BETWEEN 1 AND 5),
    focus_needed TEXT DEFAULT 'medium' CHECK (focus_needed IN ('low', 'medium', 'high')),
    priority_score INTEGER NOT NULL DEFAULT 50,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(task_id)
);

-- Daily focus (today's 3 tasks)
CREATE TABLE daily_focus (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    focus_date DATE NOT NULL DEFAULT CURRENT_DATE,
    task_id_1 UUID REFERENCES tasks(id) ON DELETE SET NULL,
    task_id_2 UUID REFERENCES tasks(id) ON DELETE SET NULL,
    task_id_3 UUID REFERENCES tasks(id) ON DELETE SET NULL,
    completed_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_count BETWEEN 0 AND 3),
    needs_update BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, focus_date)
);

-- ============================================
-- Phase 2: Memo & Knowledge Tables
-- ============================================

-- Memo document (sorted/unsorted)
CREATE TABLE memos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sorted TEXT NOT NULL DEFAULT '',
    unsorted TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Tags for knowledge items
CREATE TABLE tags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, name)
);

-- Knowledge items
CREATE TABLE knowledge_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT,
    stage TEXT NOT NULL DEFAULT 'trial' CHECK (stage IN ('trial', 'proved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Knowledge-Tag junction table
CREATE TABLE knowledge_tags (
    knowledge_id UUID NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
    tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (knowledge_id, tag_id)
);

-- Sorting candidates (from memo AI analysis)
CREATE TABLE sorting_candidates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('task', 'knowledge', 'task_update')),
    title TEXT NOT NULL,
    suggested_type TEXT NOT NULL CHECK (suggested_type IN ('task', 'knowledge')),
    due_type TEXT DEFAULT 'someday' CHECK (due_type IN ('today', 'tomorrow', 'week', 'someday')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'deleted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    applied_at TIMESTAMPTZ
);

-- ============================================
-- Phase 3: User Profile
-- ============================================

-- User profile for AI context
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_memo TEXT NOT NULL DEFAULT '',
    profile_summary TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Today's schedule (mock for Google Calendar)
CREATE TABLE today_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    schedule_date DATE NOT NULL DEFAULT CURRENT_DATE,
    time_slot TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Indexes
-- ============================================

-- Tasks
CREATE INDEX idx_tasks_user_id ON tasks(user_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_user_status ON tasks(user_id, status);
CREATE INDEX idx_tasks_due_at ON tasks(due_at);

-- Task scores
CREATE INDEX idx_task_scores_task_id ON task_scores(task_id);

-- Daily focus
CREATE INDEX idx_daily_focus_user_date ON daily_focus(user_id, focus_date);

-- Knowledge items
CREATE INDEX idx_knowledge_items_user_id ON knowledge_items(user_id);
CREATE INDEX idx_knowledge_items_stage ON knowledge_items(stage);

-- Sorting candidates
CREATE INDEX idx_sorting_candidates_user_status ON sorting_candidates(user_id, status);

-- ============================================
-- Triggers for updated_at
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_daily_focus_updated_at
    BEFORE UPDATE ON daily_focus
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_memos_updated_at
    BEFORE UPDATE ON memos
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_items_updated_at
    BEFORE UPDATE ON knowledge_items
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- Seed Data: Default Tags
-- ============================================

-- Note: Run this after creating a user
-- INSERT INTO tags (user_id, name) VALUES
--   (user_id, 'コーディング'),
--   (user_id, '画像'),
--   (user_id, '動画'),
--   (user_id, 'プロンプト'),
--   (user_id, 'その他AI'),
--   (user_id, '料理'),
--   (user_id, 'その他');

-- ============================================
-- RLS Policies (minimal for single user)
-- ============================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_focus ENABLE ROW LEVEL SECURITY;
ALTER TABLE memos ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE sorting_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE today_schedules ENABLE ROW LEVEL SECURITY;

-- For now, allow all operations (single user, authenticated)
-- More restrictive policies can be added when multi-user support is needed

CREATE POLICY "Allow all for authenticated users" ON users
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON tasks
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON task_scores
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON daily_focus
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON memos
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON tags
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON knowledge_items
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON knowledge_tags
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON sorting_candidates
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON user_profiles
    FOR ALL USING (true);

CREATE POLICY "Allow all for authenticated users" ON today_schedules
    FOR ALL USING (true);

-- ============================================
-- Enable Realtime (Phase 3)
-- ============================================

-- Uncomment when ready for Realtime
-- ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
-- ALTER PUBLICATION supabase_realtime ADD TABLE daily_focus;
-- ALTER PUBLICATION supabase_realtime ADD TABLE memos;
-- ALTER PUBLICATION supabase_realtime ADD TABLE knowledge_items;

-- MITSUDAKE: Strict RLS Policies for Multi-User Support
-- Replace "Allow all for authenticated users" with user-specific policies

-- ============================================
-- Drop existing permissive policies
-- ============================================

DROP POLICY IF EXISTS "Allow all for authenticated users" ON users;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON tasks;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON task_scores;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON daily_focus;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON memos;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON tags;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON knowledge_items;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON knowledge_tags;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON sorting_candidates;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON user_profiles;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON today_schedules;

-- ============================================
-- Create strict user-scoped policies
-- ============================================

-- Users: Only access own record
CREATE POLICY "Users can read own record" ON users
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own record" ON users
    FOR UPDATE USING (auth.uid() = id);

-- Tasks: Full CRUD on own tasks
CREATE POLICY "Users can CRUD own tasks" ON tasks
    FOR ALL USING (auth.uid() = user_id);

-- Task scores: Full CRUD on own task scores
CREATE POLICY "Users can CRUD own task_scores" ON task_scores
    FOR ALL USING (auth.uid() = user_id);

-- Daily focus: Full CRUD on own daily focus
CREATE POLICY "Users can CRUD own daily_focus" ON daily_focus
    FOR ALL USING (auth.uid() = user_id);

-- Memos: Full CRUD on own memos
CREATE POLICY "Users can CRUD own memos" ON memos
    FOR ALL USING (auth.uid() = user_id);

-- Tags: Full CRUD on own tags
CREATE POLICY "Users can CRUD own tags" ON tags
    FOR ALL USING (auth.uid() = user_id);

-- Knowledge items: Full CRUD on own knowledge items
CREATE POLICY "Users can CRUD own knowledge_items" ON knowledge_items
    FOR ALL USING (auth.uid() = user_id);

-- Knowledge tags: Access via knowledge_item ownership
-- Need to join to knowledge_items to check user_id
CREATE POLICY "Users can CRUD own knowledge_tags" ON knowledge_tags
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM knowledge_items
            WHERE knowledge_items.id = knowledge_tags.knowledge_id
            AND knowledge_items.user_id = auth.uid()
        )
    );

-- Sorting candidates: Full CRUD on own candidates
CREATE POLICY "Users can CRUD own sorting_candidates" ON sorting_candidates
    FOR ALL USING (auth.uid() = user_id);

-- User profiles: Full CRUD on own profile
CREATE POLICY "Users can CRUD own user_profiles" ON user_profiles
    FOR ALL USING (auth.uid() = user_id);

-- Today schedules: Full CRUD on own schedules
CREATE POLICY "Users can CRUD own today_schedules" ON today_schedules
    FOR ALL USING (auth.uid() = user_id);

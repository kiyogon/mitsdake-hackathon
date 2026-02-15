-- Performance optimization indexes
-- Phase 40+: パフォーマンス改善のためのインデックス追加

-- tasksテーブル: ORDER BY created_at DESC用のインデックス
-- 既存の(user_id, status)に加えて、created_atを含む複合インデックスを追加
CREATE INDEX IF NOT EXISTS idx_tasks_user_status_created
ON tasks(user_id, status, created_at DESC);

-- todosテーブル: 同様のインデックス追加（v2 API用）
CREATE INDEX IF NOT EXISTS idx_todos_user_status_created
ON todos(user_id, status, created_at DESC);

-- knowledge_itemsテーブル: user_id + created_at用のインデックス
CREATE INDEX IF NOT EXISTS idx_knowledge_items_user_created
ON knowledge_items(user_id, created_at DESC);

-- memosテーブル: user_id用のインデックス（シングルユーザーだが将来対応）
CREATE INDEX IF NOT EXISTS idx_memos_user
ON memos(user_id);

COMMENT ON INDEX idx_tasks_user_status_created IS 'Performance: ORDER BY created_at DESC最適化';
COMMENT ON INDEX idx_todos_user_status_created IS 'Performance: ORDER BY created_at DESC最適化';
COMMENT ON INDEX idx_knowledge_items_user_created IS 'Performance: ORDER BY created_at DESC最適化';

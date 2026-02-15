-- Note Tags Migration
-- ノートに2種類のタグを紐付ける機能

-- 1. notesテーブルに案件タグ（project_tag_id）を追加
ALTER TABLE notes ADD COLUMN IF NOT EXISTS project_tag_id UUID REFERENCES project_tags(id) ON DELETE SET NULL;

-- 2. 既存のテーブルを削除（再作成のため）
DROP TABLE IF EXISTS note_tag_links CASCADE;
DROP TABLE IF EXISTS note_tags CASCADE;

-- 3. ノート専用タグテーブル（note_tags）を新規作成
CREATE TABLE note_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  color VARCHAR(7) DEFAULT '#6B7280',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, name)
);

-- 4. ノートとノートタグの多対多リレーションテーブル
CREATE TABLE note_tag_links (
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES note_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);

-- インデックス作成
CREATE INDEX IF NOT EXISTS idx_notes_project_tag_id ON notes(project_tag_id);
CREATE INDEX IF NOT EXISTS idx_note_tags_user_id ON note_tags(user_id);
CREATE INDEX IF NOT EXISTS idx_note_tag_links_note_id ON note_tag_links(note_id);
CREATE INDEX IF NOT EXISTS idx_note_tag_links_tag_id ON note_tag_links(tag_id);

-- RLSポリシー（note_tags）
ALTER TABLE note_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own note tags" ON note_tags
  FOR SELECT USING (auth.uid()::text = user_id::text);

CREATE POLICY "Users can insert their own note tags" ON note_tags
  FOR INSERT WITH CHECK (auth.uid()::text = user_id::text);

CREATE POLICY "Users can update their own note tags" ON note_tags
  FOR UPDATE USING (auth.uid()::text = user_id::text);

CREATE POLICY "Users can delete their own note tags" ON note_tags
  FOR DELETE USING (auth.uid()::text = user_id::text);

-- RLSポリシー（note_tag_links）
ALTER TABLE note_tag_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage note tag links for their notes" ON note_tag_links
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM notes n WHERE n.id = note_tag_links.note_id AND n.user_id::text = auth.uid()::text
    )
  );

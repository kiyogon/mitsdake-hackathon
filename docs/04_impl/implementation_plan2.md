# 実装計画 Phase 2: 新コンセプトリファクタリング

> **作成日**: 2026-01-12
> **最終更新**: 2026-01-12（Codexレビュー指摘反映）
> **前提**: [implementation_plan.md](./implementation_plan.md) の Phase 1-9 が完了済み

## 概要

### コンセプト変更点

| 項目 | 旧コンセプト | 新コンセプト |
|------|-------------|-------------|
| 位置づけ | タスク管理ツール | **やること推進ツール**（管理しない） |
| 主画面 | 5タブ（メイン/メモ/タスク/ナレッジ/設定） | **3タブ + ロゴ**（雑メモ/ノート/設定、ロゴで3つだけ） |
| PC表示 | 単一カラム | **2カラム**（雑メモ & 3つだけ同時表示） |
| タスク構造 | 親子タスク、カテゴリ、詳細スコア | **フラット構造、シンプル** |
| ナレッジ | お試し/実証済みステージ | **Simplenoteライク**なノート |
| アーカイブ | なし | **自動アーカイブ**（7日間無操作） |
| 集中モード | 完了/待ちボタン | **できた/あとで + スワイプ操作** |

### 技術的な変更点

- DBスキーマの大幅変更（Task→Todo、Knowledge→Note等）
- AI連携ロジックの刷新（スコア計算→GTD概念による選定）
- UI/UXの全面刷新（2カラム対応、スワイプ操作）
- React Query / Zustand による状態管理導入

### 既存実装の確認結果

| 項目 | 状況 |
|------|------|
| React Query / Zustand | ❌ **未実装** → Phase 11 で新規実装 |
| Googleカレンダー連携 | ✅ **実装済み**（`lib/google/calendar.ts`） |
| DB参照 | **`users` テーブル** を使用（`auth.users` ではない） |

---

## Phase 10: DBマイグレーション

### 10.1 新テーブル作成

#### 10.1.1 todos テーブル

```sql
-- supabase/migrations/20260112_create_todos.sql
-- 注: 既存の users テーブルを参照（auth.users ではない）

CREATE TABLE todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'deleted')),
  due_date DATE,
  estimate_min INTEGER,
  next_step TEXT,  -- AI生成専用（手動入力不可）
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_action_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_todos_user_status ON todos(user_id, status);
CREATE INDEX idx_todos_last_action ON todos(user_id, last_action_at);

-- RLS（auth.uid() は Supabase Auth の user.id に対応）
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own todos" ON todos
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = todos.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.2 daily_focus テーブル

```sql
CREATE TABLE daily_focus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  -- 注: array_length は空配列に NULL を返すため、COALESCE で対応
  -- やることが3件未満の場合を考慮して1-3件を許容
  todo_ids UUID[] NOT NULL CHECK (
    COALESCE(array_length(todo_ids, 1), 0) BETWEEN 1 AND 3
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

ALTER TABLE daily_focus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own daily_focus" ON daily_focus
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = daily_focus.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.3 raw_memos テーブル

```sql
CREATE TABLE raw_memos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE raw_memos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own raw_memos" ON raw_memos
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = raw_memos.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.4 sorting_candidates テーブル

```sql
CREATE TABLE sorting_candidates (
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

CREATE INDEX idx_sorting_candidates_user ON sorting_candidates(user_id, status);

ALTER TABLE sorting_candidates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own sorting_candidates" ON sorting_candidates
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = sorting_candidates.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.5 notes テーブル

```sql
CREATE TABLE notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notes_user ON notes(user_id);
CREATE INDEX idx_notes_pinned ON notes(user_id, pinned DESC, updated_at DESC);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own notes" ON notes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = notes.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.6 tags / note_tags テーブル

```sql
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX idx_tags_user ON tags(user_id);

CREATE TABLE note_tags (
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);

ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tags" ON tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = tags.user_id AND users.google_account_id = auth.uid()::text)
  );

ALTER TABLE note_tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own note_tags" ON note_tags
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM notes 
      JOIN users ON notes.user_id = users.id 
      WHERE notes.id = note_tags.note_id AND users.google_account_id = auth.uid()::text
    )
  );
```

#### 10.1.7 archives テーブル

```sql
CREATE TABLE archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- todo_id に外部キー制約を付けない理由:
  -- 1. todos テーブルのレコードは将来的に物理削除される可能性がある
  -- 2. アーカイブは履歴として独立して保持したい
  -- 3. 元の todo が削除されてもアーカイブ履歴は残す設計
  todo_id UUID NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'deleted', 'auto_archived')),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_archives_user ON archives(user_id, archived_at DESC);

ALTER TABLE archives ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own archives" ON archives
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = archives.user_id AND users.google_account_id = auth.uid()::text)
  );
```

#### 10.1.8 user_profiles テーブル

```sql
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  profile_memo TEXT NOT NULL DEFAULT '',
  profile_summary TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own user_profiles" ON user_profiles
  FOR ALL USING (
    EXISTS (SELECT 1 FROM users WHERE users.id = user_profiles.user_id AND users.google_account_id = auth.uid()::text)
  );
```

### 10.2 既存データのマイグレーション

```sql
-- 1. 既存の tasks（active/waiting/someday）→ todos へのマイグレーション
-- 注: due_at カラムがある場合は優先的に使用、なければ due_type から変換
INSERT INTO todos (id, user_id, title, status, due_date, estimate_min, next_step, created_at, updated_at, last_action_at)
SELECT 
  id,
  user_id,
  title,
  'active',  -- active/waiting/someday は全て active に
  -- due_at があればそれを使用、なければ due_type から変換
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
  -- 注: last_touched_at は既存 tasks テーブルに存在（確認済み）
  COALESCE(last_touched_at, updated_at, created_at)
FROM tasks
WHERE status IN ('active', 'waiting', 'someday');

-- 2. 既存の tasks（done）→ todos + archives へのマイグレーション（履歴保持）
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
WHERE status = 'done';

-- 3. 完了タスクを archives にも保存（完了履歴保持）
INSERT INTO archives (user_id, todo_id, title, status, archived_at)
SELECT 
  user_id,
  id,
  title,
  'completed',
  COALESCE(completed_at, updated_at)
FROM tasks
WHERE status = 'done';

-- 4. 既存の knowledge_items → notes へのマイグレーション
INSERT INTO notes (id, user_id, content, pinned, created_at, updated_at)
SELECT 
  id,
  user_id,
  COALESCE(title, '') || E'\n' || COALESCE(url, ''),
  FALSE,
  created_at,
  updated_at
FROM knowledge_items;

-- 5. 既存の users → user_profiles へのマイグレーション
-- 注: user_settings テーブルは存在しない。users.settings (JSONB) から取得
INSERT INTO user_profiles (user_id, profile_memo, profile_summary)
SELECT 
  id,
  COALESCE(settings->>'profile_memo', ''),
  COALESCE(settings->>'profile_summary', '')
FROM users;

-- 6. 既存の memos → raw_memos へのマイグレーション
INSERT INTO raw_memos (user_id, content, updated_at)
SELECT 
  user_id,
  COALESCE(unsorted, ''),
  updated_at
FROM memos;
```

> **重要**: マイグレーション前に必ずバックアップを取得すること
> **確認事項**: マイグレーション実行前に既存テーブルのカラム存在を確認すること

### 10.3 トランザクション関数

```sql
-- supabase/migrations/20260112_create_functions.sql

-- やること完了トランザクション（todos + archives を同時更新）
CREATE OR REPLACE FUNCTION complete_todo(p_todo_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- 1. todo のステータスを更新
  UPDATE todos
  SET status = 'completed',
      completed_at = NOW(),
      last_action_at = NOW(),
      updated_at = NOW()
  WHERE id = p_todo_id AND user_id = p_user_id;
  
  -- 2. archive に挿入
  INSERT INTO archives (user_id, todo_id, title, status, archived_at)
  SELECT user_id, id, title, 'completed', NOW()
  FROM todos
  WHERE id = p_todo_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- やること削除トランザクション（todos + archives を同時更新）
CREATE OR REPLACE FUNCTION delete_todo(p_todo_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- 1. todo のステータスを更新
  UPDATE todos
  SET status = 'deleted',
      deleted_at = NOW(),
      last_action_at = NOW(),
      updated_at = NOW()
  WHERE id = p_todo_id AND user_id = p_user_id;
  
  -- 2. archive に挿入
  INSERT INTO archives (user_id, todo_id, title, status, archived_at)
  SELECT user_id, id, title, 'deleted', NOW()
  FROM todos
  WHERE id = p_todo_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC 関数の実行権限
GRANT EXECUTE ON FUNCTION complete_todo(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_todo(UUID, UUID) TO authenticated;
```

### 10.4 旧テーブルの削除（後日）

```sql
-- 新システム安定後に実行
-- DROP TABLE tasks CASCADE;
-- DROP TABLE task_scores CASCADE;
-- DROP TABLE knowledge_items CASCADE;
-- DROP TABLE daily_focus_old CASCADE;
```

---

## Phase 11: API実装

### 11.0 共通パターン（認証・エラーハンドリング）

#### `lib/api/auth.ts` - 認証ヘルパー

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

// Supabase サーバークライアント取得
export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    }
  );
}

// 認証ユーザーID取得（users テーブルの id を返す）
export async function getAuthUserId(supabase: ReturnType<typeof getSupabaseServer> extends Promise<infer T> ? T : never) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  
  // auth.users.id → users.google_account_id で紐付け
  const { data: userRecord } = await supabase
    .from('users')
    .select('id')
    .eq('google_account_id', user.id)
    .single();
    
  return userRecord?.id || null;
}

// API 認証ラッパー
export async function withAuth<T>(
  handler: (supabase: Awaited<ReturnType<typeof getSupabaseServer>>, userId: string) => Promise<T>
): Promise<NextResponse> {
  try {
    const supabase = await getSupabaseServer();
    const userId = await getAuthUserId(supabase);
    
    if (!userId) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: '認証が必要です' } },
        { status: 401 }
      );
    }
    
    const result = await handler(supabase, userId);
    return NextResponse.json(result);
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
```

### 11.1 やること API

#### `app/api/todos/route.ts`

```typescript
import { withAuth } from '@/lib/api/auth';

// GET: やること一覧取得
export async function GET(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'active';
    
    const { data, error } = await supabase
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', status)
      .order('created_at', { ascending: false });
      
    if (error) throw error;
    
    return { 
      success: true, 
      data: { todos: data },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}

// POST: やること作成
export async function POST(request: Request) {
  return withAuth(async (supabase, userId) => {
    const body = await request.json();
    // 注: next_step は AI 生成専用のため、リクエストから受け取らない
    const { title, due_date, estimate_min } = body;
    
    const { data, error } = await supabase
      .from('todos')
      .insert({
        user_id: userId,
        title,
        due_date,
        estimate_min,
        // next_step は apply-candidate または generate-next-step で AI が生成
      })
      .select()
      .single();
      
    if (error) throw error;
      
    return { 
      success: true, 
      data: { todo: data },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

#### `app/api/todos/[id]/route.ts`

```typescript
// GET: やること詳細取得
// PUT: やること更新
// DELETE: やること削除
```

#### `app/api/todos/[id]/complete/route.ts`

```typescript
// POST: やること完了（おしまい）
export async function POST(request: Request) {
  const now = new Date().toISOString();
  
  // ステータス更新
  const { data: todo } = await supabase
    .from('todos')
    .update({
      status: 'completed',
      completed_at: now,
      last_action_at: now,
      updated_at: now,
    })
    .eq('id', todoId)
    .select()
    .single();
  
  // アーカイブ作成
  await supabase.from('archives').insert({
    user_id: todo.user_id,
    todo_id: todoId,
    title: todo.title,
    status: 'completed',
    archived_at: now,
  });
  
  return NextResponse.json({ success: true });
}
```

### 11.2 3つだけ API

#### `app/api/daily-focus/route.ts`

```typescript
// GET: 今日の3つだけ取得
export async function GET(request: Request) {
  const today = new Date().toISOString().split('T')[0];
  
  const { data: focus } = await supabase
    .from('daily_focus')
    .select('*')
    .eq('user_id', userId)
    .eq('date', today)
    .single();
    
  if (!focus) {
    return NextResponse.json({ 
      success: true, 
      data: { daily_focus: null, todos: [] },
      meta: { timestamp: new Date().toISOString() }
    });
  }
  
  // todo_ids に対応する Todo 詳細を取得（user_id フィルタ追加でセキュリティ強化）
  const { data: todos } = await supabase
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .in('id', focus.todo_ids);
    
  return NextResponse.json({ 
    success: true, 
    data: { daily_focus: focus, todos },
    meta: { timestamp: new Date().toISOString() }
  });
}
```

#### `app/api/daily-focus/regenerate/route.ts`

```typescript
// POST: AIで3つを再提案
export async function POST(request: Request) {
  // 1. active な todos を取得
  const { data: todos } = await supabase
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active');
  
  // やることが0件の場合はエラー
  if (!todos || todos.length === 0) {
    return NextResponse.json({
      success: false,
      error: { code: 'NO_TODOS', message: 'やることがありません' },
    }, { status: 400 });
  }
    
  // 2. ユーザープロファイルを取得
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId)
    .single();
    
  // 3. Gemini API で 3つを選定
  let selectedIds = await selectDailyFocusWithAI(todos, profile);
  
  // 4. 選定結果の検証と補完
  // - user_id が一致しない todo は除外
  // - 重複を除去
  // - 存在しない todo は除外
  const validTodoIds = new Set(todos.map(t => t.id));
  selectedIds = [...new Set(selectedIds)].filter(id => validTodoIds.has(id));
  
  // 3件に満たない場合は補完（AI が選ばなかった todo から追加）
  if (selectedIds.length < 3 && todos.length >= 3) {
    const remaining = todos.filter(t => !selectedIds.includes(t.id));
    while (selectedIds.length < 3 && remaining.length > 0) {
      selectedIds.push(remaining.shift()!.id);
    }
  }
  
  // 最大3件に制限
  selectedIds = selectedIds.slice(0, Math.min(3, todos.length));
  
  // 5. 選定されたものに next_step を生成
  for (const todoId of selectedIds) {
    const todo = todos.find(t => t.id === todoId);
    if (todo && !todo.next_step) {
      const nextStep = await generateNextStepWithAI(todo.title, profile);
      await supabase
        .from('todos')
        .update({ next_step: nextStep, last_action_at: new Date().toISOString() })
        .eq('id', todoId);
    }
  }
  
  // 6. daily_focus を upsert
  const today = new Date().toISOString().split('T')[0];
  const { data: focus } = await supabase
    .from('daily_focus')
    .upsert({
      user_id: userId,
      date: today,
      todo_ids: selectedIds,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,date' })
    .select()
    .single();
    
  // 7. Todo 詳細を取得して返す
  const { data: selectedTodos } = await supabase
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .in('id', selectedIds);
    
  return NextResponse.json({
    success: true,
    data: { daily_focus: focus, todos: selectedTodos },
    meta: { timestamp: new Date().toISOString() }
  });
}
```

### 11.3 雑メモ API

#### `app/api/memo/route.ts`

```typescript
// GET: 雑メモ取得
// PUT: 雑メモ更新
```

#### `app/api/memo/sort/route.ts`

```typescript
// POST: AI整理提案実行
export async function POST(request: Request) {
  const { content } = await request.json();
  
  // 1. ユーザープロファイルを取得
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId)
    .single();
    
  // 2. Gemini API で整理提案
  const candidates = await sortMemoWithAI(content, profile);
  
  // 3. sorting_candidates に保存
  const { data: savedCandidates } = await supabase
    .from('sorting_candidates')
    .insert(candidates.map(c => ({
      user_id: userId,
      original_text: c.original_text,
      kind: c.kind,
      title: c.title,
      suggested_due_date: c.suggested_due_date,
      status: 'pending',
    })))
    .select();
    
  return NextResponse.json({ success: true, data: { candidates: savedCandidates } });
}
```

### 11.4 ノート API

#### `app/api/notes/route.ts`

```typescript
// GET: ノート一覧取得
// POST: ノート作成
```

#### `app/api/notes/[id]/route.ts`

```typescript
// GET: ノート詳細取得
// PUT: ノート更新
// DELETE: ノート削除
```

### 11.5 タグ API

#### `app/api/tags/route.ts`

```typescript
// GET: タグ一覧取得
export async function GET(request: Request) {
  const { data: tags } = await supabase
    .from('tags')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });
    
  return NextResponse.json({ 
    success: true, 
    data: { tags },
    meta: { timestamp: new Date().toISOString() }
  });
}

// POST: タグ作成
export async function POST(request: Request) {
  const { name } = await request.json();
  
  const { data: tag, error } = await supabase
    .from('tags')
    .insert({ user_id: userId, name })
    .select()
    .single();
    
  if (error?.code === '23505') {  // 重複
    return NextResponse.json({
      success: false,
      error: { code: 'DUPLICATE_TAG', message: '同じ名前のタグが存在します' }
    }, { status: 409 });
  }
    
  return NextResponse.json({ 
    success: true, 
    data: { tag },
    meta: { timestamp: new Date().toISOString() }
  });
}
```

#### `app/api/tags/[id]/route.ts`

```typescript
// DELETE: タグ削除
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  await supabase
    .from('tags')
    .delete()
    .eq('id', params.id)
    .eq('user_id', userId);
    
  return NextResponse.json({ success: true });
}
```

#### `app/api/notes/[id]/tags/route.ts`

```typescript
// PUT: ノートのタグを更新（全置換）
export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const { tag_ids } = await request.json();
  
  // 既存のタグを削除
  await supabase
    .from('note_tags')
    .delete()
    .eq('note_id', params.id);
    
  // 新しいタグを追加
  if (tag_ids && tag_ids.length > 0) {
    await supabase
      .from('note_tags')
      .insert(tag_ids.map((tagId: string) => ({
        note_id: params.id,
        tag_id: tagId,
      })));
  }
    
  return NextResponse.json({ success: true });
}
```

### 11.6 アーカイブ API

#### `app/api/archives/route.ts`

```typescript
// GET: アーカイブ一覧取得
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');  // 'completed' | 'deleted' | 'auto_archived' | null(全件)
  
  let query = supabase
    .from('archives')
    .select('*')
    .eq('user_id', userId)
    .order('archived_at', { ascending: false });
    
  if (status) {
    query = query.eq('status', status);
  }
    
  const { data: archives } = await query;
    
  return NextResponse.json({ 
    success: true, 
    data: { archives },
    meta: { timestamp: new Date().toISOString() }
  });
}
```

#### `app/api/archives/[id]/route.ts`

```typescript
// DELETE: アーカイブから履歴削除（物理削除）
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  await supabase
    .from('archives')
    .delete()
    .eq('id', params.id)
    .eq('user_id', userId);
    
  return NextResponse.json({ success: true });
}
```

### 11.7 プロファイル API

#### `app/api/profile/route.ts`

```typescript
// GET: プロファイル取得
// PUT: プロファイル更新
```

#### `app/api/profile/summarize/route.ts`

```typescript
// POST: プロファイル要約生成
export async function POST(request: Request) {
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId)
    .single();
    
  if (!profile || !profile.profile_memo) {
    return NextResponse.json({
      success: false,
      error: { code: 'NO_PROFILE', message: 'プロファイルが未設定です' }
    }, { status: 400 });
  }
    
  const summary = await summarizeProfileWithAI(profile.profile_memo);
  
  await supabase
    .from('user_profiles')
    .update({ profile_summary: summary, updated_at: new Date().toISOString() })
    .eq('user_id', userId);
    
  return NextResponse.json({ 
    success: true, 
    data: { profile_summary: summary },
    meta: { timestamp: new Date().toISOString() }
  });
}
```

#### `app/api/internal/apply-candidate/route.ts`

```typescript
import { withAuth } from '@/lib/api/auth';

// POST: 整理候補の適用
export async function POST(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { candidate_id, action } = await request.json();
    
    // action のバリデーション
    const validActions = ['apply', 'discard', 'restore'];
    if (!validActions.includes(action)) {
      return {
        success: false,
        error: { code: 'INVALID_ACTION', message: `action は ${validActions.join(', ')} のいずれかである必要があります` }
      };
    }
    
    const { data: candidate, error } = await supabase
      .from('sorting_candidates')
      .select('*')
      .eq('id', candidate_id)
      .eq('user_id', userId)  // ユーザー所有の候補のみ
      .single();
      
    if (error || !candidate) {
      return {
        success: false,
        error: { code: 'NOT_FOUND', message: '候補が見つかりません' }
      };
    }
    
    if (action === 'apply') {
    if (candidate.kind === 'todo') {
      // Todo を作成
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('user_id', userId)
        .single();
        
      const nextStep = await generateNextStepWithAI(candidate.title, profile);
      
      const { data: todo } = await supabase
        .from('todos')
        .insert({
          user_id: userId,
          title: candidate.title,
          due_date: candidate.suggested_due_date,
          next_step: nextStep,
        })
        .select()
        .single();
        
      await supabase
        .from('sorting_candidates')
        .update({ status: 'applied', applied_at: new Date().toISOString() })
        .eq('id', candidate_id);
        
      return { success: true, data: { created_id: todo.id } };
    } else {
      // Note を作成
      const { data: note } = await supabase
        .from('notes')
        .insert({
          user_id: userId,
          content: candidate.original_text,
        })
        .select()
        .single();
        
      await supabase
        .from('sorting_candidates')
        .update({ status: 'applied', applied_at: new Date().toISOString() })
        .eq('id', candidate_id);
        
      return { success: true, data: { created_id: note.id } };
    }
  } else if (action === 'discard') {
    await supabase
      .from('sorting_candidates')
      .update({ status: 'discarded' })
      .eq('id', candidate_id);
      
    return { success: true };
  } else if (action === 'restore') {
      // 雑メモに復元
      const { data: memo } = await supabase
        .from('raw_memos')
        .select('content')
        .eq('user_id', userId)
        .single();
        
      const newContent = (memo?.content || '') + '\n' + candidate.original_text;
      
      await supabase
        .from('raw_memos')
        .upsert({ user_id: userId, content: newContent })
        .eq('user_id', userId);
        
      await supabase
        .from('sorting_candidates')
        .update({ status: 'restored' })
        .eq('id', candidate_id);
        
      return { success: true };
    }
    
    // ここには到達しない（validActions で検証済み）
    return { success: false, error: { code: 'UNEXPECTED', message: '予期しないエラー' } };
  });
}
```

#### `app/api/internal/generate-next-step/route.ts`

```typescript
// POST: 次の一手生成
export async function POST(request: Request) {
  const { todo_id, title } = await request.json();
  
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId)
    .single();
    
  const nextStep = await generateNextStepWithAI(title, profile);
  
  await supabase
    .from('todos')
    .update({
      next_step: nextStep,
      last_action_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', todo_id);
    
  return NextResponse.json({ success: true, data: { next_step: nextStep } });
}
```

#### `app/api/internal/auto-archive/route.ts`

```typescript
// POST: 自動アーカイブ実行
export async function POST(request: Request) {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  const { data: staleTodos } = await supabase
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .lt('last_action_at', sevenDaysAgo.toISOString());
    
  const now = new Date().toISOString();
  const archivedIds = [];
  
  for (const todo of staleTodos) {
    await supabase
      .from('todos')
      .update({
        status: 'deleted',
        deleted_at: now,
        updated_at: now,
      })
      .eq('id', todo.id);
      
    await supabase.from('archives').insert({
      user_id: userId,
      todo_id: todo.id,
      title: todo.title,
      status: 'auto_archived',
      archived_at: now,
    });
    
    archivedIds.push(todo.id);
  }
  
  return NextResponse.json({
    success: true,
    data: { archived_count: archivedIds.length, archived_ids: archivedIds },
  });
}
```

---

## Phase 12: AI連携実装

### 12.0 AI連携の共通設定

#### `lib/ai/client.ts` - Gemini クライアント設定

```typescript
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// レート制限対策: リクエスト間隔を管理
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 1000; // 最小1秒間隔

async function waitForRateLimit() {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
    await new Promise(resolve => 
      setTimeout(resolve, MIN_REQUEST_INTERVAL - timeSinceLastRequest)
    );
  }
  lastRequestTime = Date.now();
}

// リトライロジック付きの generateContent
export async function generateWithRetry(
  prompt: string,
  maxRetries: number = 3,
  timeout: number = 10000
): Promise<string> {
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await waitForRateLimit();
      
      // タイムアウト付きで実行
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);
      
      const result = await model.generateContent(prompt);
      clearTimeout(timeoutId);
      
      return result.response.text();
    } catch (error: any) {
      console.error(`AI request attempt ${attempt}/${maxRetries} failed:`, error.message);
      
      // 429 (Rate Limit) の場合は長めに待つ
      if (error.status === 429 && attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 5000 * attempt));
        continue;
      }
      
      // 最後の試行で失敗した場合はエラーを投げる
      if (attempt === maxRetries) {
        throw new Error(`AI request failed after ${maxRetries} attempts: ${error.message}`);
      }
      
      // その他のエラーは短めに待ってリトライ
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
  
  throw new Error('Unexpected error in generateWithRetry');
}

// 安全なJSONパース（AIレスポンスのマークダウンコードブロックを除去）
export function safeParseJson<T = unknown>(text: string): T | null {
  try {
    const cleaned = text
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

// 型定義
export interface SelectDailyFocusResponse {
  todo_ids: string[];
}

export interface NextStepResponse {
  next_step: string;
}

export interface SortMemoResponse {
  candidates: Array<{
    original_text: string;
    kind: 'todo' | 'note';
    title: string;
    suggested_due_date: string | null;
  }>;
}

export interface SummarizeResponse {
  summary: string;
}
```

### 12.1 Gemini プロンプト

#### `lib/ai/prompts.ts`

```typescript
export const SELECT_DAILY_FOCUS_PROMPT = `
あなたはタスク管理のエキスパートです。GTDとタスク管理の概念に基づき、
以下のやることリストから「今やるべき3つ」を選んでください。

【選定基準】
1. 早めに手を付けるべきものを優先
   - 期限が近いもの
   - 長期間放置されているもの
2. ユーザーがやりたくなさそうなものを優先
   - 億劫そうなタスク
   - 先延ばしにしがちなタスク

【ユーザープロファイル】
{profileSummary}

【やることリスト】
{todoList}

【出力形式】
JSON形式で3件のtodo_idを返してください。
{"todo_ids": ["id1", "id2", "id3"]}
`;

export const GENERATE_NEXT_STEP_PROMPT = `
あなたはタスク実行のコーチです。
以下のやることを始めるための「最初の一手（Baby Step）」を提案してください。

【やること】
{todoTitle}

【ユーザープロファイル】
{profileSummary}

【要件】
- 5分以内で完了できる具体的な行動
- 道具や場所を明示（例: "Notionを開いて"、"メールアプリで"）
- 成果物を明示（例: "タイトルを書く"、"1件送る"）

【出力形式】
{"next_step": "具体的な行動"}
`;

export const SORT_MEMO_PROMPT = `
あなたはメモ整理のエキスパートです。
以下の雑メモから「やること」と「ノート（知識メモ）」を抽出してください。

【雑メモ】
{rawMemoContent}

【ユーザープロファイル】
{profileSummary}

【抽出ルール】
- やること: 行動を伴うもの、期限があるもの
- ノート: 知識、参考情報、レシピなど
- 期限の認識:
  - "明日" → 翌日の日付
  - "明後日" → 2日後
  - "今度の土曜日" → 次の土曜日
  - "来週" → 来週の月曜日
  - 認識できない場合は null

【今日の日付】
{today}

【出力形式】
{
  "candidates": [
    {
      "original_text": "元のテキスト",
      "kind": "todo" | "note",
      "title": "抽出されたタイトル",
      "suggested_due_date": "YYYY-MM-DD" | null
    }
  ]
}
`;
```

### 12.2 AI関数

#### `lib/ai/gemini.ts`

```typescript
import {
  generateWithRetry,
  safeParseJson,
  SelectDailyFocusResponse,
  NextStepResponse,
  SortMemoResponse,
  SummarizeResponse,
} from './client';
import {
  SELECT_DAILY_FOCUS_PROMPT,
  GENERATE_NEXT_STEP_PROMPT,
  SORT_MEMO_PROMPT,
} from './prompts';
// 注: generateWithRetry, safeParseJson は lib/ai/client.ts から import

export async function selectDailyFocusWithAI(
  todos: Todo[],
  profile: UserProfile | null
): Promise<string[]> {
  const todoList = todos.map(t => ({
    id: t.id,
    title: t.title,
    due_date: t.due_date,
    last_action_at: t.last_action_at,
  }));
  
  const prompt = SELECT_DAILY_FOCUS_PROMPT
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）')
    .replace('{todoList}', JSON.stringify(todoList, null, 2));
    
  try {
    // リトライ・レート制限対策付きで実行
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<SelectDailyFocusResponse>(text);
    
    if (!json || !Array.isArray(json.todo_ids)) {
      console.error('Invalid AI response:', text);
      // フォールバック: 最初の3件を返す
      return todos.slice(0, 3).map(t => t.id);
    }
    
    return json.todo_ids;
  } catch (error) {
    console.error('AI selection failed:', error);
    // フォールバック: 最初の3件を返す
    return todos.slice(0, 3).map(t => t.id);
  }
}

export async function generateNextStepWithAI(
  title: string,
  profile: UserProfile | null
): Promise<string> {
  const prompt = GENERATE_NEXT_STEP_PROMPT
    .replace('{todoTitle}', title)
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）');
    
  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<NextStepResponse>(text);
    
    if (!json || !json.next_step) {
      console.error('Invalid AI response for next step:', text);
      return `「${title}」を始める準備をする`;  // フォールバック
    }
    
    return json.next_step;
  } catch (error) {
    console.error('AI next step generation failed:', error);
    return `「${title}」を始める準備をする`;  // フォールバック
  }
}

export async function sortMemoWithAI(
  content: string,
  profile: UserProfile | null
): Promise<SortingCandidate[]> {
  const today = new Date().toISOString().split('T')[0];
  const prompt = SORT_MEMO_PROMPT
    .replace('{rawMemoContent}', content)
    .replace('{profileSummary}', profile?.profile_summary || '（プロファイル未設定）')
    .replace('{today}', today);
    
  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<SortMemoResponse>(text);
    
    if (!json || !Array.isArray(json.candidates)) {
      console.error('Invalid AI response for sort memo:', text);
      return [];  // フォールバック: 空配列
    }
    
    return json.candidates;
  } catch (error) {
    console.error('AI sort memo failed:', error);
    return [];  // フォールバック: 空配列
  }
}

export async function summarizeProfileWithAI(profileMemo: string): Promise<string> {
  const prompt = `
以下のプロファイルメモを要約してください。
タスク選定の参考になるよう、性格や作業スタイルの特徴を簡潔にまとめてください。

【プロファイルメモ】
${profileMemo}

【出力形式】
{"summary": "要約テキスト（100文字以内）"}
`;
    
  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<SummarizeResponse>(text);
    
    if (!json || !json.summary) {
      return profileMemo.slice(0, 100);  // フォールバック
    }
    
    return json.summary;
  } catch (error) {
    console.error('AI summarize failed:', error);
    return profileMemo.slice(0, 100);  // フォールバック
  }
}
```

### 12.3 AI連携の注意事項

- **レート制限**: Gemini API は 1分あたり60リクエストまで（無料枠）。`generateWithRetry` で自動待機
- **タイムアウト**: デフォルト10秒。長時間かかる場合はローディング表示
- **フォールバック**: AI失敗時は合理的なデフォルト値を返す

---

## Phase 12.5: 状態管理・Realtime・トランザクション

### 12.5.1 React Query / Zustand 設定

#### `lib/store/app-store.ts` - Zustand ストア

```typescript
import { create } from 'zustand';

interface AppState {
  // UI状態
  activeTab: 'memo' | 'notes' | 'settings';
  memoSubTab: 'unsorted' | 'todo';
  focusTodoId: string | null;
  focusTimerRunning: boolean;
  noteListVisible: boolean;
  
  // アクション
  setActiveTab: (tab: AppState['activeTab']) => void;
  setMemoSubTab: (tab: AppState['memoSubTab']) => void;
  setFocusTodoId: (id: string | null) => void;
  setFocusTimerRunning: (running: boolean) => void;
  toggleNoteList: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'memo',
  memoSubTab: 'unsorted',
  focusTodoId: null,
  focusTimerRunning: false,
  noteListVisible: true,
  
  setActiveTab: (tab) => set({ activeTab: tab }),
  setMemoSubTab: (tab) => set({ memoSubTab: tab }),
  setFocusTodoId: (id) => set({ focusTodoId: id }),
  setFocusTimerRunning: (running) => set({ focusTimerRunning: running }),
  toggleNoteList: () => set((state) => ({ noteListVisible: !state.noteListVisible })),
}));
```

#### `lib/hooks/use-queries.ts` - React Query フック

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// クエリキー
export const queryKeys = {
  todos: ['todos'] as const,
  todo: (id: string) => ['todos', id] as const,
  dailyFocus: ['daily-focus'] as const,
  memo: ['memo'] as const,
  notes: ['notes'] as const,
  note: (id: string) => ['notes', id] as const,
  tags: ['tags'] as const,
  archives: ['archives'] as const,
  profile: ['profile'] as const,
};

// やること一覧
export function useTodos(status: 'active' | 'completed' | 'deleted' = 'active') {
  return useQuery({
    queryKey: [...queryKeys.todos, status],
    queryFn: () => fetch(`/api/todos?status=${status}`).then(res => res.json()),
  });
}

// 3つだけ
export function useDailyFocus() {
  return useQuery({
    queryKey: queryKeys.dailyFocus,
    queryFn: () => fetch('/api/daily-focus').then(res => res.json()),
  });
}

// 3つだけ再選定
export function useRegenerateDailyFocus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => fetch('/api/daily-focus/regenerate', { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}

// やること完了
export function useCompleteTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (todoId: string) => 
      fetch(`/api/todos/${todoId}/complete`, { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.archives });
    },
  });
}
```

### 12.5.2 Supabase Realtime 設定

```typescript
// lib/hooks/use-realtime.ts
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase/client';
import { queryKeys } from './use-queries';

export function useRealtimeSync() {
  const queryClient = useQueryClient();
  
  useEffect(() => {
    const channel = supabase
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, () => {
        queryClient.invalidateQueries({ queryKey: queryKeys.todos });
        queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, () => {
        queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'raw_memos' }, () => {
        queryClient.invalidateQueries({ queryKey: queryKeys.memo });
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
```

### 12.5.3 トランザクション処理

複数テーブル更新時はトランザクションを使用:

```typescript
// 例: やること完了時（todos + archives を更新）
export async function completeTodoWithTransaction(
  supabase: SupabaseClient,
  todoId: string,
  userId: string
) {
  // Supabase では RPC を使用してトランザクションを実現
  const { error } = await supabase.rpc('complete_todo', {
    p_todo_id: todoId,
    p_user_id: userId,
  });
  
  if (error) throw error;
}

// PostgreSQL 関数（マイグレーションで作成）
/*
CREATE OR REPLACE FUNCTION complete_todo(p_todo_id UUID, p_user_id UUID)
RETURNS void AS $$
BEGIN
  -- 1. todo のステータスを更新
  UPDATE todos
  SET status = 'completed',
      completed_at = NOW(),
      last_action_at = NOW(),
      updated_at = NOW()
  WHERE id = p_todo_id AND user_id = p_user_id;
  
  -- 2. archive に挿入
  INSERT INTO archives (user_id, todo_id, title, status, archived_at)
  SELECT user_id, id, title, 'completed', NOW()
  FROM todos
  WHERE id = p_todo_id;
END;
$$ LANGUAGE plpgsql;
*/
```

### 12.5.4 自動アーカイブ実行タイミング

自動アーカイブ（7日間無操作）の実行タイミング:

| 方式 | タイミング | 実装 |
|------|----------|------|
| **Cron (推奨)** | 毎日深夜 | Vercel Cron Jobs または Supabase pg_cron |
| ログイン時 | ユーザーログイン時 | 認証コールバックで実行 |
| 画面表示時 | 3つだけ画面表示時 | useEffect で実行（重複防止必要） |

**Vercel Cron Jobs 設定例** (`vercel.json`):

```json
{
  "crons": [
    {
      "path": "/api/internal/auto-archive",
      "schedule": "0 3 * * *"  // 毎日 AM 3:00 (UTC)
    }
  ]
}
```

**注意**: Cron API は認証なしでアクセス可能になるため、Vercel の CRON_SECRET で保護:

```typescript
// app/api/internal/auto-archive/route.ts
export async function POST(request: Request) {
  // Cron からの呼び出しを検証
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  // 全ユーザーの自動アーカイブを実行
  const { data: users } = await supabase.from('users').select('id');
  
  for (const user of users || []) {
    await archiveStaleTasksForUser(user.id);
  }
  
  return NextResponse.json({ success: true });
}
```

---

## Phase 13: UI/UX実装

### 13.1 コンポーネント構成

```
components/
├── layout/
│   ├── Header.tsx           # ロゴ + ナビゲーション
│   ├── TwoColumnLayout.tsx  # PC用2カラムレイアウト
│   └── MobileLayout.tsx     # スマホ用レイアウト
├── three-only/
│   ├── ThreeOnlyScreen.tsx  # 3つだけ画面
│   ├── TodoCard.tsx         # やることカード
│   └── TodaySchedule.tsx    # 今日のスケジュール
├── memo/
│   ├── MemoScreen.tsx       # 雑メモ画面
│   ├── UnsortedTab.tsx      # 未整理タブ
│   ├── TodoListTab.tsx      # やることタブ
│   └── SortingPreview.tsx   # AI整理提案プレビュー
├── notes/
│   ├── NotesScreen.tsx      # ノート画面
│   ├── NoteList.tsx         # ノート一覧
│   └── NoteEditor.tsx       # ノートエディタ
├── focus/
│   ├── FocusMode.tsx        # 集中モード
│   ├── CountdownTimer.tsx   # カウントダウンタイマー
│   └── FocusActions.tsx     # できた/あとで/スワイプ操作
├── settings/
│   ├── SettingsScreen.tsx   # 設定画面
│   ├── ProfileTab.tsx       # プロファイルタブ
│   ├── SummaryTab.tsx       # 要約タブ
│   └── ArchiveScreen.tsx    # アーカイブ画面
└── ui/
    ├── SwipeableCard.tsx    # スワイプ可能なカード
    ├── BottomSheet.tsx      # ボトムシート
    └── Toast.tsx            # トースト通知
```

### 13.2 主要画面実装

#### 3つだけ画面

```typescript
// components/three-only/ThreeOnlyScreen.tsx
export function ThreeOnlyScreen() {
  const { data, isLoading } = useDailyFocus();
  const regenerateMutation = useRegenerateDailyFocus();
  
  return (
    <div className="flex flex-col h-full">
      <header className="flex justify-between items-center p-4">
        <h1 className="text-xl font-bold text-dark-brown">今やる「3つだけ」</h1>
        <button
          onClick={() => regenerateMutation.mutate()}
          className="bg-gradient-to-r from-terracotta to-mustard text-white px-4 py-2 rounded-full"
        >
          AIで3つを再提案
        </button>
      </header>
      
      <div className="flex-1 overflow-hidden p-4 space-y-4">
        {data?.todos.map((todo) => (
          <TodoCard key={todo.id} todo={todo} />
        ))}
      </div>
      
      <TodaySchedule />
    </div>
  );
}
```

#### 集中モード

```typescript
// components/focus/FocusMode.tsx
export function FocusMode({ todoId, onClose }: FocusModeProps) {
  const { data: todo } = useTodo(todoId);
  const [showDoneOptions, setShowDoneOptions] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);  // 処理中フラグ
  const completeMutation = useCompleteTodo();
  const deleteMutation = useDeleteTodo();
  const generateNextStepMutation = useGenerateNextStep();
  
  // アンマウント対策: mutation完了後に onClose を呼ぶ
  const handleSwipe = async (direction: 'left' | 'right') => {
    if (isProcessing) return;  // 二重実行防止
    setIsProcessing(true);
    
    try {
      if (direction === 'right') {
        // おしまい
        await completeMutation.mutateAsync(todoId);
      } else {
        // 削除
        await deleteMutation.mutateAsync(todoId);
      }
      onClose();  // mutation 完了後に閉じる
    } catch (error) {
      console.error('Swipe action failed:', error);
      // エラー時はトースト表示（ここでは省略）
      setIsProcessing(false);
    }
  };
  
  return (
    <SwipeableCard onSwipe={handleSwipe} className="fixed inset-0 bg-cream z-50">
      <button onClick={onClose} className="absolute top-4 left-4">×</button>
      
      <div className="flex flex-col items-center justify-center h-full p-8">
        <p className="text-terracotta text-2xl font-bold mb-4">これだけやれ</p>
        <p className="text-4xl font-bold text-dark-brown mb-8">{todo?.next_step}</p>
        
        {todo?.estimate_min && <CountdownTimer minutes={todo.estimate_min} />}
        
        <div className="mt-auto w-full space-y-4">
          {showDoneOptions ? (
            <>
              <button
                onClick={() => generateNextStepMutation.mutate(todoId)}
                className="w-full py-4 bg-terracotta text-white rounded-xl"
              >
                次の一手を続ける
              </button>
              <button
                onClick={onClose}
                className="w-full py-4 bg-olive text-white rounded-xl"
              >
                3つだけに戻る
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setShowDoneOptions(true)}
                className="w-full py-4 bg-terracotta text-white rounded-xl"
              >
                できた
              </button>
              <button
                onClick={onClose}
                className="w-full py-4 bg-gray-200 text-dark-brown rounded-xl"
              >
                あとで
              </button>
            </>
          )}
        </div>
      </div>
      
      <div className="absolute bottom-4 left-0 right-0 text-center text-sub-text text-sm">
        ← 右スワイプ: おしまい / 左スワイプ: 削除 →
      </div>
    </SwipeableCard>
  );
}
```

### 13.3 2カラムレイアウト（PC版）

```typescript
// components/layout/TwoColumnLayout.tsx
export function TwoColumnLayout() {
  return (
    <div className="flex h-screen">
      <div className="w-1/2 border-r border-divider">
        <MemoScreen />
      </div>
      <div className="w-1/2">
        <ThreeOnlyScreen />
      </div>
    </div>
  );
}
```

---

## Phase 14: テスト・デプロイ

### 14.1 テスト計画

| テスト種別 | 対象 | 内容 |
|-----------|------|------|
| ユニットテスト | AI連携 | プロンプト生成、レスポンスパース |
| ユニットテスト | 自動アーカイブ | 7日間判定ロジック |
| 統合テスト | API | CRUD操作、エラーハンドリング |
| E2Eテスト | 主要フロー | 雑メモ→整理→集中→完了 |

### 14.2 デプロイ手順

1. **DBマイグレーション実行**
   ```bash
   supabase db push
   ```

2. **Vercel環境変数更新**
   - 新規変数があれば追加

3. **デプロイ**
   ```bash
   git push origin main
   ```

4. **動作確認**
   - PC版2カラム表示
   - スマホ版3つだけ画面
   - 集中モードのスワイプ操作
   - AI整理提案

---

## スケジュール

| Phase | 内容 | 見積もり | 備考 |
|-------|------|---------|------|
| Phase 10 | DBマイグレーション | **0.5〜1日** | バックアップ・検証含む |
| Phase 11 | API実装 + 状態管理 | **1〜2日** | React Query/Zustand導入、タグ/アーカイブAPI含む |
| Phase 12 | AI連携実装 | **0.5〜1日** | プロンプト調整、エラーハンドリング |
| Phase 13 | UI/UX実装 | **2〜3日** | 2カラムレイアウト、スワイプ操作 |
| Phase 14 | テスト・デプロイ | **1〜2日** | E2Eテスト、動作確認 |
| **合計** | | **5〜9日** | |

> **注**: 旧見積もり（16時間）はCodexレビューで過小と指摘。移行・検証・堅牢化を考慮して修正。

---

## リスクと対策

| リスク | 影響 | 対策 |
|--------|------|------|
| 既存データのマイグレーション失敗 | データ消失 | バックアップ取得、ステージング環境でテスト、完了タスクも保持 |
| Gemini APIの応答遅延 | UX低下 | タイムアウト設定（10秒）、ローディング表示、フォールバック |
| Gemini APIの不正レスポンス | エラー | JSON安全パース、フォールバック値 |
| スワイプ操作の誤操作 | 意図しない完了/削除 | 確認ダイアログ、5秒間Undo機能 |
| DailyFocus 3件固定失敗 | DB制約エラー | 件数補完ロジック、1-3件許容 |
| RLSポリシーの漏れ | データ漏えい | user_idフィルタ徹底、テスト |

---

## 完了条件

- [ ] 新DBスキーマが本番環境に適用されている
- [ ] 全APIが正常に動作する
- [ ] PC版2カラム表示が動作する
- [ ] スマホ版でロゴタップ→3つだけ画面遷移が動作する
- [ ] 集中モードのスワイプ操作が動作する
- [ ] AI整理提案が正しく動作する
- [ ] 自動アーカイブが動作する
- [ ] E2Eテストがパスする

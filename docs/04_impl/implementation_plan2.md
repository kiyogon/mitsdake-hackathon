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
- UI機能追加（スワイプ操作、ノート画面）
- React Query / Zustand による状態管理導入

### UI維持方針

**重要**: 既存のUI（見た目）は可能な限り維持する。

| 維持する要素 | 詳細 |
|-------------|------|
| **サービスロゴ** | `/icons/mitsdakelogo.png`、サイズ・位置変更なし |
| **フォント** | M PLUS Rounded 1c、サイズ変更なし |
| **メニュー位置** | 上部固定ナビゲーション、TabNavigation.tsx |
| **カラーパレット** | terracotta, olive, mustard, dusty, cream |
| **ボタンスタイル** | .btn クラス、角丸・サイズ・パディング |
| **AIボタン** | AIButton.tsx、グラデーション・アイコン |
| **カード** | .card クラス、border-radius: 12px |
| **「集中する」ボタン** | グラデーション from-[#c4785c] to-[#d4a84b] |
| **タイマー表示** | text-5xl font-mono |
| **2カラム比率** | 左74% / 右360px固定 |

**変更するのはロジック・機能のみ**:
- ボタン名: 「待ち」→「あとで」、「完了した」→「できた」
- 操作追加: スワイプ、「次の一手を続ける」オプション
- 画面追加: ノート画面、アーカイブ画面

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

> **重要**: 「今やる3つだけ」はタスクの追加・更新時に**自動的に再計算**される。
> 手動の「AIで再提案」ボタンは不要。

#### ユースケースフロー

```
1. 雑メモに記入
2. 「AIで整理提案」クリック → sorting_candidates 作成
3. 候補を適用 → todos 作成 → **daily_focus 自動更新**
4. タスクの追加・更新・完了のたびに **daily_focus 自動更新**
5. 今やる3つだけが常に最新の状態で表示される
```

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

#### `lib/ai/daily-focus-updater.ts` - 自動更新ロジック

```typescript
// daily_focus 自動更新関数（タスク追加・更新・完了時に呼び出し）
export async function updateDailyFocusAutomatically(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const today = new Date().toISOString().split('T')[0];

  // 1. active な todos を取得
  const { data: todos } = await supabase
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (!todos || todos.length === 0) {
    // やることがない場合は daily_focus をクリア
    await supabase
      .from('daily_focus')
      .delete()
      .eq('user_id', userId)
      .eq('date', today);
    return;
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
  const validTodoIds = new Set(todos.map(t => t.id));
  selectedIds = [...new Set(selectedIds)].filter(id => validTodoIds.has(id));

  // 3件に満たない場合は補完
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
  await supabase
    .from('daily_focus')
    .upsert({
      user_id: userId,
      date: today,
      todo_ids: selectedIds,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,date' });
}
```

#### 呼び出しタイミング

| タイミング | 呼び出し元 |
|-----------|-----------|
| sorting_candidate 適用時 | `apply-candidate` API |
| タスク直接追加時 | `POST /api/todos` |
| タスク更新時 | `PUT /api/todos/[id]` |
| タスク完了時 | `POST /api/todos/[id]/complete` |
| タスク削除時 | `DELETE /api/todos/[id]` |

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

### 13.0 既存UI維持方針

**重要**: 以下の既存UI要素は変更しない:

| 要素 | 現状 | 備考 |
|------|------|------|
| **フォント** | M PLUS Rounded 1c | globals.css で定義済み |
| **カラーパレット** | terracotta, olive, mustard, dusty, cream | CSS変数で定義済み |
| **ロゴ** | `/icons/mitsdakelogo.png` | h-12 (モバイル) / h-[72px] (PC) |
| **ナビゲーション** | 上部固定、TabNavigation.tsx | 位置・スタイル変更なし |
| **AIボタン** | AIButton.tsx, aicon.png | グラデーション、サイズ維持 |
| **カード** | .card (border-radius: 12px) | globals.css で定義済み |
| **チップ** | .chip, .chip-active, .chip-default | 既存スタイル維持 |
| **ボタン** | .btn, .btn-primary, .btn-secondary | サイズ・角丸維持 |
| **タイマー** | text-5xl font-mono | FocusMode.tsx |

### 13.1 コンポーネント構成

**既存コンポーネントをベースに修正・追加する**:

```
components/
├── layout/
│   └── TabNavigation.tsx    # 【既存】修正不要
├── focus/
│   └── FocusMode.tsx        # 【既存】ボタン名変更のみ
├── providers/
│   └── Providers.tsx        # 【既存】修正不要
├── pwa/
│   └── ServiceWorkerRegistration.tsx  # 【既存】修正不要
├── task/
│   ├── TaskCard.tsx         # 【既存→削除予定】TodoCard.tsx に置換
│   └── WaitingReleaseDialog.tsx  # 【既存→削除予定】不要
├── ui/
│   ├── AIButton.tsx         # 【既存】修正不要
│   ├── Modal.tsx            # 【既存】修正不要
│   ├── Toast.tsx            # 【既存】修正不要
│   └── SwipeableCard.tsx    # 【新規】スワイプ操作用
├── todo/
│   ├── TodoCard.tsx         # 【新規】既存FocusCardベース
│   └── TodoListItem.tsx     # 【新規】やることタブ用
└── notes/
    ├── NoteList.tsx         # 【新規】ノート一覧
    └── NoteEditor.tsx       # 【新規】ノートエディタ
```

> **方針**: 新規ファイル作成時も、既存の globals.css クラス（.card, .chip, .btn 等）を使用すること。

### 13.2 主要画面実装

> **注意**: 既存の app/page.tsx をベースに修正。新規ファイル作成は最小限に留める。

#### 3つだけ画面（app/page.tsx 右側パネル）

**既存のスタイルを維持**:

```typescript
// app/page.tsx（右側パネル部分）- 修正例
// ※既存コードの該当部分のみ変更、レイアウト・スタイルは維持

{/* 今やる3つだけ - 既存スタイル維持 */}
<div className="mb-6">
  <div className="flex justify-between items-center mb-3 gap-2">
    {/* 既存: text-2xl font-bold text-text-primary */}
    <h3 className="text-2xl font-bold text-text-primary leading-tight whitespace-nowrap">
      今やる3つだけ
    </h3>
    {/* 既存 AIButton コンポーネント使用 */}
    <AIButton
      onClick={handleRepropose}
      disabled={isReproposing || reproposeDone}
      size="sm"
      className="flex-shrink-0"
    >
      {isReproposing ? "提案中..." : reproposeDone ? "更新完了" : "AIで再提案"}
    </AIButton>
  </div>

  {/* 既存 FocusCard → TodoCard に名前変更するのみ */}
  <div className="space-y-2">
    {focusSlots.map((todo, index) => (
      <TodoCard
        key={index}
        todo={todo}
        position={index + 1}
        onFocusClick={handleFocusClick}
      />
    ))}
  </div>
</div>
```

#### TodoCard（既存 FocusCard をリネーム）

**既存のスタイル・レイアウトをそのまま維持**:

```typescript
// components/todo/TodoCard.tsx
// 既存の app/page.tsx 内 FocusCard を別ファイルに切り出し

function TodoCard({ todo, position, onFocusClick }: TodoCardProps) {
  if (!todo) {
    return (
      <div className="card p-3 flex items-center justify-center h-20 border-2 border-dashed border-divider">
        <p className="text-text-secondary text-sm">未設定</p>
      </div>
    );
  }

  return (
    <div className="card p-3">
      <div className="flex justify-between items-start gap-2">
        <div className="flex-1 min-w-0">
          {/* タスク名 - 既存スタイル */}
          <p className="text-sm text-text-secondary mb-1 line-clamp-1">
            {todo.title}
          </p>
          {/* 次の一手 - 既存スタイル */}
          <p className="text-xs text-terracotta font-medium mb-0.5">次の一手</p>
          <p className="text-xl font-medium text-terracotta mb-2 line-clamp-2">
            {todo.next_step || todo.title}
          </p>
          {/* メタ情報 - 既存スタイル */}
          <div className="flex gap-2 items-center text-xs">
            {todo.estimate_min && (
              <span className="text-text-secondary">{todo.estimate_min}分</span>
            )}
            <span className={getDueClass(todo.due_type)}>
              {getDueLabel(todo.due_type)}
            </span>
          </div>
        </div>
        {/* 集中するボタン - 既存グラデーション維持 */}
        <button
          onClick={() => onFocusClick(todo)}
          className="bg-gradient-to-r from-[#c4785c] to-[#d4a84b] text-white text-xs px-3 py-2 rounded-2xl font-medium flex-shrink-0 hover:opacity-90 transition-all text-center leading-tight"
        >
          集中<br />する
        </button>
      </div>
    </div>
  );
}
```

#### 集中モード（既存 FocusMode.tsx を修正）

**既存のレイアウト・タイマー・スタイルを維持。ボタン名のみ変更**:

```typescript
// components/focus/FocusMode.tsx - 既存ファイルを修正
// 変更点: ボタン名「待ち」→「あとで」、「完了した」→「できた」+ オプション追加

export function FocusMode({ todo, isOpen, onClose, onComplete }: FocusModeProps) {
  // --- 既存 state 維持 ---
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [pauseCount, setPauseCount] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  
  // --- 新規 state ---
  const [showDoneOptions, setShowDoneOptions] = useState(false);
  const [isGeneratingNextStep, setIsGeneratingNextStep] = useState(false);

  // ... 既存 useEffect, formatTime, getDueLabel は維持 ...

  if (!isOpen) return null;

  const isOvertime = remainingSeconds < 0;

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* ヘッダー - 既存スタイル維持 */}
      <div className="flex justify-start p-4">
        <button
          onClick={onClose}
          className="text-text-secondary hover:text-text-primary text-2xl"
          aria-label="閉じる"
        >
          ×
        </button>
      </div>

      {/* メインコンテンツ - 既存スタイル維持 */}
      <div className="flex-1 flex flex-col px-6 overflow-y-auto">
        {/* これだけやれ - 既存スタイル: text-2xl font-bold text-terracotta */}
        <h1 className="text-2xl font-bold text-terracotta text-center mb-8">
          これだけやれ
        </h1>

        {/* 次の一手 - 既存スタイル: text-3xl font-bold */}
        <div className="flex-1 flex items-center justify-center mb-8">
          <p className="text-3xl font-bold text-text-primary text-center leading-relaxed">
            {todo?.next_step || todo?.title}
          </p>
        </div>

        {/* タイマー - 既存スタイル: text-5xl font-mono */}
        <div className="text-center mb-6">
          <div className={`text-5xl font-mono font-bold mb-4 ${
            isOvertime ? "text-red-500" : "text-text-primary"
          }`}>
            {formatTime(remainingSeconds)}
          </div>
          <button
            onClick={handlePause}
            className={`px-6 py-2 rounded-full text-sm font-medium transition-colors ${
              isRunning
                ? "bg-surface text-text-secondary hover:bg-gray-200"
                : "bg-terracotta text-white hover:bg-terracotta/90"
            }`}
          >
            {isRunning ? "⏸ 一時停止" : "▶ 再開"}
          </button>
        </div>

        {/* タスク名（アコーディオン）- 既存スタイル維持 */}
        <div className="mb-8">
          {/* ... 既存のアコーディオン実装 ... */}
        </div>
      </div>

      {/* 下部ボタン - 既存スタイル維持、ボタン名変更 */}
      <div className="flex flex-col gap-3 p-6 pb-8">
        {showDoneOptions ? (
          <>
            <button
              onClick={handleGenerateNextStep}
              disabled={isGeneratingNextStep}
              className="btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              {isGeneratingNextStep ? "生成中..." : "次の一手を続ける"}
            </button>
            <button
              onClick={() => { setShowDoneOptions(false); onClose(); }}
              className="btn bg-olive text-white py-4 text-lg font-medium"
            >
              3つだけに戻る
            </button>
          </>
        ) : (
          <div className="flex gap-4">
            <button
              onClick={onClose}
              className="flex-1 btn bg-surface text-text-primary py-4 text-lg font-medium"
            >
              あとで
            </button>
            <button
              onClick={() => setShowDoneOptions(true)}
              disabled={isCompleting}
              className="flex-1 btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              できた
            </button>
          </div>
        )}
      </div>

      {/* スワイプヒント - 既存 .swipe-hint クラス使用 */}
      <div className="swipe-hint pb-4">
        ← 右スワイプ: おしまい / 左スワイプ: 削除 →
      </div>
    </div>
  );
}
```

**スワイプ操作の追加**（既存 FocusMode.tsx に追加）:

```typescript
// スワイプ検出用の state と handler を追加
const [touchStart, setTouchStart] = useState<number | null>(null);
const [touchEnd, setTouchEnd] = useState<number | null>(null);
const minSwipeDistance = 100;

const handleTouchStart = (e: React.TouchEvent) => {
  setTouchStart(e.targetTouches[0].clientX);
};

const handleTouchMove = (e: React.TouchEvent) => {
  setTouchEnd(e.targetTouches[0].clientX);
};

const handleTouchEnd = async () => {
  if (!touchStart || !touchEnd) return;
  const distance = touchStart - touchEnd;
  const isLeftSwipe = distance > minSwipeDistance;
  const isRightSwipe = distance < -minSwipeDistance;
  
  if (isRightSwipe) {
    // おしまい
    await handleComplete();
  } else if (isLeftSwipe) {
    // 削除
    await handleDelete();
  }
  
  setTouchStart(null);
  setTouchEnd(null);
};

// div に onTouchStart, onTouchMove, onTouchEnd を追加
```

### 13.3 2カラムレイアウト（PC版）

**既存の app/page.tsx のレイアウト比率を維持**:

| 要素 | 既存値 | 維持 |
|------|-------|------|
| 左側（雑メモ） | lg:w-[74%] | ✅ |
| 右側（3つだけ） | lg:w-[360px] lg:min-w-[360px] | ✅ |
| ギャップ | lg:gap-6 lg:p-8 | ✅ |
| パディング | lg:pt-0 lg:pb-8 lg:pl-0 lg:pr-0 | ✅ |

```typescript
// app/page.tsx - 既存レイアウトを維持
// ※新規ファイル作成不要。既存の page.tsx をそのまま使用。

return (
  <div className="flex h-[calc(100vh-56px)] lg:gap-6 lg:p-8">
    {/* 左側: 雑メモエリア (PCのみ表示、74%) - 既存維持 */}
    <div className="hidden lg:flex lg:w-[74%] flex-col">
      {/* 雑メモヘッダー - 既存スタイル維持 */}
      <div className="flex items-center gap-4 mb-4">
        <h1 className="text-[28px] font-bold text-text-primary mb-0">雑メモ</h1>
        <div className="flex items-center gap-2">
          {memoTab === "unsorted" && (
            <AIButton onClick={handleMemoSort} disabled={isSorting} size="sm">
              {isSorting ? "整理中..." : "AIで整理提案"}
            </AIButton>
          )}
          {/* 既存 chip スタイル維持 */}
          <button
            onClick={() => setMemoTab("unsorted")}
            className={`chip ${memoTab === "unsorted" ? "chip-active" : "chip-default"}`}
          >
            未整理
          </button>
          <button
            onClick={() => setMemoTab("todo")}
            className={`chip ${memoTab === "todo" ? "chip-active" : "chip-default"}`}
          >
            やること
          </button>
        </div>
      </div>
      {/* ... コンテンツ ... */}
    </div>

    {/* 右側: 3つだけ (固定幅360px) - 既存維持 */}
    <div className="w-full lg:w-[360px] lg:min-w-[360px] lg:flex-shrink-0 p-4 lg:pt-0 lg:pb-8 lg:pl-0 lg:pr-0 overflow-y-auto">
      {/* ... 3つだけコンテンツ ... */}
    </div>
  </div>
);
```

### 13.4 ノート画面（新規）

**既存の globals.css クラスを使用**:

```typescript
// app/notes/page.tsx - 新規作成
// スタイルは既存クラスを使用

export default function NotesPage() {
  return (
    <div className="flex h-[calc(100vh-56px)]">
      {/* PC: 左15% ノート一覧 / 右85% エディタ */}
      {/* モバイル: 一覧/エディタ切り替え */}
      
      {/* ノート一覧 - 既存 .card スタイル使用 */}
      <div className="hidden lg:block lg:w-[15%] border-r border-divider overflow-y-auto">
        {notes.map(note => (
          <div
            key={note.id}
            className={`p-3 cursor-pointer hover:bg-surface ${
              selectedId === note.id ? 'bg-surface' : ''
            }`}
          >
            <p className="text-sm text-text-primary line-clamp-1">
              {getFirstLine(note.content)}
            </p>
            <p className="text-xs text-text-secondary mt-1">
              {formatDate(note.updated_at)}
            </p>
          </div>
        ))}
      </div>
      
      {/* エディタ - 既存 input/textarea スタイル使用 */}
      <div className="flex-1 p-4">
        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          className="w-full h-full resize-none p-4 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none text-base lg:text-lg"
          placeholder="メモを入力..."
        />
      </div>
    </div>
  );
}
```

### 13.5 設定画面（既存維持）

**既存の app/settings/page.tsx を修正**:
- プロファイルメモ入力欄追加
- アーカイブへのリンク追加
- スタイルは既存維持

---

## Phase 14: テスト・デプロイ

### 14.1 テスト計画

| テスト種別 | 対象 | 内容 |
|-----------|------|------|
| ユニットテスト | AI連携 | プロンプト生成、レスポンスパース |
| ユニットテスト | 自動アーカイブ | 7日間判定ロジック |
| 統合テスト | API | CRUD操作、エラーハンドリング |
| E2Eテスト | 主要フロー | 雑メモ→整理→集中→完了 |
| **UIリグレッション** | 既存UI | 下記確認項目参照 |

#### 14.1.1 既存UI維持確認チェックリスト

| 確認項目 | 期待値 | 確認方法 |
|---------|--------|---------|
| ロゴサイズ | h-12 (モバイル) / h-[72px] (PC) | 目視 |
| ロゴ位置 | 左上固定 | 目視 |
| ナビゲーション位置 | 上部固定 | 目視 |
| タブフォントサイズ | text-base (モバイル) / text-lg (PC) | DevTools |
| AIボタングラデーション | from-[#C45C5C] to-[#E07A7A] | DevTools |
| AIアイコンサイズ | 40px (sm) / 48px (md) | DevTools |
| 「集中する」ボタン | from-[#c4785c] to-[#d4a84b] | DevTools |
| カード角丸 | border-radius: 12px | DevTools |
| 見出し「今やる3つだけ」 | text-2xl font-bold | DevTools |
| 見出し「これだけやれ」 | text-2xl font-bold text-terracotta | DevTools |
| タイマーフォント | text-5xl font-mono | DevTools |
| 2カラム比率 | 左74% / 右360px | DevTools |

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

5. **UIリグレッション確認**
   - 14.1.1 チェックリストを実施
   - スクリーンショット比較（変更前後）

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

### 機能要件
- [ ] 新DBスキーマが本番環境に適用されている
- [ ] 全APIが正常に動作する
- [ ] PC版2カラム表示が動作する
- [ ] スマホ版でロゴタップ→3つだけ画面遷移が動作する
- [ ] 集中モードのスワイプ操作が動作する
- [ ] AI整理提案が正しく動作する
- [ ] 自動アーカイブが動作する
- [ ] E2Eテストがパスする

### UI維持要件（リグレッション確認）
- [ ] ロゴサイズ・位置が変更されていない
- [ ] ナビゲーションの位置・フォントサイズが変更されていない
- [ ] AIボタンのグラデーション・アイコンが変更されていない
- [ ] 「集中する」ボタンのグラデーションが変更されていない
- [ ] カードの角丸（12px）が変更されていない
- [ ] 見出しのフォントサイズが変更されていない
- [ ] タイマーのフォント（text-5xl font-mono）が変更されていない
- [ ] 2カラムの比率（左74% / 右360px）が変更されていない
- [ ] カラーパレット（terracotta, olive, mustard等）が変更されていない

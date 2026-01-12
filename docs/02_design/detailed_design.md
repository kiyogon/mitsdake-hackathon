---
role: design
depends_on:
  - 02_design/basic_design.md
  - 02_design/domain_model.md
  - 02_design/api_contracts.md
---
# 詳細設計書

> **参照**: 基本設計書（`02_design/basic_design.md`）

## このドキュメントに書くこと / 書かないこと
- 書くこと: 実装に必要な具体例（データ形式、サンプル、擬似コード、設定例）。
- 書かないこと: 非エンジニア向けの説明や意思決定の背景（基本設計書を参照）。

## 1. データモデル詳細

### 日付/時刻の変換規約
- TypeScript側: `Date` オブジェクト（ローカルタイムゾーン）
- API入出力: ISO8601文字列（例: "2026-01-12T10:00:00Z"）
- DB: TIMESTAMPTZ（UTC）または DATE（日付のみ）
- 変換: フロントエンド↔API間でISO8601文字列に変換し、`new Date()`でパース

### 1.1 Todo（やること）スキーマ

```typescript
interface Todo {
  id: string;
  user_id: string;
  title: string;
  status: 'active' | 'completed' | 'deleted';
  due_date: Date | null;
  estimate_min: number | null;
  next_step: string | null;
  created_at: Date;
  updated_at: Date;
  last_action_at: Date;
  completed_at: Date | null;
  deleted_at: Date | null;
}
```

### 1.2 DailyFocus（3つだけ）スキーマ

```typescript
interface DailyFocus {
  id: string;
  user_id: string;
  date: Date; // YYYY-MM-DD
  todo_ids: [string, string, string];
  created_at: Date;
  updated_at: Date;
}
```

### 1.3 SortingCandidate（AI整理提案の候補）スキーマ

```typescript
interface SortingCandidate {
  id: string;
  user_id: string;
  original_text: string;
  kind: 'todo' | 'note';
  title: string;
  suggested_due_date: Date | null;
  status: 'pending' | 'applied' | 'discarded' | 'restored';
  created_at: Date;
  applied_at: Date | null;
}
```

### 1.4 Note（ノート）スキーマ

```typescript
interface Note {
  id: string;
  user_id: string;
  content: string;
  tagIds: string[]; // タグIDの配列（note_tags中間テーブルで管理）
  pinned: boolean;
  created_at: Date;
  updated_at: Date;
}

interface Tag {
  id: string;
  user_id: string;
  name: string;
  created_at: Date;
}
```

### 1.5 Archive（アーカイブ）スキーマ

```typescript
interface Archive {
  id: string;
  user_id: string;
  todo_id: string;
  title: string;
  status: 'completed' | 'deleted' | 'auto_archived';
  archived_at: Date;
}
```

## 2. LLM連携設計（詳細）

### 2.1 3つだけ選定プロンプト

```text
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
```

### 2.2 次の一手生成プロンプト

```text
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
```

### 2.3 AI整理提案プロンプト

```text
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
```

## 3. API設計（詳細）

### 3.1 レスポンス形式

**成功レスポンス**
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-01-12T10:00:00Z",
    "version": "1.0.0"
  }
}
```

**エラーレスポンス**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "入力値が不正です",
    "details": { ... }
  }
}
```

### 3.2 やること一覧取得

**Request**
```
GET /api/todos?status=active
```

**Response**
```json
{
  "success": true,
  "data": {
    "todos": [
      {
        "id": "todo-001",
        "title": "明後日の面接に備えて履歴書の更新",
        "status": "active",
        "due_date": "2026-01-14",
        "estimate_min": 30,
        "next_step": "Notionを開いて題名を書く",
        "last_action_at": "2026-01-12T08:00:00Z"
      }
    ]
  }
}
```

### 3.3 3つだけ再選定

**Request**
```
POST /api/daily-focus/regenerate
```

**Response**
```json
{
  "success": true,
  "data": {
    "daily_focus": {
      "id": "focus-001",
      "date": "2026-01-12",
      "todo_ids": ["todo-001", "todo-002", "todo-003"],
      "todos": [
        {
          "id": "todo-001",
          "title": "明後日の面接に備えて履歴書の更新",
          "next_step": "Notionを開いて題名を書く",
          "due_date": "2026-01-14"
        }
      ]
    }
  }
}
```

### 3.4 AI整理提案実行

**Request**
```
POST /api/memo/sort
Content-Type: application/json

{
  "content": "会社AのMTGの準備\n明後日の面接に備えて履歴書の更新\n豚角煮のレシピ https://..."
}
```

**Response**
```json
{
  "success": true,
  "data": {
    "candidates": [
      {
        "id": "cand-001",
        "original_text": "会社AのMTGの準備",
        "kind": "todo",
        "title": "会社AのMTGの準備",
        "suggested_due_date": null,
        "status": "pending"
      },
      {
        "id": "cand-002",
        "original_text": "明後日の面接に備えて履歴書の更新",
        "kind": "todo",
        "title": "面接に備えて履歴書の更新",
        "suggested_due_date": "2026-01-14",
        "status": "pending"
      },
      {
        "id": "cand-003",
        "original_text": "豚角煮のレシピ https://...",
        "kind": "note",
        "title": "豚角煮のレシピ",
        "suggested_due_date": null,
        "status": "pending"
      }
    ]
  }
}
```

### 3.5 次の一手生成

**Request**
```
POST /api/internal/generate-next-step
Content-Type: application/json

{
  "todo_id": "todo-001",
  "title": "明後日の面接に備えて履歴書の更新"
}
```

**Response**
```json
{
  "success": true,
  "data": {
    "next_step": "Notionを開いて「履歴書更新」のページを作成し、タイトルを入力する"
  }
}
```

## 4. 状態管理設計（詳細）

### 4.1 クライアント側状態管理（Zustand）

```typescript
interface AppState {
  // UI状態
  ui: {
    isLoading: boolean;
    activeTab: 'memo' | 'notes' | 'settings';
    memoTab: 'unsorted' | 'todo';
    deviceType: 'pc' | 'mobile';
    noteListVisible: boolean; // PC版ノート画面の左一覧表示
  };
  
  // 集中モード
  focus: {
    todoId: string | null;
    timerRunning: boolean;
  };
  
  // やること
  todos: {
    items: Todo[];
    isLoading: boolean;
  };
  
  // 3つだけ
  dailyFocus: {
    todoIds: string[];
    isLoading: boolean;
    lastUpdated: Date | null;
  };
  
  // 雑メモ
  memo: {
    content: string;
    candidates: SortingCandidate[];
    isProcessing: boolean;
  };
  
  // ノート
  notes: {
    items: Note[];
    selectedId: string | null;
    isLoading: boolean;
  };
  
  // カレンダー
  calendar: {
    events: CalendarEvent[];
    lastFetched: Date | null;
  };
  
  // プロファイル
  profile: {
    profileMemo: string;
    profileSummary: string;
  };
}
```

### 4.2 React Query キー設計

```typescript
const queryKeys = {
  todos: ['todos'] as const,
  todo: (id: string) => ['todos', id] as const,
  dailyFocus: ['daily-focus'] as const,
  memo: ['memo'] as const,
  notes: ['notes'] as const,
  note: (id: string) => ['notes', id] as const,
  calendar: ['calendar'] as const,
  profile: ['profile'] as const,
  archives: ['archives'] as const,
};
```

## 5. 完了/削除/自動アーカイブ設計（詳細）

### 5.0 完了/削除フローの不変条件

ドメインモデルの不変条件「status=completed/deletedならcompleted_at/deleted_atは必須」を満たすため、ステータス変更時に必ずタイムスタンプを設定する。

```typescript
// 完了処理（おしまい / 右スワイプ）
async function completeTodo(todoId: string): Promise<void> {
  const now = new Date();
  await db.todos.update({
    where: { id: todoId },
    data: {
      status: 'completed',
      completed_at: now,  // 必須で設定
      last_action_at: now,
      updated_at: now,
    },
  });
  
  // アーカイブ作成
  const todo = await db.todos.findUnique({ where: { id: todoId } });
  await db.archives.create({
    data: {
      user_id: todo.user_id,
      todo_id: todoId,
      title: todo.title,
      status: 'completed',
      archived_at: now,
    },
  });
}

// 削除処理（左スワイプ）
async function deleteTodo(todoId: string): Promise<void> {
  const now = new Date();
  await db.todos.update({
    where: { id: todoId },
    data: {
      status: 'deleted',
      deleted_at: now,  // 必須で設定
      last_action_at: now,
      updated_at: now,
    },
  });
  
  // アーカイブ作成
  const todo = await db.todos.findUnique({ where: { id: todoId } });
  await db.archives.create({
    data: {
      user_id: todo.user_id,
      todo_id: todoId,
      title: todo.title,
      status: 'deleted',
      archived_at: now,
    },
  });
}
```

### 5.1 自動アーカイブ判定ロジック

```typescript
async function checkAutoArchive(userId: string): Promise<void> {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  const staleTodos = await db.todos.findMany({
    where: {
      user_id: userId,
      status: 'active',
      last_action_at: { lt: sevenDaysAgo },
    },
  });
  
  for (const todo of staleTodos) {
    // ステータス更新
    await db.todos.update({
      where: { id: todo.id },
      data: {
        status: 'deleted',
        deleted_at: new Date(),
      },
    });
    
    // アーカイブ作成
    await db.archives.create({
      data: {
        user_id: userId,
        todo_id: todo.id,
        title: todo.title,
        status: 'auto_archived',
        archived_at: new Date(),
      },
    });
  }
}
```

### 5.2 アクション時のlast_action_at更新

```typescript
async function updateLastAction(todoId: string): Promise<void> {
  await db.todos.update({
    where: { id: todoId },
    data: {
      last_action_at: new Date(),
      updated_at: new Date(),
    },
  });
}

// 呼び出し箇所
// - 集中モード開始時
// - 「できた」選択時
// - 「おしまい」選択時
// - 「あとで」選択時
// - やること編集時
// - 3つだけへの選定時
```

## 6. インタラクション設計（詳細）

### 6.1 スワイプ操作

```typescript
interface SwipeConfig {
  threshold: 50; // px
  velocityThreshold: 0.3; // px/ms
  hapticFeedback: true;
}

// 集中モードでのスワイプ
const focusModeSwipe = {
  right: 'complete', // おしまい
  left: 'delete',    // 削除
};

// AI整理提案でのスワイプ
const sortingCandidateSwipe = {
  right: 'apply',    // やる / ノート行き
  left: 'discard',   // 捨てる
};
```

### 6.2 アニメーション

```css
/* カード完了時 */
@keyframes complete {
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.05); }
  100% { transform: scale(0.95); opacity: 0; }
}

/* スワイプ時 */
@keyframes swipeOut {
  0% { transform: translateX(0); opacity: 1; }
  100% { transform: translateX(100%); opacity: 0; }
}

/* 集中モード開始時 */
@keyframes focusEnter {
  0% { transform: scale(0.9); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
```

## 7. PWA実装詳細

### 7.1 Service Worker

```javascript
// sw.js
const CACHE_NAME = 'mitsdake-v1';
const urlsToCache = [
  '/',
  '/static/css/main.css',
  '/static/js/bundle.js',
  '/offline.html'
];

// インストール時にキャッシュ
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

// ネットワークファースト戦略
self.addEventListener('fetch', event => {
  if (event.request.url.includes('/api/')) {
    // APIリクエストはネットワーク優先
    event.respondWith(
      fetch(event.request)
        .catch(() => caches.match(event.request))
    );
  } else {
    // 静的アセットはキャッシュ優先
    event.respondWith(
      caches.match(event.request)
        .then(response => response || fetch(event.request))
    );
  }
});
```

### 7.2 Web App Manifest

```json
{
  "name": "MITSDAKE - やること推進ツール",
  "short_name": "MITSDAKE",
  "description": "タスクを管理しない、やること推進ツール",
  "start_url": "/",
  "display": "standalone",
  "theme_color": "#C4785C",
  "background_color": "#FAF8F5",
  "orientation": "portrait",
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}
```

## 8. テスト設計（詳細）

### 8.1 ユニットテスト例

```typescript
describe('Auto Archive Logic', () => {
  it('should archive todos inactive for 7+ days', async () => {
    const todo = await createTodo({
      title: 'Old task',
      last_action_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000), // 8日前
    });
    
    await checkAutoArchive(userId);
    
    const updated = await getTodo(todo.id);
    expect(updated.status).toBe('deleted');
    
    const archive = await getArchive(todo.id);
    expect(archive.status).toBe('auto_archived');
  });
  
  it('should not archive todos with recent action', async () => {
    const todo = await createTodo({
      title: 'Recent task',
      last_action_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // 3日前
    });
    
    await checkAutoArchive(userId);
    
    const updated = await getTodo(todo.id);
    expect(updated.status).toBe('active');
  });
});

describe('Due Date Recognition', () => {
  it('should recognize "明後日"', () => {
    const today = new Date('2026-01-12');
    const result = recognizeDueDate('明後日の面接', today);
    expect(result).toEqual(new Date('2026-01-14'));
  });
  
  it('should recognize "今度の土曜日"', () => {
    const today = new Date('2026-01-12'); // 月曜日
    const result = recognizeDueDate('今度の土曜日のイベント', today);
    expect(result).toEqual(new Date('2026-01-17')); // 次の土曜日
  });
  
  it('should return null for unrecognized dates', () => {
    const today = new Date('2026-01-12');
    const result = recognizeDueDate('豚角煮のレシピ', today);
    expect(result).toBeNull();
  });
});
```

### 8.2 E2Eテスト例

```typescript
// Playwright による E2E テスト
test('complete task workflow', async ({ page }) => {
  // 雑メモ入力
  await page.goto('/');
  await page.click('[data-testid="memo-tab"]');
  await page.fill('[data-testid="memo-textarea"]', '明後日の面接準備');
  
  // AI整理提案
  await page.click('[data-testid="sort-button"]');
  await page.waitForSelector('[data-testid="candidate-item"]');
  
  // やること化（右スワイプ）
  await page.locator('[data-testid="candidate-item"]').swipe({ direction: 'right' });
  
  // 3つだけ画面へ
  await page.click('[data-testid="logo"]');
  await page.waitForSelector('[data-testid="focus-card"]');
  
  // 集中モードへ
  await page.click('[data-testid="focus-button"]');
  await page.waitForSelector('[data-testid="focus-mode"]');
  
  // 「できた」→「おしまい」
  await page.click('[data-testid="done-button"]');
  await page.locator('[data-testid="focus-mode"]').swipe({ direction: 'right' });
  
  // アーカイブ確認
  await page.click('[data-testid="settings-tab"]');
  await page.click('[data-testid="archive-button"]');
  await expect(page.locator('[data-testid="archive-item"]')).toBeVisible();
});
```

## 9. データベース設計詳細

### 9.1 テーブル定義（SQL）

```sql
-- やこと
CREATE TABLE todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'deleted')),
  due_date DATE,
  estimate_min INTEGER,
  next_step TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_action_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_todos_user_status ON todos(user_id, status);
CREATE INDEX idx_todos_last_action ON todos(user_id, last_action_at);

-- 3つだけ
CREATE TABLE daily_focus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  todo_ids UUID[] NOT NULL CHECK (array_length(todo_ids, 1) = 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

-- ノート
CREATE TABLE notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- タグはnote_tags中間テーブルで管理

CREATE INDEX idx_notes_user ON notes(user_id);
CREATE INDEX idx_notes_pinned ON notes(user_id, pinned DESC, updated_at DESC);

-- アーカイブ
CREATE TABLE archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  todo_id UUID NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'deleted', 'auto_archived')),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_archives_user ON archives(user_id, archived_at DESC);

-- 雑メモ（未整理）
CREATE TABLE raw_memos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- AI整理提案の候補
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

-- タグ
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX idx_tags_user ON tags(user_id);

-- ノートとタグの中間テーブル
CREATE TABLE note_tags (
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);

-- ユーザープロファイル
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  profile_memo TEXT NOT NULL DEFAULT '',
  profile_summary TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 9.2 RLS（Row Level Security）ポリシー

```sql
-- todos テーブル
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own todos"
  ON todos FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own todos"
  ON todos FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own todos"
  ON todos FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own todos"
  ON todos FOR DELETE
  USING (auth.uid() = user_id);
```

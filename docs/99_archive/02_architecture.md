# 基本設計書
> **依存関係**: 要件定義書（`01_requirements.md`）

## このドキュメントに書くこと / 書かないこと
- 書くこと: アーカイブ時点の構成やアーキテクチャ案、データやロジックの骨子。
- 書かないこと: 現行採用済みの設計や最新の技術選定（更新後はdocs直下に反映し、ここは履歴のみ）。

要件レベルの話は重複を避け、構造・データ・ロジックに集中します。

## 1. システム構成

### 1.1 全体アーキテクチャ

#### フロントエンド
- PWA対応SPA（React/Next.js 想定だが詳細技術はここでは固定しない）
- モバイルファースト＋レスポンシブ

#### バックエンド
- REST or GraphQL API
- 認証（Google OAuth）
- データストア（ユーザー／タスク／インボックス／ナレッジ／スコア等）

#### 外部サービス
- Google Calendar API（読み取り専用）
- Google Gemini API（タスク評価の自動実行）

## 2. 画面設計（改善版）

### 2.1 画面数削減（8画面→4画面）

- **G-01**：ホーム画面（概況＋インボックス入力統合）
- **G-02**：処理画面（インボックス＋タスク一覧統合）  
- **G-03**：詳細画面（タスク/ナレッジ共通）
- **G-04**：設定画面（Googleカレンダー／Gemini API設定／手動評価実行）

### 2.2 ホーム画面（G-01）改善版

```
┌─────────────────────────────┐
│ MITSUDAKE        2025.12.01 │
│                             │
│ 💭 [今すぐメモ...........] 📎│ ← 常時表示
│                             │
│ 今日の3つ ────────────── │
│ ┌────────────────────────┐ │
│ │ □ X-mobile仕様書 🐸      │ │ ← ロングプレスで完了
│ │   90分 dislike:5          │ │
│ └────────────────────────┘ │
│                             │
│ 予定 ────────────────── │
│ 14:00 バンダイ定例          │
│                             │
│ [2分タスク:3] [インボックス:5]│ ← タブ切替
└─────────────────────────────┘
```

**特徴：**
- インボックス入力は常時表示
- タスクはインライン完了可能
- 2分タスクとインボックスはタブ切替
- Pull-to-Actionジェスチャー対応

### 2.3 タスク操作設計（インライン完了）

**ホーム画面でのタスクカード操作：**

```
        ↑ 上スワイプ
        詳細を開く（オプション）
         
← 左     [タスク]     右 →
 後で                 完了
         
        ↓ 下スワイプ
        2分タスク化
```

**ロングプレス完了：**
- 0.5秒：振動フィードバック
- 1.0秒：チェックマークアニメーション
- リリース：完了

**詳細画面（オプション）：**
- 必要時のみアクセス
- スコア表示
- 編集機能

### 2.4 インボックス処理設計（スワイプ処理）

**インボックスタブでのカード処理：**
- 右スワイプ → タスク化（自動設定）
- 左スワイプ → 削除（Undo可能）
- 下スワイプ → someday送り
- タップ → 詳細編集

**視覚効果：**
- 全項目が見える（残量確認）
- 処理済みはスライドアウト
- 完了時「✨スッキリ！」演出

## 3. データ設計

### 3.1 主なエンティティ

- User
- InboxItem
- Task
- TaskScore（LLM評価結果）
- KnowledgeItem（一次／二次）
- DailyOverview（今日の3つ）
- ScheduleEvent（カレンダー）
- ExportLog（任意）

### 3.2 エンティティ概要
#### User
- id
- google_account_id
- name
- settings（JSON）

#### InboxItem
- id, user_id
- text, url
- role_tags[], type_tag, time_tag
- created_at
- status（inbox / processed / deleted）
- auto_extracted（JSON） ← 自然言語解析結果
  - project
  - due_at
  - time_estimate_min

#### Task
- id, user_id
- title, detail
- project（bandai / x_mobile / seed / egos / private 等）
- category（core_work / admin / learning / life / hobby）
- time_tag（today / this_week / this_month / someday）
- status（planned / in_progress / done）
- due_at, created_at, time_estimate_min
- energy（high / medium / low）
- tags[]
- source_inbox_id
- completed_at

#### TaskScore（LLM評価結果）
- id
- user_id
- task_id
- is_two_minute（bool）
- impact_score（int, 1〜5）
- urgency_score（int, 1〜5）
- dislike_score（int, 1〜5）
- focus_needed（"high" | "medium" | "low"）
- priority_score（int）
- evaluated_at（評価日時）

※ Task と TaskScore は 1:1 を想定（後から再評価する場合は上書き or 履歴を別テーブルに）。

#### DailyOverview
- id, user_id
- date
- task_ids[3]（今日の3つに選ばれたタスクID）
- summary_message
- created_at, updated_at

#### ScheduleEvent / KnowledgeItem
前回設計と同様の粒度で定義（ここでは割愛）

## 4. LLM連携フォーマット設計

### 4.1 tasks.jsonl（エクスポート）

- **対象**：Task テーブルのうち status = planned のレコード
- **形式**：JSON Lines（1行 = 1タスク）

**1行の構造（例）：**

{
  "id": "t_001",
  "title": "STキックオフMTGの準備",
  "detail": "X-mobile向けのSTキックオフMTG。アジェンダと想定Q&Aを整理する。",
  "project": "x_mobile",
  "category": "core_work",
  "time_tag": "today",
  "status": "planned",
  "due_at": "2025-12-01T06:00:00Z",
  "created_at": "2025-11-28T03:00:00Z",
  "time_estimate_min": 90,
  "energy": "high",
  "tags": ["meeting","prep"],
  "source": "inbox_901"
}

### 4.2 tasks_with_scores JSON（インポート）

**LLMから返ってくるJSONオブジェクトの構造：**

{
  "tasks_with_scores": [
    {
      "id": "t_001",
      "is_two_minute": false,
      "impact_score": 5,
      "urgency_score": 4,
      "dislike_score": 5,
      "focus_needed": "high",
      "priority_score": 20
    },
    {
      "id": "t_002",
      "is_two_minute": false,
      "impact_score": 4,
      "urgency_score": 3,
      "dislike_score": 3,
      "focus_needed": "high",
      "priority_score": 17
    }
  ]
}


**インポート処理：**
1. id で Task を特定
2. TaskScore を新規作成 or 上書き
3. evaluated_at に現在時刻を記録

## 5. ロジック設計

### 5.0 自然言語解析ロジック

**入力テキストからの自動抽出：**
```javascript
function parseNaturalLanguage(text) {
  const patterns = {
    due: /(明日|今週|来週|今月)まで/,
    time: /(\d+)分|(\d+)h|(\d+)時間/,
    project: /(バンダイ|X-mobile|SeeD|EGOS)/i
  };
  
  return {
    due_at: extractDate(text, patterns.due),
    time_estimate_min: extractTime(text, patterns.time),
    project: extractProject(text, patterns.project)
  };
}
```

**時間帯によるSmart Defaults：**
```javascript
function getSmartDefaults(hour) {
  if (hour >= 6 && hour < 9) {
    return { time_tag: 'today', category: 'core_work' };
  } else if (hour >= 18) {
    return { time_tag: 'tomorrow', category: 'life' };
  }
  return { time_tag: 'today', category: lastUsedCategory };
}
```
### 5.1 「今日最初にやる3つ」の選定ロジック（システム側）

#### 前提
- Task と TaskScore が結合できる状態になっていること。

#### 対象タスク条件
- Task.status = "planned"
- Task.time_tag in ("today", "this_week")
- TaskScore.is_two_minute = false

#### 手順（疑似アルゴリズム）

1. **対象タスク集合 S を取得**

2. **slot1（カエル枠）の選定**
   - S1 = { t in S | TaskScore.dislike_score >= 4 }
   - if S1 が非空なら、slot1_task = argmax( t in S1 ) TaskScore.priority_score
   - else slot1_task = argmax( t in S ) TaskScore.priority_score
   - 残り集合 S' = S - {slot1_task}

3. **slot2（仕事フォーカス枠）の選定**
   - S2 = { t in S' | Task.category = "core_work" }
   - if S2 が非空なら slot2_task = argmax( t in S2 ) TaskScore.priority_score
   - else slot2_task = argmax( t in S' ) TaskScore.priority_score
   - 残り集合 S'' = S' - {slot2_task}

4. **slot3（チャレンジ／ライフ枠）の選定**
   - S3 = { t in S'' | Task.category in ("learning","life") }
   - if S3 が非空なら slot3_task = argmax( t in S3 ) TaskScore.priority_score
   - else slot3_task = argmax( t in S'' ) TaskScore.priority_score

5. **DailyOverview の更新**
   - DailyOverview.date = 今日 のレコードを作成／更新
   - task_ids = [slot1_task.id, slot2_task.id, slot3_task.id] を保存

**重要な方針：**
- このロジックはバックエンド側に実装
- LLMの中では一切選定しない
- 選定ルールの変更はコード修正のみで完結

### 5.2 2分タスクリスト

#### 対象
- Task.status = "planned"
- TaskScore.is_two_minute = true

#### ソート
- TaskScore.priority_score 降順
- 上位 N 件（例：10件）を「2分タスク」一覧として表示

## 6. 外部連携設計

### 6.1 Googleカレンダー

#### 認証
- OAuth 2.0
- 設定画面で取得対象カレンダーと役割タグを紐付け

#### 概況画面表示時の処理
1. 対象日（today）の予定を全カレンダーから取得／キャッシュ
2. ScheduleEvent として保存（またはメモリキャッシュ）

### 6.2 Gemini APIタスク評価（自動実行フロー）

1. 毎朝6:00にバッチ処理が自動起動
2. システムが Task テーブルから status = "planned" のタスクを抽出
3. タスクリストをGemini API (gemini-1.5-flash推奨) に送信
4. プロンプトテンプレートに基づいて評価を実行
5. Gemini APIから評価結果を受信し、TaskScore テーブルに保存
6. 「今日の3つ」選定ロジックを自動実行
7. ユーザーが概況画面を開くと、最新の「今日の3つ」が表示される
8. オプション：プッシュ通知でユーザーにお知らせ

### 6.3 手動評価実行

1. 設定画面から「今すぐ評価」ボタンを押下
2. 上記の自動実行フローと同じ処理を即座に実行
3. 評価完了後、画面に完了メッセージを表示

### 6.4 エラーハンドリング

#### Gemini API呼び出し失敗時
- 前回の評価スコアを維持
- エラーログを記録
- ユーザーに再試行を促す通知

#### APIクォータ超過時
- 翌日まで自動評価を停止
- 手動でのエクスポート/インポート機能へ誘導

## 7. インタラクション設計

### 7.1 ジェスチャー定義

**スワイプ：**
- 闾値: 50px
- 速度: 300ms以内
- フィードバック: 軽い振動

**ロングプレス：**
- 闾値: 500ms
- 段階: 500ms(振動) → 1000ms(完了)

**Pull-to-Action：**
- 50px: リロード
- 100px: インボックス入力
- 150px: Gemini再評価

### 7.2 アニメーション

**完了演出：**
```css
@keyframes complete {
  0% { transform: scale(1); }
  50% { transform: scale(1.2); }
  100% { transform: scale(0); opacity: 0; }
}
```

## 8. API設計

### 8.1 RESTful API エンドポイント

**認証関連**
- `POST /api/auth/google` - Google OAuth認証
- `POST /api/auth/refresh` - トークンリフレッシュ
- `POST /api/auth/logout` - ログアウト

**インボックス関連**
- `GET /api/inbox` - インボックス一覧取得
- `POST /api/inbox` - インボックスアイテム追加
- `PUT /api/inbox/:id` - インボックスアイテム更新
- `DELETE /api/inbox/:id` - インボックスアイテム削除
- `POST /api/inbox/:id/process` - タスク化/ナレッジ化処理

**タスク関連**
- `GET /api/tasks` - タスク一覧取得
- `GET /api/tasks/:id` - タスク詳細取得
- `POST /api/tasks` - タスク作成
- `PUT /api/tasks/:id` - タスク更新
- `DELETE /api/tasks/:id` - タスク削除
- `POST /api/tasks/:id/complete` - タスク完了
- `POST /api/tasks/evaluate` - Gemini API評価実行（手動）

**今日の3つ関連**
- `GET /api/daily-overview` - 今日の3つ取得
- `POST /api/daily-overview/regenerate` - 今日の3つ再生成

**ナレッジ関連**
- `GET /api/knowledge` - ナレッジ一覧取得
- `POST /api/knowledge` - ナレッジ作成
- `PUT /api/knowledge/:id` - ナレッジ更新
- `DELETE /api/knowledge/:id` - ナレッジ削除

**カレンダー関連**
- `GET /api/calendar/events` - カレンダーイベント取得
- `POST /api/calendar/sync` - カレンダー同期

**エクスポート/インポート**
- `GET /api/export/tasks` - タスクエクスポート（JSONL）
- `POST /api/import/scores` - スコアインポート

### 8.2 レスポンス形式

**成功レスポンス**
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2025-12-01T06:00:00Z",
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

## 9. 状態管理設計

### 9.1 クライアント側状態管理

**グローバル状態（Redux/Zustand想定）**
```typescript
interface AppState {
  // 認証
  auth: {
    user: User | null;
    isAuthenticated: boolean;
    token: string | null;
  };
  
  // UI状態
  ui: {
    isLoading: boolean;
    activeTab: 'today' | 'two_minute' | 'inbox';
    inputMode: 'text' | 'voice';
    theme: 'light' | 'dark';
  };
  
  // データ
  inbox: {
    items: InboxItem[];
    isProcessing: boolean;
  };
  
  tasks: {
    items: Task[];
    scores: Map<string, TaskScore>;
    todaysMITs: string[]; // Task IDs
    lastEvaluated: Date | null;
  };
  
  calendar: {
    events: ScheduleEvent[];
    syncStatus: 'idle' | 'syncing' | 'error';
  };
}
```

### 9.2 ローカルストレージ活用

```typescript
// オフライン対応のためのキャッシュ戦略
const cacheStrategy = {
  // 永続化するデータ
  persist: ['auth.token', 'ui.theme', 'tasks.scores'],
  
  // セッション限定
  session: ['ui.activeTab', 'inbox.items'],
  
  // キャッシュ期限
  ttl: {
    'calendar.events': 3600, // 1時間
    'tasks.scores': 86400,   // 24時間
  }
};
```

## 10. パフォーマンス最適化

### 10.1 レンダリング最適化

```typescript
// 仮想スクロール実装
const VirtualTaskList = () => {
  return (
    <VirtualList
      height={600}
      itemCount={tasks.length}
      itemSize={80}
      renderItem={({ index, style }) => (
        <TaskCard key={tasks[index].id} task={tasks[index]} style={style} />
      )}
    />
  );
};

// メモ化による再レンダリング防止
const TaskCard = React.memo(({ task, onComplete }) => {
  // レンダリングロジック
}, (prevProps, nextProps) => {
  return prevProps.task.id === nextProps.task.id &&
         prevProps.task.status === nextProps.task.status;
});
```

### 10.2 データ取得最適化

```typescript
// SWR/React Query による自動キャッシュ
const useTasks = () => {
  return useSWR('/api/tasks', fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    dedupingInterval: 60000, // 1分間は重複リクエストしない
  });
};

// 楽観的UI更新
const completeTask = async (taskId: string) => {
  // 即座にUIを更新
  mutate('/api/tasks', (tasks: Task[]) => 
    tasks.map(t => t.id === taskId ? { ...t, status: 'done' } : t),
    false
  );
  
  // バックグラウンドでAPI実行
  await api.completeTask(taskId);
  
  // 最新データで同期
  mutate('/api/tasks');
};
```

## 11. エラーハンドリング設計

### 11.1 エラー分類と対応

```typescript
enum ErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  AUTH_ERROR = 'AUTH_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
  SERVER_ERROR = 'SERVER_ERROR',
}

const errorHandlers: Record<ErrorType, (error: AppError) => void> = {
  [ErrorType.NETWORK_ERROR]: (error) => {
    // オフラインモードに切り替え
    enableOfflineMode();
    showToast('オフラインモードで動作中', 'info');
  },
  
  [ErrorType.AUTH_ERROR]: (error) => {
    // 再認証を促す
    redirectToLogin();
  },
  
  [ErrorType.QUOTA_EXCEEDED]: (error) => {
    // Gemini API制限の場合
    showToast('API制限に達しました。手動評価をご利用ください', 'warning');
    enableManualEvaluation();
  },
};
```

### 11.2 リトライ戦略

```typescript
const retryWithExponentialBackoff = async (
  fn: () => Promise<any>,
  maxRetries = 3
) => {
  let lastError;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const delay = Math.min(1000 * Math.pow(2, i), 10000);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
};
```

## 12. PWA実装詳細

### 12.1 Service Worker

```javascript
// sw.js
const CACHE_NAME = 'mitsudake-v1';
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

### 12.2 Web App Manifest

```json
{
  "name": "MITSUDAKE - GTDタスク管理",
  "short_name": "MITSUDAKE",
  "description": "AIが優先順位を決めるGTDタスク管理アプリ",
  "start_url": "/",
  "display": "standalone",
  "theme_color": "#4A90E2",
  "background_color": "#ffffff",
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
  ],
  "shortcuts": [
    {
      "name": "インボックス追加",
      "url": "/?action=add_inbox",
      "icons": [{ "src": "/icons/add.png", "sizes": "96x96" }]
    },
    {
      "name": "今日の3つ",
      "url": "/?view=today",
      "icons": [{ "src": "/icons/today.png", "sizes": "96x96" }]
    }
  ]
}
```

## 13. セキュリティ設計

### 13.1 認証・認可

```typescript
// JWT検証ミドルウェア
const verifyToken = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid token' });
  }
};

// レート制限
const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分
  max: 100, // 最大100リクエスト
  message: 'Too many requests',
  standardHeaders: true,
  legacyHeaders: false,
});
```

### 13.2 データ保護

```typescript
// 暗号化設定
const encryptionConfig = {
  algorithm: 'aes-256-gcm',
  saltLength: 32,
  tagLength: 16,
  iterations: 100000,
};

// 個人情報の暗号化
const encryptPII = (data: string): EncryptedData => {
  const salt = crypto.randomBytes(encryptionConfig.saltLength);
  const key = crypto.pbkdf2Sync(
    process.env.ENCRYPTION_KEY,
    salt,
    encryptionConfig.iterations,
    32,
    'sha256'
  );
  
  const cipher = crypto.createCipheriv(
    encryptionConfig.algorithm,
    key,
    salt.slice(0, 16)
  );
  
  let encrypted = cipher.update(data, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  return {
    encrypted,
    salt: salt.toString('hex'),
    tag: cipher.getAuthTag().toString('hex'),
  };
};
```

## 14. デプロイメント設計

### 14.1 インフラ構成

```yaml
# docker-compose.yml
version: '3.8'
services:
  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    environment:
      - REACT_APP_API_URL=http://backend:8080
    depends_on:
      - backend
  
  backend:
    build: ./backend
    ports:
      - "8080:8080"
    environment:
      - DATABASE_URL=postgresql://user:pass@db:5432/mitsudake
      - GEMINI_API_KEY=${GEMINI_API_KEY}
      - JWT_SECRET=${JWT_SECRET}
    depends_on:
      - db
      - redis
  
  db:
    image: postgres:15
    environment:
      - POSTGRES_DB=mitsudake
      - POSTGRES_USER=user
      - POSTGRES_PASSWORD=pass
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7
    ports:
      - "6379:6379"

volumes:
  postgres_data:
```

### 14.2 CI/CD パイプライン

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm ci
      - run: npm test
      - run: npm run lint
  
  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build and Deploy
        run: |
          docker build -t mitsudake:${{ github.sha }} .
          docker push registry.example.com/mitsudake:${{ github.sha }}
          kubectl set image deployment/mitsudake app=registry.example.com/mitsudake:${{ github.sha }}
```

## 15. テスト戦略

### 15.1 ユニットテスト

```typescript
// タスク優先度計算のテスト
describe('TaskPriorityCalculator', () => {
  it('should prioritize high dislike score tasks for frog slot', () => {
    const tasks = [
      { id: 't1', dislike_score: 5, priority_score: 15 },
      { id: 't2', dislike_score: 2, priority_score: 20 },
    ];
    
    const result = selectTodaysMITs(tasks);
    expect(result[0]).toBe('t1'); // カエル枠
  });
  
  it('should handle empty task list gracefully', () => {
    const result = selectTodaysMITs([]);
    expect(result).toEqual([]);
  });
});
```

### 15.2 E2Eテスト

```typescript
// Playwright による E2E テスト
test('complete task workflow', async ({ page }) => {
  // インボックス追加
  await page.goto('/');
  await page.fill('[placeholder="今すぐメモ..."]', 'テストタスク');
  await page.press('[placeholder="今すぐメモ..."]', 'Enter');
  
  // インボックス処理
  await page.click('[data-testid="inbox-tab"]');
  await page.locator('[data-testid="inbox-item"]').swipe({ direction: 'right' });
  
  // タスク完了
  await page.click('[data-testid="today-tab"]');
  await page.locator('[data-testid="task-card"]').press('Space', { delay: 1000 });
  
  // 完了確認
  await expect(page.locator('[data-testid="completed-count"]')).toHaveText('1');
});
```

## 16. 監視・ログ設計

### 16.1 アプリケーションログ

```typescript
// ログレベル定義
enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3,
}

// 構造化ログ
const logger = {
  error: (message: string, context?: any) => {
    console.error(JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      message,
      context,
      stack: new Error().stack,
    }));
  },
  
  info: (event: string, properties?: any) => {
    console.log(JSON.stringify({
      level: 'INFO',
      timestamp: new Date().toISOString(),
      event,
      properties,
    }));
  },
};
```

### 16.2 メトリクス収集

```typescript
// パフォーマンスメトリクス
const metrics = {
  // API応答時間
  apiResponseTime: new Histogram({
    name: 'api_response_time',
    help: 'API response time in milliseconds',
    labelNames: ['endpoint', 'method'],
  }),
  
  // タスク完了数
  taskCompletions: new Counter({
    name: 'task_completions_total',
    help: 'Total number of completed tasks',
    labelNames: ['category', 'project'],
  }),
  
  // Gemini API使用量
  geminiApiCalls: new Counter({
    name: 'gemini_api_calls_total',
    help: 'Total Gemini API calls',
    labelNames: ['type', 'status'],
  }),
};
```

## 17. データベース設計詳細

### 17.1 インデックス設計

```sql
-- パフォーマンス最適化のためのインデックス
CREATE INDEX idx_tasks_user_status ON tasks(user_id, status);
CREATE INDEX idx_tasks_time_tag ON tasks(time_tag) WHERE status = 'planned';
CREATE INDEX idx_inbox_user_created ON inbox_items(user_id, created_at DESC);
CREATE INDEX idx_scores_task_evaluated ON task_scores(task_id, evaluated_at DESC);
```

### 17.2 マイグレーション戦略

```typescript
// Knex.js マイグレーション例
exports.up = function(knex) {
  return knex.schema
    .createTable('tasks', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable();
      table.string('title', 255).notNullable();
      table.text('detail');
      table.enum('status', ['planned', 'in_progress', 'done']).defaultTo('planned');
      table.timestamps(true, true);
      
      table.foreign('user_id').references('users.id').onDelete('CASCADE');
    });
};

exports.down = function(knex) {
  return knex.schema.dropTable('tasks');
};
```

## 18. 総括

本基本設計書では、MITSUDAKEシステムの技術的な実装詳細を包括的に定義しました。

**設計の核心：**
- 心理的壁を最小化するUI/UX（3秒保存、5秒処理、1秒完了）
- Gemini APIによる自動評価で判断疲れを解消
- PWA技術によるネイティブアプリ同等の体験
- 堅牢なエラーハンドリングとオフライン対応

**次のステップ：**
1. プロトタイプ実装（2週間）
2. ユーザビリティテスト（1週間）
3. フィードバック反映と改善（1週間）
4. 本番環境構築とデプロイ（1週間）

この設計に基づいて実装を進めることで、「思いついたことを気軽に記録し、AIが最適な順番を提案する」という価値を実現できます。
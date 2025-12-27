---
role: design
status: active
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

## 4. LLM連携フォーマット設計（詳細）

### 4.1 tasks.jsonl（エクスポート）例

```json
{
  "id": "t_001",
  "title": "STキックオフMTGの準備",
  "detail": "X-mobile向けのSTキックオフMTG。アジェンダと想定Q&Aを整理する。",
  "project": "x_mobile",
  "category": "core_work",
  "time_tag": "today",
  "status": "active",
  "due_at": "2025-12-01T06:00:00Z",
  "created_at": "2025-11-28T03:00:00Z",
  "time_estimate_min": 90,
  "energy": "high",
  "tags": ["meeting","prep"],
  "source": "inbox_901"
}
```

### 4.2 tasks_with_scores JSON（インポート）例

```json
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
```

## 5. ロジック設計（詳細）

### 5.0 自然言語解析ロジック（実装例）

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

```javascript
function getSmartDefaults(hour) {
  if (hour >= 6 && hour < 9) {
    return { time_tag: 'today', category: 'core_work' };
  } else if (hour >= 18) {
    return { time_tag: 'this_week', category: 'life' };
  }
  return { time_tag: 'today', category: lastUsedCategory };
}
```

## 7. インタラクション設計（詳細）

### 7.2 アニメーション

```css
@keyframes complete {
  0% { transform: scale(1); }
  50% { transform: scale(1.2); }
  100% { transform: scale(0); opacity: 0; }
}
```

## 8. API設計（詳細）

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

## 9. 状態管理設計（詳細）

### 9.1 クライアント側状態管理（例）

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

### 9.2 ローカルストレージ活用（例）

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

## 10. パフォーマンス最適化（詳細）

### 10.1 レンダリング最適化（例）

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

### 10.2 データ取得最適化（例）

```typescript
// React Query による自動キャッシュ
const useTasks = () => {
  return useQuery({
    queryKey: ['tasks'],
    queryFn: fetcher,
    staleTime: 60000, // 1分間は再取得しない
    refetchOnWindowFocus: false,
  });
};

// 楽観的UI更新
const completeTask = async (taskId: string) => {
  const queryClient = useQueryClient();
  queryClient.setQueryData<Task[]>(['tasks'], (tasks = []) =>
    tasks.map(t => t.id === taskId ? { ...t, status: 'done' } : t)
  );

  // バックグラウンドでAPI実行
  await api.completeTask(taskId);

  // 最新データで同期
  await queryClient.invalidateQueries({ queryKey: ['tasks'] });
};
```

## 11. エラーハンドリング設計（詳細）

### 11.1 エラー分類と対応（例）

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

### 11.2 リトライ戦略（例）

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

## 13. セキュリティ設計（詳細）

### 13.1 認証・認可（例）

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

### 13.2 データ保護（例）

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

## 14. デプロイメント設計（詳細）

### 14.1 インフラ構成（例）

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

### 14.2 CI/CD パイプライン（例）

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
          node-version: '22.21.1'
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

## 15. テスト戦略（詳細）

### 15.1 ユニットテスト（例）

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

### 15.2 E2Eテスト（例）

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

## 16. 監視・ログ設計（詳細）

### 16.1 アプリケーションログ（例）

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

### 16.2 メトリクス収集（例）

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

### 17.1 インデックス設計（例）

```sql
-- パフォーマンス最適化のためのインデックス
CREATE INDEX idx_tasks_user_status ON tasks(user_id, status);
CREATE INDEX idx_tasks_time_tag ON tasks(time_tag) WHERE status IN ('active', 'waiting', 'someday');
CREATE INDEX idx_inbox_user_created ON inbox_items(user_id, created_at DESC);
CREATE INDEX idx_scores_task_evaluated ON task_scores(task_id, evaluated_at DESC);
```

### 17.2 マイグレーション戦略（例）

```typescript
// Knex.js マイグレーション例
exports.up = function(knex) {
  return knex.schema
    .createTable('tasks', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable();
      table.string('title', 255).notNullable();
      table.text('detail');
      table.enum('status', ['active', 'waiting', 'someday', 'done']).defaultTo('active');
      table.timestamps(true, true);
      
      table.foreign('user_id').references('users.id').onDelete('CASCADE');
    });
};

exports.down = function(knex) {
  return knex.schema.dropTable('tasks');
};
```

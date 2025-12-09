# Gemini API連携仕様書
> **依存関係**: 要件定義書（`01_requirements.md`）、基本設計書（`02_architecture.md`）

## このドキュメントに書くこと / 書かないこと
- 書くこと: 旧版のGemini API連携案、試行時の前提や制約、検証結果の記録。
- 書かないこと: 現行のAPI契約や最新のエラーハンドリング方針（06_api_contracts等へ記載）。

## 1. API基本設定

### 1.1 利用するモデル
- **推奨モデル**: gemini-1.5-flash
- **理由**: 高速・低コスト・日本語対応良好
- **代替モデル**: gemini-1.5-pro（より高精度が必要な場合）

### 1.2 認証設定
```javascript
// 環境変数で管理
GEMINI_API_KEY=your-api-key-here
GEMINI_API_ENDPOINT=https://generativelanguage.googleapis.com/v1beta
```

## 2. API呼び出し実装

### 2.1 タスク評価リクエスト
```typescript
interface TaskEvaluationRequest {
  tasks: Task[];
  evaluationDate: string;
  userContext?: {
    recentCompletionRate?: number;
    preferredCategories?: string[];
  };
}

async function evaluateTasks(request: TaskEvaluationRequest): Promise<TaskScores> {
  const prompt = buildEvaluationPrompt(request.tasks);
  
  const response = await fetch(`${GEMINI_API_ENDPOINT}/models/gemini-1.5-flash:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: prompt
        }]
      }],
      generationConfig: {
        temperature: 0.3,  // 低めの温度で一貫性のある評価
        maxOutputTokens: 4096,
        responseMimeType: "application/json"  // JSON形式での応答を指定
      }
    })
  });
  
  return parseGeminiResponse(response);
}
```

### 2.2 プロンプト生成関数
```typescript
function buildEvaluationPrompt(tasks: Task[]): string {
  const tasksJson = tasks.map(task => ({
    id: task.id,
    title: task.title,
    detail: task.detail,
    project: task.project,
    category: task.category,
    time_tag: task.time_tag,
    due_at: task.due_at,
    time_estimate_min: task.time_estimate_min,
    energy: task.energy,
    tags: task.tags
  }));

  return `
あなたは「タスク評価エンジン」です。
以下のタスク一覧を評価し、各タスクについて指定された属性をJSON形式で返してください。

# 評価対象タスク
${JSON.stringify(tasksJson, null, 2)}

# 評価項目
各タスクについて以下を判定してください：
- is_two_minute: 2分ルールで即終わりそうか (true/false)
- impact_score: 成果へのインパクト (1〜5, 5が最大)
- urgency_score: 緊急度 (1〜5)
- dislike_score: ユーザーが「やりたくなさそう」度合い (1〜5)
- focus_needed: 集中度 ("high" | "medium" | "low")
- priority_score: 総合スコア (impact * 2 + urgency + focus_weight + dislike_bonus)

# 出力形式
以下の形式の有効なJSONのみを返してください。説明文は不要です。

{
  "evaluated_at": "2025-11-30T06:00:00Z",
  "tasks_with_scores": [
    {
      "id": "タスクID",
      "is_two_minute": false,
      "impact_score": 5,
      "urgency_score": 4,
      "dislike_score": 5,
      "focus_needed": "high",
      "priority_score": 20
    }
  ]
}
`;
}
```

## 3. バッチ処理実装

### 3.1 定期実行スケジューラ
```typescript
// Cloud Scheduler / cron job / Node.js scheduler等で実装
import { CronJob } from 'cron';

const dailyEvaluationJob = new CronJob(
  '0 6 * * *', // 毎朝6:00
  async () => {
    console.log('Starting daily task evaluation...');
    try {
      await runDailyTaskEvaluation();
      await selectDailyMITs();
      await sendNotifications();
    } catch (error) {
      console.error('Daily evaluation failed:', error);
      await notifyAdminError(error);
    }
  },
  null,
  true,
  'Asia/Tokyo'
);
```

### 3.2 評価処理フロー
```typescript
async function runDailyTaskEvaluation(): Promise<void> {
  // 1. 未完了タスク取得
  const tasks = await Task.findAll({
    where: { 
      status: 'planned',
      user_id: currentUserId 
    }
  });

  // 2. タスクが多い場合はバッチ分割（Geminiのトークン制限対策）
  const BATCH_SIZE = 50;
  const batches = [];
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    batches.push(tasks.slice(i, i + BATCH_SIZE));
  }

  // 3. 各バッチを順次処理
  const allScores = [];
  for (const batch of batches) {
    const scores = await evaluateTasks({ 
      tasks: batch, 
      evaluationDate: new Date().toISOString() 
    });
    allScores.push(...scores.tasks_with_scores);
    
    // レート制限対策
    await sleep(1000);
  }

  // 4. TaskScoreテーブルに保存
  await saveTaskScores(allScores);
}
```

## 4. エラーハンドリング

### 4.1 リトライ戦略
```typescript
async function evaluateTasksWithRetry(
  request: TaskEvaluationRequest,
  maxRetries = 3
): Promise<TaskScores> {
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await evaluateTasks(request);
    } catch (error) {
      lastError = error;
      console.error(`Attempt ${attempt} failed:`, error);
      
      if (attempt < maxRetries) {
        // 指数バックオフ
        const waitTime = Math.pow(2, attempt) * 1000;
        await sleep(waitTime);
      }
    }
  }
  
  throw new Error(`Failed after ${maxRetries} attempts: ${lastError}`);
}
```

### 4.2 フォールバック処理
```typescript
async function getTaskScoresWithFallback(taskId: string): Promise<TaskScore> {
  // 1. 最新のスコアを取得
  let score = await TaskScore.findOne({
    where: { task_id: taskId },
    order: [['evaluated_at', 'DESC']]
  });
  
  // 2. スコアが古い場合は再評価を試みる
  const ONE_DAY = 24 * 60 * 60 * 1000;
  if (!score || Date.now() - score.evaluated_at > ONE_DAY) {
    try {
      const task = await Task.findByPk(taskId);
      const newScores = await evaluateTasksWithRetry({ tasks: [task] });
      score = await saveTaskScore(newScores.tasks_with_scores[0]);
    } catch (error) {
      console.error('Failed to re-evaluate task:', error);
      // 古いスコアがあればそれを使用
      if (score) {
        console.warn('Using outdated score for task:', taskId);
      } else {
        // デフォルトスコアを生成
        score = generateDefaultScore(taskId);
      }
    }
  }
  
  return score;
}
```

## 5. コスト管理

### 5.1 使用量予測
```
想定タスク数: 100件/日
1リクエストあたりトークン数:
- 入力: 約3,000トークン
- 出力: 約1,000トークン
月間トークン数: 4,000 × 30 = 120,000トークン
月額コスト（gemini-1.5-flash）: 約$0.15
```

### 5.2 コスト最適化策
- 変更のないタスクはキャッシュ利用
- 優先度の低いタスク（someday等）は週1回の評価
- タスクのハッシュ値で変更検知

## 6. セキュリティ考慮事項

### 6.1 APIキー管理
- 環境変数で管理（コードにハードコーディングしない）
- サーバーサイドのみでAPIキーを使用
- 定期的なキーローテーション

### 6.2 データプライバシー
- タスクの詳細情報は最小限に
- 個人を特定できる情報はマスキング
- Gemini APIのデータ利用ポリシーを確認

## 7. モニタリング

### 7.1 メトリクス収集
```typescript
interface EvaluationMetrics {
  date: Date;
  totalTasks: number;
  apiCallCount: number;
  totalTokensUsed: number;
  averageLatency: number;
  errorCount: number;
  successRate: number;
}

async function logEvaluationMetrics(metrics: EvaluationMetrics): Promise<void> {
  await MetricsLog.create(metrics);
  
  // 異常値の検知
  if (metrics.successRate < 0.95) {
    await notifyAdmin('Low success rate detected');
  }
}
```

### 7.2 アラート設定
- API呼び出し失敗率 > 5%
- レスポンスタイム > 5秒
- 日次評価の未実行
- APIクォータ使用率 > 80%
# Gemini API コスト試算書
> **依存関係**: 要件定義書（`01_requirements.md`）、Gemini API連携仕様書（`03_gemini_api_integration.md`）

## このドキュメントに書くこと / 書かないこと
- 書くこと: 過去に行ったGemini利用のコスト試算、前提となるトラフィックやモデル選択の仮定。
- 書かないこと: 最新の料金や採用決定（現行の試算はdocs直下にまとめる）。

## 1. トークン数の現実的な見積もり

### 1.1 入力トークン（リクエスト）の構成

#### 基本プロンプト
- 評価指示文: 約500トークン
- 評価基準説明: 約800トークン

#### ユーザーコンテキスト（成長する要素）
- ユーザー基礎情報: 約1,000トークン
- プロジェクト詳細（5プロジェクト）: 約2,000トークン
- 過去の完了傾向・パターン: 約500トークン

#### タスクデータ（1タスクあたり）
```json
{
  "id": "t_001",
  "title": "X-mobile向けSTキックオフMTG準備と想定Q&A作成",
  "detail": "セキュリティトークンプラットフォームのキックオフミーティング。技術仕様の説明、金融庁対応状況の共有、今後のロードマップについて。想定される質問への回答準備も必要。前回のMTGで指摘された課題への対応状況も含める。",
  "project": "x_mobile",
  "category": "core_work",
  "time_tag": "today",
  "due_at": "2025-12-01T06:00:00Z",
  "created_at": "2025-11-28T03:00:00Z",
  "time_estimate_min": 90,
  "energy": "high",
  "tags": ["meeting", "prep", "security_token", "fintech"],
  "related_knowledge": ["前回MTG議事録", "金融庁ガイドライン"],
  "previous_attempts": 2,
  "completion_history": "前回は2時間かかった"
}
```
- 平均: 約150トークン/タスク

#### 現実的なタスク数
- 初期（3ヶ月目）: 50タスク/日
- 成熟期（6ヶ月目）: 100タスク/日
- 最大期（1年後）: 150タスク/日

### 1.2 入力トークン総計

#### 3ヶ月目（50タスク）
- 基本: 1,300トークン
- コンテキスト: 3,500トークン
- タスク: 50 × 150 = 7,500トークン
- **合計: 12,300トークン/リクエスト**

#### 6ヶ月目（100タスク）
- 基本: 1,300トークン
- コンテキスト: 4,500トークン（履歴増加）
- タスク: 100 × 150 = 15,000トークン
- **合計: 20,800トークン/リクエスト**

#### 1年後（150タスク）
- 基本: 1,300トークン
- コンテキスト: 6,000トークン（さらに履歴増加）
- タスク: 150 × 150 = 22,500トークン
- **合計: 29,800トークン/リクエスト**

### 1.3 出力トークン

タスクごとに約50トークンの評価結果：
- 50タスク: 2,500トークン
- 100タスク: 5,000トークン
- 150タスク: 7,500トークン

## 2. Gemini 1.5 Flash 料金計算

### 料金体系（2024年11月時点）
- 入力: $0.075 / 1M トークン（128K以下）
- 入力: $0.15 / 1M トークン（128K超）
- 出力: $0.30 / 1M トークン

### 2.1 日次コスト

#### 3ヶ月目（1日1回評価）
- 入力: 12,300 × $0.075/1M = $0.00092
- 出力: 2,500 × $0.30/1M = $0.00075
- **日次: $0.00167**

#### 6ヶ月目（1日2回評価想定）
- 入力: 20,800 × 2 × $0.075/1M = $0.00312
- 出力: 5,000 × 2 × $0.30/1M = $0.00300
- **日次: $0.00612**

#### 1年後（1日3回評価想定）
- 入力: 29,800 × 3 × $0.075/1M = $0.00671
- 出力: 7,500 × 3 × $0.30/1M = $0.00675
- **日次: $0.01346**

### 2.2 月額コスト

- **3ヶ月目: $0.05/月（約8円）**
- **6ヶ月目: $0.18/月（約28円）**
- **1年後: $0.40/月（約62円）**

## 3. コスト最適化戦略

### 3.1 キャッシング戦略
```typescript
// 変更のないタスクはスキップ
const getTaskHash = (task: Task) => {
  return crypto.createHash('md5')
    .update(JSON.stringify({
      title: task.title,
      detail: task.detail,
      due_at: task.due_at,
      category: task.category
    }))
    .digest('hex');
};

// 前回評価から変更がなければAPI呼び出しをスキップ
if (taskHash === lastEvaluatedHash && daysSinceLastEval < 3) {
  return cachedScore;
}
```

### 3.2 段階的評価
```typescript
// 優先度別の評価頻度
const evaluationFrequency = {
  'today': 'daily',      // 毎日評価
  'this_week': 'every_3_days',  // 3日ごと
  'this_month': 'weekly',       // 週1回
  'someday': 'monthly'          // 月1回
};
```

### 3.3 バッチ最適化
```typescript
// time_tagごとにグループ化して別々に評価
const taskGroups = {
  urgent: tasks.filter(t => t.time_tag === 'today'),
  normal: tasks.filter(t => t.time_tag === 'this_week'),
  low: tasks.filter(t => ['this_month', 'someday'].includes(t.time_tag))
};

// 緊急度の低いグループは簡略評価
if (group === 'low') {
  // ユーザーコンテキストを省略
  prompt = buildSimplifiedPrompt(tasks);
}
```

## 4. 代替モデルの検討

### 4.1 Gemini 1.5 Flash vs 他モデル

| モデル | 100タスク/日 | 特徴 |
|--------|--------------|------|
| Gemini 1.5 Flash | $0.18/月 | 最速・最安 |
| Gemini 1.5 Pro | $1.80/月 | 高精度 |
| GPT-3.5-turbo | $0.60/月 | バランス型 |
| Claude 3 Haiku | $0.50/月 | 高品質 |

### 4.2 ハイブリッド戦略
```typescript
// 重要度に応じてモデルを使い分け
const selectModel = (taskCount: number, priority: string) => {
  if (priority === 'urgent' || taskCount < 20) {
    return 'gemini-1.5-pro';  // 高精度
  } else if (taskCount > 100) {
    return 'gemini-1.5-flash-8b';  // 超軽量
  } else {
    return 'gemini-1.5-flash';  // デフォルト
  }
};
```

## 5. 実装上の推奨事項

### 5.1 段階的導入
1. **Phase 1（最初の1ヶ月）**
   - 週1回の手動評価でスタート
   - コスト: ほぼゼロ
   - ユーザー体験の検証

2. **Phase 2（2-3ヶ月目）**
   - 週3回の自動評価
   - コスト: $0.02/月
   - 評価精度の調整

3. **Phase 3（4ヶ月目以降）**
   - 毎日自動評価
   - コスト: $0.05-0.40/月
   - 完全自動化

### 5.2 コスト上限設定
```typescript
// 月額上限を設定（例: $1.00）
const MONTHLY_COST_LIMIT = 1.00;
let monthlyUsage = 0;

async function evaluateWithBudget(tasks: Task[]) {
  const estimatedCost = calculateCost(tasks);
  
  if (monthlyUsage + estimatedCost > MONTHLY_COST_LIMIT) {
    // フォールバック: 簡易評価or前回スコア使用
    return useSimplifiedEvaluation(tasks);
  }
  
  const result = await callGeminiAPI(tasks);
  monthlyUsage += estimatedCost;
  return result;
}
```

## 6. 結論

### 現実的なコスト見積もり
- **初期（〜3ヶ月）**: 月額10円程度
- **通常利用（6ヶ月）**: 月額30円程度
- **ヘビー利用（1年後）**: 月額60円程度
- **最大想定**: 月額100円以下

### コスト/価値分析
- 1日あたり1〜3円で判断疲れから解放
- コーヒー1杯の1/100の価格
- 手動管理の時間コスト（日10分×時給3000円=月15,000円）と比較して圧倒的に安価

### リスク管理
- API料金改定リスク → 複数プロバイダー対応
- 使用量爆発リスク → 上限設定とアラート
- 精度低下リスク → 定期的な評価品質モニタリング
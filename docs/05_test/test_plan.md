---
role: test
depends_on:
  - 01_spec/requirements.md
  - 02_design/basic_design.md
  - 02_design/api_contracts.md
---
# テスト計画

## 概要

MITSUDAKEのテスト戦略を定義する。単一ユーザー・個人開発の前提で、効率的かつ実用的なテストカバレッジを目指す。

**特徴**: E2EテストにPlaywright MCPを使用し、Claude Codeから直接ブラウザ操作・検証を行う。

## テストピラミッド

```
        /\
       /  \   E2E (Playwright MCP)
      /----\  - 主要ユーザーフロー
     /      \ - Claude Codeから直接実行
    /--------\  Integration (Vitest + MSW)
   /          \ - API Routes
  /            \ - DB操作
 /--------------\  Unit (Vitest)
/                \ - ユーティリティ関数
/------------------\ - 今日スコア計算
```

## テスト環境

| ツール | 用途 | 備考 |
|--------|------|------|
| Vitest | ユニットテスト、統合テスト | npm run test |
| Playwright MCP | E2Eテスト | Claude Code統合 |
| MSW | APIモック | 統合テスト用 |
| Supabase Local | ローカルDB | supabase start |

---

## Playwright MCP によるE2Eテスト

### 概要

Playwright MCPを使用することで、Claude Codeが直接ブラウザを操作し、画面の状態を確認しながらテストを実行できる。

### 利点

- **インタラクティブ**: テスト実行中に結果を確認し、問題があれば即座に修正
- **スクリーンショット**: 各ステップで画面をキャプチャし、視覚的に検証
- **柔軟性**: テストシナリオをその場で調整可能
- **自然言語**: テストケースを自然言語で記述し、Claude Codeが実行

### セットアップ

```json
// claude_desktop_config.json または .mcp.json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@anthropic/mcp-playwright"]
    }
  }
}
```

### テスト実行フロー

```
1. ローカルサーバー起動（npm run dev）
2. Claude Codeにテストシナリオを依頼
3. Playwright MCPがブラウザを起動
4. 画面操作と検証を実行
5. 結果をスクリーンショットで確認
6. 問題があれば修正→再テスト
```

---

## フェーズ別テスト計画

### Phase 1: 基盤構築（MVP）

#### 1.1 ユニットテスト

| 対象 | テストケース | ファイル |
|------|-------------|---------|
| `todayScore.ts` | スコア計算が正しいこと | `tests/unit/todayScore.test.ts` |
| | urgency: 期限までの時間で0-1にスケール | |
| | impact: 1-5を0-1にスケール | |
| | staleness: 経過日数で0-1にスケール | |
| | effort: 見積もり時間で0-1にスケール | |
| | blocked: waitingなら1、それ以外は0 | |
| | ガードレール: 24h以内1件確保 | |
| | ガードレール: 180分超で60分以下優先 | |
| `date.ts` | dueType変換が正しいこと | `tests/unit/date.test.ts` |
| | 期限超過判定 | |
| | 今日/明日/今週の判定 | |

```bash
npm run test -- tests/unit/
```

#### 1.2 統合テスト

| API | テストケース | ファイル |
|-----|-------------|---------|
| `GET /api/tasks` | 一覧取得 | `tests/integration/tasks.test.ts` |
| `POST /api/tasks` | 作成（バリデーション含む） | |
| `PUT /api/tasks/[id]` | 更新 | |
| `DELETE /api/tasks/[id]` | 削除 | |
| `GET /api/daily-focus` | 今やる3つ取得 | `tests/integration/dailyFocus.test.ts` |
| `PUT /api/daily-focus` | 今やる3つ更新 | |

```bash
npm run test -- tests/integration/
```

#### 1.3 E2Eテスト（Playwright MCP）

| シナリオID | シナリオ | 検証ポイント |
|-----------|---------|-------------|
| E2E-P1-01 | タスク追加 | タスク画面→新規作成→保存→一覧に表示 |
| E2E-P1-02 | タスク完了 | タスク画面→左スワイプ→完了状態になる |
| E2E-P1-03 | タスク削除 | タスク画面→右スワイプ→削除される |
| E2E-P1-04 | 集中モード遷移 | メイン→集中する→タイマー表示 |
| E2E-P1-05 | 集中モード完了 | 集中モード→完了した→メインに戻る |
| E2E-P1-06 | ナビゲーション | 5タブ間の移動がスムーズ |

**Playwright MCP テスト手順例（E2E-P1-01）**:
```
1. http://localhost:3000/tasks を開く
2. 「新規作成」ボタンをクリック
3. タイトル「テストタスク」を入力
4. カテゴリ「仕事」を選択
5. 見積もり「30」を入力
6. 「保存」をクリック
7. 一覧に「テストタスク」が表示されていることを確認
8. スクリーンショットを撮影
```

---

### Phase 2: メモとナレッジ

#### 2.1 ユニットテスト

| 対象 | テストケース | ファイル |
|------|-------------|---------|
| メモパーサー | 未整理→整理済み移動 | `tests/unit/memo.test.ts` |
| タグ操作 | 追加/削除/重複チェック | `tests/unit/tags.test.ts` |

#### 2.2 統合テスト

| API | テストケース | ファイル |
|-----|-------------|---------|
| `GET/PUT /api/memo` | メモ取得/更新 | `tests/integration/memo.test.ts` |
| `GET/POST /api/knowledge` | ナレッジ一覧/作成 | `tests/integration/knowledge.test.ts` |
| `POST /api/internal/sort-memo` | AI整理提案 | `tests/integration/sortMemo.test.ts` |
| `POST /api/internal/apply-candidate` | 候補適用 | |

#### 2.3 E2Eテスト（Playwright MCP）

| シナリオID | シナリオ | 検証ポイント |
|-----------|---------|-------------|
| E2E-P2-01 | メモ入力 | メモ画面→未整理タブ→テキスト入力→保存 |
| E2E-P2-02 | AI整理提案 | メモ画面→AI整理提案→プレビュー表示 |
| E2E-P2-03 | タスク追加 | プレビュー→タスク選択→追加→タスク画面で確認 |
| E2E-P2-04 | ナレッジ追加 | プレビュー→ナレッジ選択→追加→ナレッジ画面で確認 |
| E2E-P2-05 | 5秒取り消し | 追加→トースト表示→取り消し→元に戻る |
| E2E-P2-06 | ナレッジ昇格 | ナレッジ→お試し→編集→実証済み→バッジ確認 |
| E2E-P2-07 | タグ管理 | ナレッジ→タグ管理→追加/削除 |

**Playwright MCP テスト手順例（E2E-P2-05）**:
```
1. http://localhost:3000/memo を開く
2. 未整理タブでテキストを入力
3. 「AIで整理提案」をクリック
4. プレビューが表示されることを確認（スクリーンショット）
5. 最初のアイテムの「追加」をクリック
6. トーストが表示されることを確認
7. 5秒以内に「取り消し」をクリック
8. アイテムがプレビューに戻ることを確認（スクリーンショット）
```

---

### Phase 3: AI強化と最適化

#### 3.1 ユニットテスト

| 対象 | テストケース | ファイル |
|------|-------------|---------|
| プロンプト構築 | 入力データ→プロンプト生成 | `tests/unit/prompt.test.ts` |
| レスポンス解析 | AI応答→構造化データ | `tests/unit/aiResponse.test.ts` |

#### 3.2 統合テスト

| API | テストケース | ファイル |
|-----|-------------|---------|
| `POST /api/internal/evaluate-tasks` | タスク評価（AIモック） | `tests/integration/evaluateTasks.test.ts` |
| `POST /api/internal/calc-today-focus` | 今やる3つ再計算 | `tests/integration/calcTodayFocus.test.ts` |
| `POST /api/internal/generate-next-step` | 次の一手生成（AIモック） | `tests/integration/generateNextStep.test.ts` |

#### 3.3 E2Eテスト（Playwright MCP）

| シナリオID | シナリオ | 検証ポイント |
|-----------|---------|-------------|
| E2E-P3-01 | 再提案フロー | タスク完了→再提案ボタン有効→再提案→新しい3つ |
| E2E-P3-02 | 待ち解除 | 待ち中タップ→ダイアログ→はい→アクティブ |
| E2E-P3-03 | プロファイル要約 | 設定→メモ入力→AI要約→要約タブ確認 |
| E2E-P3-04 | Realtime同期 | 2タブ開く→片方で変更→もう片方に反映 |
| E2E-P3-05 | 次の一手表示 | 再提案後→カードに次の一手が表示される |

---

## テストデータ

### 固定データ（シード）

```typescript
// tests/fixtures/tasks.ts
export const sampleTasks = [
  {
    id: 'task-001',
    title: '企画書を書く',
    category: '仕事',
    status: 'active',
    due_type: 'today',
    estimate_min: 60,
  },
  {
    id: 'task-002',
    title: '返信を待つ',
    category: '仕事',
    status: 'waiting',
    due_type: 'week',
    estimate_min: 15,
  },
  {
    id: 'task-003',
    title: '読書',
    category: 'プライベート',
    status: 'someday',
    due_type: 'someday',
    estimate_min: 30,
  },
];
```

### ファクトリ関数

```typescript
// tests/factories/task.ts
export const createTask = (overrides = {}) => ({
  id: `task-${Date.now()}`,
  title: 'テストタスク',
  category: '仕事',
  status: 'active',
  due_type: 'today',
  estimate_min: 30,
  ...overrides,
});
```

---

## テストコマンド

```bash
# ユニット/統合テスト
npm run test              # 全テスト実行
npm run test:watch        # ウォッチモード
npm run test:coverage     # カバレッジ付き

# E2Eテスト（Playwright MCP）
# Claude Codeから直接実行
# 例: 「E2E-P1-01のテストを実行して」

# 従来のPlaywright（CI用）
npm run test:e2e          # 全E2E実行
npm run test:e2e:ui       # UIモード
```

---

## カバレッジ目標

| 種別 | 目標 | 備考 |
|------|------|------|
| ユニット | 80%+ | ユーティリティ関数、計算ロジック |
| 統合 | 70%+ | API Routes、DB操作 |
| E2E | 主要フロー | UC-001〜008 の主要パス |

---

## E2Eテストチェックリスト

各フェーズ完了時に実施するPlaywright MCPテスト。

### Phase 1 完了時

- [ ] E2E-P1-01: タスク追加
- [ ] E2E-P1-02: タスク完了（左スワイプ）
- [ ] E2E-P1-03: タスク削除（右スワイプ）
- [ ] E2E-P1-04: 集中モード遷移
- [ ] E2E-P1-05: 集中モード完了
- [ ] E2E-P1-06: ナビゲーション

### Phase 2 完了時

- [ ] E2E-P2-01: メモ入力
- [ ] E2E-P2-02: AI整理提案
- [ ] E2E-P2-03: タスク追加（プレビューから）
- [ ] E2E-P2-04: ナレッジ追加（プレビューから）
- [ ] E2E-P2-05: 5秒取り消し
- [ ] E2E-P2-06: ナレッジ昇格
- [ ] E2E-P2-07: タグ管理

### Phase 3 完了時

- [ ] E2E-P3-01: 再提案フロー
- [ ] E2E-P3-02: 待ち解除
- [ ] E2E-P3-03: プロファイル要約
- [ ] E2E-P3-04: Realtime同期
- [ ] E2E-P3-05: 次の一手表示

---

## REQ対応表

| REQ | テスト種別 | テストID |
|-----|-----------|---------|
| REQ-001 | E2E | E2E-P1-06 |
| REQ-002 | Unit + E2E | todayScore.test.ts, E2E-P3-01 |
| REQ-003 | E2E | E2E-P2-01, E2E-P2-02 |
| REQ-004 | E2E | E2E-P2-03, E2E-P2-04, E2E-P2-05 |
| REQ-005 | Integration + E2E | tasks.test.ts, E2E-P1-01〜03 |
| REQ-006 | E2E | E2E-P2-06, E2E-P2-07 |
| REQ-007 | E2E | E2E-P1-04, E2E-P1-05 |
| REQ-008 | E2E | E2E-P3-03 |
| REQ-009 | E2E | E2E-P3-02 |

---

## CI/CD連携

```yaml
# .github/workflows/test.yml
name: Test
on: [push, pull_request]
jobs:
  unit-integration:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: npm ci
      - run: npm run test -- --coverage

  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npm run build
      - run: npm run test:e2e
```

**注意**: CI環境では従来のPlaywrightスクリプトを使用。Playwright MCPは開発時のインタラクティブテスト用。

---

## 次のステップ

1. Playwright MCP のセットアップ確認
2. Phase 1 のユニットテスト作成
3. 実装完了後にPlaywright MCPでE2Eテスト実行

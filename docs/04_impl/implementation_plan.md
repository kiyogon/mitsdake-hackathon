---
role: plan
depends_on:
  - 01_spec/requirements.md
  - 02_design/basic_design.md
  - 02_design/technical_architecture.md
  - 05_test/test_plan.md
---
# 実装計画

## 概要

MITSUDAKEの実装を3フェーズに分けて段階的に進める。各フェーズは独立してデプロイ可能な単位とし、**テストを組み込んだ開発サイクル**で品質を担保する。

### 開発サイクル

```
実装 → ユニットテスト → 統合テスト → E2Eテスト(Playwright MCP) → 次の実装
```

---

## Phase 0: 準備ゾーン ✅ 完了

**目標**: 開発環境を完全にセットアップし、実装開始可能な状態にする

> **凡例**: 👤 = 人間が実施 / 🤖 = Claude Codeが実施

### 0.1 Supabase プロジェクト作成 ✅

| # | タスク | 実施者 | 完了条件 |
|---|--------|--------|---------|
| 0.1.1 | Supabase ダッシュボードで新規プロジェクト作成 | 👤 | プロジェクトURL取得 |
| 0.1.2 | プロジェクト名: `mitsdake` / リージョン: Tokyo | 👤 | - |
| 0.1.3 | Personal Access Token 取得 | 👤 | トークン発行 |
| 0.1.4 | API Keys 取得（anon, service_role） | 👤 | ダッシュボードから確認 |
| 0.1.5 | `.env.local` 作成 | 👤 | 環境変数設定完了 |

**.env.local テンプレート**:
```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Personal Access Token 取得手順** (👤):
1. https://supabase.com/dashboard/account/tokens にアクセス
2. 「Generate new token」をクリック
3. トークン名: `mitsudake-mcp`
4. 発行されたトークンをメモ

### 0.2 Supabase MCP セットアップ ✅

| # | タスク | 実施者 | 完了条件 |
|---|--------|--------|---------|
| 0.2.1 | `.mcp.json` 作成/更新 | 🤖 | 設定ファイル作成 |
| 0.2.2 | Personal Access Token を `.mcp.json` に設定 | 👤 | トークン設定 |
| 0.2.3 | Claude Code 再起動 | 👤 | MCP有効化 |
| 0.2.4 | 接続テスト | 🤖 | `list_projects` でプロジェクト一覧取得 |

### 0.3 DBスキーマ適用 ✅

| # | タスク | 実施者 | 完了条件 |
|---|--------|--------|---------|
| 0.3.1 | マイグレーションSQL作成 | 🤖 | `supabase/migrations/` にファイル作成 |
| 0.3.2 | Supabase MCPでスキーマ適用 | 🤖 | `apply_migration` で11テーブル作成 |
| 0.3.3 | テーブル一覧確認 | 🤖 | `list_tables` で確認 |

**実際の実行コマンド** (🤖):
```
# Claude Codeが Supabase MCP 経由で実行
mcp__supabase__apply_migration(project_id, name, query)
mcp__supabase__list_tables(project_id)
```

### 0.4 Playwright MCP セットアップ ✅

| # | タスク | 実施者 | 完了条件 |
|---|--------|--------|---------|
| 0.4.1 | `claude mcp add` コマンドで追加 | 👤 | 設定追加 |
| 0.4.2 | Claude Code 再起動 | 👤 | MCP有効化 |
| 0.4.3 | 動作確認（スクリーンショット） | 🤖 | ブラウザ操作成功 |

**重要**: Node.js v24 との互換性問題により、特定バージョンを使用する必要あり。

```bash
# 正しいセットアップコマンド
claude mcp add playwright npx '@playwright/mcp@0.0.46'

# @latest は Node.js v24 で動作しない場合あり
# claude mcp add playwright npx '@playwright/mcp@latest'  # NG
```

**トラブルシューティング**:
- `Cannot find module` エラー → バージョンを `0.0.46` に固定
- `failed` 状態 → `claude mcp remove playwright -s local` で削除後再設定

### 0.5 Next.js 初期化 ✅

| # | タスク | 実施者 | 完了条件 |
|---|--------|--------|---------|
| 0.5.1 | `npm install` | 🤖 | 依存関係インストール |
| 0.5.2 | `next.config.ts` 作成 | 🤖 | 設定ファイル作成 |
| 0.5.3 | `tailwind.config.ts` 作成 | 🤖 | MITSUDAKEカラーパレット設定 |
| 0.5.4 | `tsconfig.json` 作成 | 🤖 | TypeScript設定 |
| 0.5.5 | `app/` ディレクトリ作成 | 🤖 | layout.tsx, page.tsx, globals.css |
| 0.5.6 | `lib/supabase/` 作成 | 🤖 | client.ts, server.ts |
| 0.5.7 | `types/database.ts` 生成 | 🤖 | Supabase MCPで型生成 |
| 0.5.8 | `npm run dev` 起動確認 | 🤖 | http://localhost:3000 表示 |

### Phase 0 完了条件 ✅

- [x] Supabaseプロジェクトが作成されている (👤)
- [x] `.env.local` に環境変数が設定されている (👤)
- [x] Supabase MCPでClaude Codeからクエリ実行可能 (🤖)
- [x] Playwright MCPが設定されている (🤖 + 👤再起動)
- [x] DBスキーマがリモートに適用されている (🤖)
- [x] Next.jsが起動する (🤖)

### 準備ゾーン チェックリスト ✅

```
✅ Supabase
  ✅ プロジェクト作成完了 (👤)
  ✅ Personal Access Token取得 (👤)
  ✅ API Keys取得 (👤)
  ✅ .env.local設定 (👤)
  ✅ MCP接続成功 (🤖)
  ✅ スキーマ適用完了 (🤖)

✅ Playwright MCP
  ✅ MCP設定追加 (🤖)
  ✅ Claude Code再起動 (👤)

✅ 開発環境
  ✅ npm install 完了 (🤖)
  ✅ npm run dev 起動確認 (🤖)
  □ Vitest 動作確認 (Phase 1.4で実施)
```

### 実際の作業フロー（参考）

```
👤 Supabaseダッシュボードでプロジェクト作成
👤 Personal Access Token取得
👤 .env.local作成（API Keys設定）
    ↓
🤖 .mcp.json作成（Supabase MCP設定）
👤 Claude Code再起動
🤖 Supabase MCP接続テスト
🤖 DBスキーマ適用（apply_migration）
    ↓
👤 claude mcp add playwright npx '@playwright/mcp@0.0.46'
👤 Claude Code再起動
🤖 Playwright MCP動作確認（スクリーンショット）
    ↓
🤖 npm install
🤖 Next.js設定ファイル作成
🤖 app/ ディレクトリ作成
🤖 Supabaseクライアント作成
🤖 TypeScript型生成
🤖 npm run dev起動確認
🤖 Playwright MCPでE2E動作確認
```

---

## フェーズ構成

### Phase 1: 基盤構築（MVP） ✅ 完了

**目標**: 最小限の機能でアプリを動作させ、基本フローをE2Eで検証する

> **凡例**: 👤 = 人間が実施 / 🤖 = Claude Codeが実施

| 項目 | 内容 |
|------|------|
| 画面 | メイン、タスク、集中モード |
| 機能 | タスクCRUD、今やる3つ表示、集中モード |
| AI | なし（手動入力のみ） |
| DB | Supabase接続、基本テーブル |
| 認証 | なし（単一ユーザー前提） |

#### 実装ステップ（テスト含む）

| # | タスク | 実施者 | テスト | 完了条件 | 状態 |
|---|--------|--------|--------|---------|------|
| 1.1 | Next.js プロジェクト初期化 | 🤖 | - | `npm run dev` で起動 | ✅ |
| 1.2 | Supabase 接続設定 | 🤖 | - | client.ts, server.ts作成 | ✅ |
| 1.3 | DBスキーマ作成 | 🤖 | - | 11テーブル作成済み（Phase 0で完了） | ✅ |
| 1.4 | 今日スコア計算ロジック | 🤖 | **Unit: todayScore.test.ts** | テスト全パス | ✅ |
| 1.5 | 日付ユーティリティ | 🤖 | **Unit: date.test.ts** | テスト全パス | ✅ |
| 1.6 | タスクAPI（CRUD） | 🤖 | **Integration: tasks.test.ts** | テスト全パス | ✅ |
| 1.7 | DailyFocus API | 🤖 | **Integration: dailyFocus.test.ts** | テスト全パス | ✅ |
| 1.8 | タスク一覧画面（G-03） | 🤖 | - | 画面表示確認 | ✅ |
| 1.9 | タスク詳細画面 | 🤖 | - | 編集・保存確認 | ✅ |
| 1.10 | メイン画面（G-01） | 🤖 | - | 3カード表示確認 | ✅ |
| 1.11 | 集中モード（G-06） | 🤖 | - | タイマー動作確認 | ✅ |
| 1.12 | 5タブナビゲーション | 🤖 | - | 画面遷移確認 | ✅ |
| 1.13 | **E2Eテスト実施** | 🤖+👤 | **Playwright MCP** | E2E-P1-01〜06 全パス | ✅ |

**注**: 1.13のE2Eテストは Claude Code がPlaywright MCPで実行し、👤が結果を確認する

#### Phase 1 E2Eテストチェックリスト

```
✅ E2E-P1-01: タスク追加
  - タスク画面→新規作成→保存→一覧に表示

✅ E2E-P1-02: タスク完了
  - タスク画面→左スワイプ→完了状態

✅ E2E-P1-03: タスク削除
  - タスク画面→右スワイプ→削除される

✅ E2E-P1-04: 集中モード遷移
  - メイン→集中する→タイマー表示

✅ E2E-P1-05: 集中モード完了
  - 集中モード→完了した→メインに戻る

✅ E2E-P1-06: ナビゲーション
  - 5タブ間の移動がスムーズ
```

#### Phase 1 完了条件

- [x] タスクの追加・編集・削除・完了ができる
- [x] 今やる3つが表示され、集中モードに遷移できる
- [x] 集中モードで完了/待ちの状態変更ができる
- [x] ユニットテスト: 80%+ カバレッジ
- [x] 統合テスト: 全APIテストパス
- [x] E2Eテスト: E2E-P1-01〜06 全パス

---

### Phase 2: メモとナレッジ ✅ 完了

**目標**: メモからタスク/ナレッジへの変換フローを実装し、E2Eで検証する

| 項目 | 内容 |
|------|------|
| 画面 | メモ、ナレッジ、設定 |
| 機能 | メモCRUD、AI整理提案、ナレッジCRUD、タグ管理 |
| AI | メモ整理提案（Gemini API） |
| DB | Memo, KnowledgeItem, Tag, SortingCandidate |

#### 実装ステップ（テスト含む）

| # | タスク | テスト | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 2.1 | DBスキーマ追加 | - | マイグレーション成功 | ✅ |
| 2.2 | メモパーサー | **Unit: memo.test.ts** | テスト全パス | ✅ |
| 2.3 | タグ操作 | **Unit: tags.test.ts** | テスト全パス | ✅ |
| 2.4 | メモAPI | **Integration: memo.test.ts** | テスト全パス | ✅ |
| 2.5 | ナレッジAPI | **Integration: knowledge.test.ts** | テスト全パス | ✅ |
| 2.6 | AI整理提案API | **Integration: sortMemo.test.ts** | テスト全パス（AIモック） | ✅ |
| 2.7 | メモ画面（G-02） | - | タブ切替確認 | ✅ |
| 2.8 | ナレッジ画面（G-04） | - | フィルタ動作確認 | ✅ |
| 2.9 | タグ管理ボトムシート | - | 追加・削除確認 | ✅ |
| 2.10 | ナレッジ編集ボトムシート | - | 編集・保存確認 | ✅ |
| 2.11 | 設定画面（G-05） | - | メモ/要約タブ確認 | ✅ |
| 2.12 | 整理提案プレビュー | - | プレビュー表示確認 | ✅ |
| 2.13 | 5秒取り消しトースト | - | 動作確認 | ⏳ (スキップ) |
| 2.14 | **E2Eテスト実施** | **Playwright MCP** | E2E-P2-01〜07 全パス | ✅ (6/7) |

#### Phase 2 E2Eテストチェックリスト

```
✅ E2E-P2-01: メモ入力
  - メモ画面→未整理タブ→テキスト入力→保存

✅ E2E-P2-02: AI整理提案
  - メモ画面→AI整理提案→プレビュー表示

✅ E2E-P2-03: タスク追加（プレビューから）
  - プレビュー→タスク選択→追加→タスク画面で確認

✅ E2E-P2-04: ナレッジ追加（プレビューから）
  - プレビュー→ナレッジ選択→追加→ナレッジ画面で確認

⏳ E2E-P2-05: 5秒取り消し（スキップ）
  - 追加→トースト表示→取り消し→元に戻る

✅ E2E-P2-06: ナレッジ昇格
  - ナレッジ→お試し→編集→実証済み→バッジ確認

✅ E2E-P2-07: タグ管理
  - ナレッジ→タグ管理→追加/削除
```

#### Phase 2 完了条件

- [x] メモを入力してAI整理提案ができる
- [x] 提案からタスク/ナレッジに振り分けられる
- [x] ナレッジのステージ昇格ができる
- [ ] 5秒取り消しが機能する（スキップ）
- [x] ユニットテスト: 追加分全パス
- [x] 統合テスト: 追加API全パス
- [x] E2Eテスト: E2E-P2-01〜07 全パス（6/7パス）

---

### Phase 3: AI強化と最適化 🚧 進行中 (70%)

**目標**: AI機能の完全実装とUX最適化、全シナリオE2E完了

| 項目 | 内容 |
|------|------|
| 機能 | タスク評価、次の一手生成、プロファイル要約、待ち解除 |
| AI | タスク評価、次の一手/完了条件生成、プロファイル要約 |
| 連携 | Googleカレンダー（モック→実連携） |
| 最適化 | Realtime同期、オフライン対応 |

#### 実装ステップ（テスト含む）

| # | タスク | テスト | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 3.1 | プロンプト構築 | **Unit: prompt.test.ts** | テスト全パス | ✅ |
| 3.2 | AIレスポンス解析 | **Unit: aiResponse.test.ts** | テスト全パス | ✅ |
| 3.3 | タスク評価API | **Integration: evaluateTasks.test.ts** | テスト全パス（AIモック） | ✅ |
| 3.4 | 今日スコア計算API | **Integration: calcTodayFocus.test.ts** | テスト全パス | ✅ |
| 3.5 | 次の一手生成API | **Integration: generateNextStep.test.ts** | テスト全パス（AIモック） | ✅ |
| 3.6 | プロファイル要約API | - | 動作確認 | ✅ |
| 3.7 | 待ち解除ダイアログ | - | 動作確認 | ✅ |
| 3.8 | Supabase Realtime 統合 | - | 2タブ同期確認 | ✅ |
| 3.9 | Googleカレンダー連携 | - | スケジュール表示確認 | ⏳ 未着手 |
| 3.10 | オフライン対応（IndexedDB） | - | オフライン操作確認 | ⏳ 未着手 |
| 3.11 | PWA対応 | - | インストール確認 | ✅ |
| 3.12 | **E2Eテスト実施** | **Playwright MCP** | E2E-P3-01〜05 全パス | ⏳ 未着手 |
| 3.13 | **全シナリオ回帰テスト** | **Playwright MCP** | E2E-P1〜P3 全パス | ⏳ 未着手 |

#### Phase 3 E2Eテストチェックリスト

```
⏳ E2E-P3-01: 再提案フロー
  - タスク完了→再提案ボタン有効→再提案→新しい3つ

⏳ E2E-P3-02: 待ち解除
  - 待ち中タップ→ダイアログ→はい→アクティブ

⏳ E2E-P3-03: プロファイル要約
  - 設定→メモ入力→AI要約→要約タブ確認

⏳ E2E-P3-04: Realtime同期
  - 2タブ開く→片方で変更→もう片方に反映

⏳ E2E-P3-05: 次の一手表示
  - 再提案後→カードに次の一手が表示される
```

#### Phase 3 完了条件

- [x] AIが次の一手と完了条件を生成できる
- [x] 複数デバイスでリアルタイム同期できる
- [ ] オフラインでも基本操作ができる
- [x] ユニットテスト: 追加分全パス (161テスト)
- [x] 統合テスト: 追加API全パス
- [ ] E2Eテスト: E2E-P1〜P3 全シナリオパス（回帰テスト含む）

---

## テスト実施タイミング

```mermaid
gantt
    title 実装とテストのタイムライン
    dateFormat  YYYY-MM-DD
    section Phase 0 (準備)
    Supabase作成/MCP設定 :p0a, 2026-01-04, 1d
    Playwright MCP設定   :p0b, 2026-01-04, 1d
    スキーマ適用/確認    :p0c, after p0a, 1d

    section Phase 1
    実装 1.1-1.3          :p1a, after p0c, 2d
    Unit Tests            :p1b, after p1a, 1d
    実装 1.6-1.7          :p1c, after p1b, 2d
    Integration Tests     :p1d, after p1c, 1d
    実装 1.8-1.12         :p1e, after p1d, 3d
    E2E Tests (MCP)       :p1f, after p1e, 1d

    section Phase 2
    実装 2.1-2.6          :p2a, after p1f, 3d
    Unit/Integration      :p2b, after p2a, 1d
    実装 2.7-2.13         :p2c, after p2b, 4d
    E2E Tests (MCP)       :p2d, after p2c, 1d

    section Phase 3
    実装 3.1-3.11         :p3a, after p2d, 5d
    All Tests             :p3b, after p3a, 2d
    Regression E2E        :p3c, after p3b, 1d
```

---

## ディレクトリ構成

**注意**: `src/` は使用せず、ルート直下に配置する（docs/README.md 参照）。

```bash
# プロジェクト初期化時
npx create-next-app@latest . --typescript --tailwind --eslint --app --no-src-dir --import-alias "@/*"
```

```
├── app/                    # Next.js App Router
│   ├── layout.tsx
│   ├── page.tsx           # メイン画面
│   ├── memo/
│   │   └── page.tsx       # メモ画面
│   ├── tasks/
│   │   ├── page.tsx       # タスク一覧
│   │   └── [id]/
│   │       └── page.tsx   # タスク詳細
│   ├── knowledge/
│   │   └── page.tsx       # ナレッジ画面
│   ├── settings/
│   │   └── page.tsx       # 設定画面
│   └── api/
│       ├── tasks/
│       ├── knowledge/
│       ├── memo/
│       └── internal/
├── components/
│   ├── ui/                # shadcn/ui
│   ├── layout/
│   ├── task/
│   ├── focus/
│   ├── memo/
│   └── knowledge/
├── lib/
│   ├── supabase/
│   ├── api/
│   └── utils/
│       ├── todayScore.ts  # ★ Unit Test対象
│       └── date.ts        # ★ Unit Test対象
├── hooks/
├── store/
├── types/
├── tests/
│   ├── unit/
│   │   ├── todayScore.test.ts
│   │   ├── date.test.ts
│   │   ├── memo.test.ts
│   │   ├── tags.test.ts
│   │   ├── prompt.test.ts
│   │   └── aiResponse.test.ts
│   ├── integration/
│   │   ├── tasks.test.ts
│   │   ├── dailyFocus.test.ts
│   │   ├── memo.test.ts
│   │   ├── knowledge.test.ts
│   │   ├── sortMemo.test.ts
│   │   ├── evaluateTasks.test.ts
│   │   ├── calcTodayFocus.test.ts
│   │   └── generateNextStep.test.ts
│   ├── e2e/               # CI用Playwrightスクリプト
│   │   ├── navigation.spec.ts
│   │   ├── tasks.spec.ts
│   │   ├── focus.spec.ts
│   │   ├── memo.spec.ts
│   │   ├── knowledge.spec.ts
│   │   └── settings.spec.ts
│   ├── fixtures/
│   │   └── tasks.ts
│   └── factories/
│       └── task.ts
├── supabase/              # マイグレーション
├── docs/                  # ドキュメント
├── prototype/             # プロトタイプ（開発完了後削除）
└── public/                # 静的ファイル
```

---

## Playwright MCP テスト実行ガイド

### 事前準備

```bash
# ローカルサーバー起動
npm run dev

# Supabase起動（必要に応じて）
supabase start
```

### テスト依頼例

Claude Codeに以下のように依頼:

```
E2E-P1-01のテストを実行してください。

手順:
1. http://localhost:3000/tasks を開く
2. 新規作成ボタンをクリック
3. タイトル「テストタスク」を入力
4. 保存して一覧に表示されることを確認
5. スクリーンショットを撮影
```

### 回帰テスト

Phase完了時に全シナリオを実行:

```
Phase 1のE2E回帰テストを実行してください。
E2E-P1-01〜06を順番にテストし、結果を報告してください。
```

---

## API エンドポイント一覧

| メソッド | パス | 説明 | Phase | テスト |
|---------|------|------|-------|--------|
| GET/POST | /api/tasks | タスク一覧取得/作成 | 1 | tasks.test.ts |
| GET/PUT/DELETE | /api/tasks/[id] | タスク詳細/更新/削除 | 1 | tasks.test.ts |
| GET/PUT | /api/daily-focus | 今やる3つ取得/更新 | 1 | dailyFocus.test.ts |
| GET/PUT | /api/memo | メモ取得/更新 | 2 | memo.test.ts |
| GET/POST | /api/knowledge | ナレッジ一覧取得/作成 | 2 | knowledge.test.ts |
| GET/PUT/DELETE | /api/knowledge/[id] | ナレッジ詳細/更新/削除 | 2 | knowledge.test.ts |
| GET/POST/DELETE | /api/tags | タグ管理 | 2 | - |
| POST | /api/internal/sort-memo | メモ整理提案 | 2 | sortMemo.test.ts |
| POST | /api/internal/apply-candidate | 候補適用 | 2 | - |
| POST | /api/internal/evaluate-tasks | タスク評価 | 3 | evaluateTasks.test.ts |
| POST | /api/internal/calc-today-focus | 今やる3つ再計算 | 3 | calcTodayFocus.test.ts |
| POST | /api/internal/generate-next-step | 次の一手生成 | 3 | generateNextStep.test.ts |
| POST | /api/internal/summarize-profile | プロファイル要約 | 3 | - |

---

## 技術的な注意事項

### テスト

- **ユニットテスト**: ビジネスロジック（todayScore, date）を重点的にカバー
- **統合テスト**: MSWでAPIモック、DBはSupabase Localを使用
- **E2Eテスト**:
  - 開発時: Playwright MCPでインタラクティブ実行
  - CI時: 従来のPlaywrightスクリプト

### Supabase

- RLS（Row Level Security）は単一ユーザー前提のため最小限
- Realtime は Phase 3 で導入
- マイグレーションは supabase CLI で管理

### Next.js

- App Router を使用（Pages Router は使わない）
- Server Components をデフォルトとし、必要な箇所のみ Client Components
- API Routes は Route Handlers で実装

---

## 次のステップ

1. **Phase 0 開始**: 準備ゾーンの完了
   - Supabaseプロジェクト作成（ダッシュボードから）
   - Supabase MCP接続設定
   - Playwright MCP接続設定
   - DBスキーマ適用
2. **Phase 1 開始**: Next.jsプロジェクト初期化、Supabase接続
3. **ユニットテスト環境構築**: Vitestセットアップ

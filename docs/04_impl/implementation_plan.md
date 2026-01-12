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

MITSDAKEの実装を3フェーズに分けて段階的に進める。各フェーズは独立してデプロイ可能な単位とし、**テストを組み込んだ開発サイクル**で品質を担保する。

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
3. トークン名: `mitsdake-mcp`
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
| 0.5.3 | `tailwind.config.ts` 作成 | 🤖 | MITSDAKEカラーパレット設定 |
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

### Phase 3: AI強化と最適化 🚧 進行中 (92%)

**目標**: AI機能の完全実装とUX最適化、全シナリオE2E完了

| 項目 | 内容 |
|------|------|
| 機能 | タスク評価、次の一手生成、プロファイル要約、待ち解除 |
| AI | タスク評価、次の一手/完了条件生成、プロファイル要約 |
| 連携 | Googleカレンダー（Supabase Auth + Google OAuth） |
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
| 3.9 | Googleカレンダー連携 | - | スケジュール表示確認 | ✅ |
| 3.10 | オフライン対応（IndexedDB） | - | オフライン操作確認 | ⏳ 未着手 (オプション) |
| 3.11 | PWA対応 | - | インストール確認 | ✅ |
| 3.12 | **E2Eテスト実施** | **Playwright MCP** | E2E-P3-01〜05 全パス | ✅ |
| 3.13 | **全シナリオ回帰テスト** | **Playwright MCP** | E2E-P1〜P3 全パス | ✅ |

#### Phase 3 E2Eテストチェックリスト

```
✅ E2E-P3-01: 再提案フロー
  - タスク完了→再提案ボタン有効→再提案→新しい3つ

✅ E2E-P3-02: 待ち解除
  - 待ち中タップ→ダイアログ→はい→アクティブ

✅ E2E-P3-03: プロファイル要約
  - 設定→メモ入力→AI要約→要約タブ確認

✅ E2E-P3-04: Realtime同期
  - 2タブ開く→片方で変更→もう片方に反映

✅ E2E-P3-05: 次の一手表示
  - 再提案後→カードに次の一手が表示される
```

#### Phase 3 完了条件

- [x] AIが次の一手と完了条件を生成できる
- [x] 複数デバイスでリアルタイム同期できる
- [ ] オフラインでも基本操作ができる (オプション)
- [x] ユニットテスト: 追加分全パス (161テスト)
- [x] 統合テスト: 追加API全パス
- [x] E2Eテスト: E2E-P1〜P3 全シナリオパス（回帰テスト含む）

---

## Phase 4: リリース準備 ⏳ 未着手

**目標**: 本番環境へのデプロイと運用開始

> **凡例**: 👤 = 人間が実施 / 🤖 = Claude Codeが実施

#### 実装ステップ

> **重要**: Vercelデプロイを最初に行い、本番URLを取得してから他の設定を行う

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 4.1 | Vercel プロジェクト作成・デプロイ | 👤 | 本番URL取得 | ✅ 完了 |
| 4.2 | Google Cloud OAuth設定 | 👤 | クライアントID/シークレット取得 + Calendar API有効化 | ✅ 完了 |
| 4.3 | Supabase Auth設定 | 👤 | Site URL + Redirect URLs + Provider設定 + OAuth Scopes | ✅ 完了 |
| 4.4 | 動作確認（認証テスト） | 👤 | 開発/本番環境でGoogle認証成功 | ✅ 完了 |
| 4.5 | 本番動作確認 | 👤 | カレンダー連携 + アプリ全体動作確認 | ✅ 完了 |
| 4.6 | カスタムドメイン設定 | 👤 | (オプション) | ⏳ 未着手 |
| 4.7 | 機能検証チェックリスト | 👤+🤖 | 全画面・全機能の動作確認 | ✅ 22/22項目完了 |
| 4.8 | Gemini API設定 | 👤 | AI機能が本番で動作 | ⏳ 未着手 |

### 4.1 Vercel プロジェクト作成・デプロイ (👤) ⭐最初に実行

**Step 1: Vercelにログイン**
1. https://vercel.com にアクセス
2. 「Log In」→「Continue with GitHub」でGitHubアカウントでログイン
3. 初回の場合は認可を許可

**Step 2: 新規プロジェクト作成**
1. ダッシュボードで「Add New...」→「Project」をクリック
2. 「Import Git Repository」セクションで「Continue with GitHub」
3. リポジトリ一覧から `kiyogon/20251206mitsdake` を探す
   - 表示されない場合: 「Adjust GitHub App Permissions」でアクセス許可を追加
4. 該当リポジトリの「Import」ボタンをクリック

**Step 3: プロジェクト設定**
1. **Project Name**: `mitsdake`（または任意の名前、URLに使われる）
2. **Framework Preset**: `Next.js`（自動検出されるはず）
3. **Root Directory**: `./`（デフォルトのまま）
4. **Build and Output Settings**: デフォルトのまま
   - Build Command: `next build`
   - Output Directory: `.next`

**Step 4: 環境変数設定**
1. 「Environment Variables」セクションを展開
2. 以下の環境変数を追加（Keyの入力欄をクリック→ペースト可能）:

```
NEXT_PUBLIC_SUPABASE_URL=https://dsklfcmghumdfxlbfjwc.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIs...（.env.localからコピー）
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIs...（.env.localからコピー）
GEMINI_API_KEY=AIza...（.env.localからコピー）
```

> 💡 **.env.local** の内容をコピーして、Keyの入力欄に貼り付けると自動で分割される

**Step 5: デプロイ実行**
1. 「Deploy」ボタンをクリック
2. ビルドが開始される（2〜3分程度）
3. 「Congratulations!」が表示されたら成功
4. 「Continue to Dashboard」をクリック

**Step 6: 本番URLを確認・メモ**
1. ダッシュボードの「Domains」セクションで本番URLを確認
2. 例: `https://mitsdake.vercel.app` または `https://mitsdake-xxxxx.vercel.app`

**✅ メモすべき情報**:
- 【E1】プロジェクト名: `mitsdake`
- 【E2】デプロイ先URL: `https://mitsdake.vercel.app`
- 【E3】Vercel Callback URL: `https://mitsdake.vercel.app/auth/callback`

**トラブルシューティング**:
- **ビルドエラー**: Vercelのビルドログを確認し、エラー内容をコピーして対処
- **リポジトリが見つからない**: GitHub App Permissionsでリポジトリへのアクセスを許可
- **環境変数エラー**: 値に余分な空白や改行がないか確認

---

### 4.2 Google Cloud OAuth設定 (👤)

**Step 1: プロジェクト作成**
1. https://console.cloud.google.com/ にアクセス（Googleログイン）
2. プロジェクトの選択 → 「新しいプロジェクト」
3. プロジェクト名: `mitsdake`
4. 「作成」→ ダッシュボードに遷移
5. 作成したプロジェクトを選択

**Step 2: OAuth同意画面の構成**
1. 検索で「api」→「APIとサービス」を選択
2. 「認証情報」→「認証情報を作成」→「OAuthクライアントID」
3. 「同意画面を構成」→「開始」をクリック
4. アプリ名: `MITSDAKE`
5. ユーザーサポートメール: 自分のメールアドレスを選択 → 「次へ」
6. 「外部」を選択 → 「次へ」
7. 連絡先メールアドレスを入力 → 「次へ」
8. ポリシーに同意 → 「続行」→「作成」

**Step 3: OAuthクライアントIDの作成**
1. 「OAuthクライアントを作成」ボタンをクリック
2. アプリケーションの種類: 「ウェブアプリケーション」
3. 名前: `mitsdake-web-client`
4. **承認済みのJavaScript生成元**:
   - 「URIを追加」→ `https://mitsdake.vercel.app`（本番URL）
   - 「URIを追加」→ `http://localhost:3000`（開発用）
5. **承認済みのリダイレクトURI**:
   - 「URIを追加」→ `https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/callback`
6. 「作成」をクリック
7. **クライアントID** と **クライアントシークレット** をメモ → 「OK」

**Step 4: Google Calendar API を有効化**
1. 左メニュー「APIとサービス」→「ライブラリ」
2. 検索で「Google Calendar API」を検索
3. 「Google Calendar API」をクリック
4. 「有効にする」ボタンをクリック

**Step 5: スコープ設定（カレンダー連携用）**
1. 左メニュー「OAuth同意画面」→「データアクセス」
2. 「スコープを追加または削除」
3. 以下にチェック:
   - `../auth/userinfo.email`
   - `../auth/userinfo.profile`
   - `openid`
   - `../auth/calendar.readonly`（カレンダー連携用）
   - `../auth/calendar.events.readonly`（カレンダー連携用）
4. 「更新」→「Save」

**Step 6: テストユーザーの追加**
1. 「対象」をクリック
2. 「+ Add users」をクリック
3. 自分のGoogleアカウントのメールアドレスを入力
4. 「追加」→「保存」

**✅ メモすべき情報**:
- 【G1】クライアントID: `xxxx.apps.googleusercontent.com`
- 【G2】クライアントシークレット: `GOCSPX-xxxx`

### 4.3 Supabase Auth設定 (👤)

**Step 1: Site URLの変更**
1. https://supabase.com/dashboard にアクセス（GitHubログイン）
2. プロジェクト `mitsdake` を選択
3. 左メニュー「Authentication」→「URL Configuration」
4. **Site URL** を 4.1で取得したVercel URLに変更
   - 例: `https://mitsdake.vercel.app`
5. 「Save changes」

**Step 2: Redirect URLsの設定**
1. 同じ画面で「Add URL」をクリック
2. **1つ目**: `https://mitsdake.vercel.app/auth/callback`（本番用）
3. **2つ目**: `http://localhost:3000/auth/callback`（開発用）
4. 「Save changes」

**Step 3: Google Provider有効化**
1. 左メニュー「Authentication」→「Sign In / Providers」
2. 「Google」を探してクリック
3. 「Enable sign in with Google」を **ON**
4. **Client ID**: 4.2でメモしたクライアントIDを貼り付け
5. **Client Secret**: 4.2でメモしたクライアントシークレットを貼り付け
6. 「Save」をクリック

**Step 4: OAuth Scopes設定（カレンダー連携用）⚠️ 重要**
1. 同じ「Google」Providerの設定画面で **「OAuth Scopes」フィールド** を確認
2. 以下のスコープを追加（スペース区切りで入力）:
   ```
   https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events.readonly
   ```
3. 「Save」をクリック

> **注意**: このスコープ設定がないと、Googleログインは成功しても `provider_token` が取得できず、カレンダーデータを取得できません。

**✅ メモすべき情報**:
- 【F3】Supabase Callback URL: `https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/callback`
- 【F4】Project URL: `https://dsklfcmghumdfxlbfjwc.supabase.co`

---

### 4.4 動作確認（ブラウザで直接テスト） (👤)

> 4.1〜4.3の設定が完了したら、認証フローをテスト

**開発環境テスト**:
以下のURLにアクセスして、Googleログイン後にリダイレクトされることを確認:

```
https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/authorize?provider=google&redirect_to=http://localhost:3000/auth/callback
```
→ Googleログイン後、localhost:3000 にリダイレクトされればOK

本番用テスト:
```
https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/authorize?provider=google&redirect_to=https://[vercel-url]/auth/callback
```
→ Googleログイン後、Vercel URL にリダイレクトされればOK

---

### 4.5 本番動作確認 (👤)

1. Vercel URL にアクセス
2. 設定画面 → 連携タブ → 「Googleでログイン」
3. Googleアカウントでログイン
4. カレンダー連携が有効になることを確認
5. メイン画面で今日のスケジュールが表示されることを確認

**トラブルシューティング**:
- エラーが出る場合: ブラウザの開発者ツール（F12）でエラー内容を確認
- Redirect URI エラー: Google Cloud / Supabase の設定を再確認
- 「テストユーザーのみ」エラー: Google Cloud でテストユーザーに自分を追加

詳細: [docs/90_decisions/google_calendar_setup.md](../90_decisions/google_calendar_setup.md)

---

### 4.7 機能検証チェックリスト (👤 + 🤖)

> Phase 4 リリース前に、全画面・全機能の動作確認を行う

#### G-01: メイン画面
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | 今やる3つ表示 | タスクを追加後、メイン画面を確認 | 3つのカードにタスクが表示される | ✅ 確認済み |
| 2 | AIで再提案 | 「AIで再提案」ボタンをクリック | 新しい3つが選択される | ✅ 確認済み |
| 3 | 集中するボタン | カード内の「集中する」をクリック | アラート表示（Phase1実装） | ✅ 確認済み |
| 4 | 待ち中タスク表示 | 待ち中ステータスのタスクがある状態 | 待ち中セクションに表示 | ✅ 確認済み |
| 5 | 待ち解除ダイアログ | 待ち中タスクをクリック | ダイアログ表示、解除可能 | ✅ 確認済み |
| 6 | 今日のスケジュール | Googleカレンダー連携後 | 実際の予定が表示される | ✅ 確認済み |

#### G-02: メモ画面
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | メモ入力 | テキストを入力して保存 | 保存され、再読込後も表示 | ✅ 確認済み |
| 2 | AI整理 | 「AIで整理」ボタンをクリック | タスク/ナレッジ候補が生成される | ✅ 確認済み |
| 3 | 候補の適用 | 生成された候補を承認 | タスク/ナレッジに追加される | ✅ 確認済み |
| 4 | 区切り線表示 | 候補適用後 | 整理済み/未整理の区切り線 | ✅ 確認済み |

#### G-03: タスク画面
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | タスク一覧表示 | タスク画面を開く | ステータス別にタスク表示 | ✅ 確認済み |
| 2 | タスク追加 | 「+」ボタン → タイトル入力 | 新規タスクが追加される | ✅ 確認済み（ログで確認） |
| 3 | タスク編集 | タスクをクリック → 編集 | 詳細画面で編集可能 | ✅ 確認済み |
| 4 | ステータス変更 | ステータスを変更 | 一覧の表示位置が変わる | ✅ 確認済み |
| 5 | タスク完了 | 完了ボタンをクリック | 完了セクションに移動 | ✅ 確認済み |
| 6 | 次の一手生成 | 「次の一手を生成」ボタン | AIが次の一手を提案 | ✅ 確認済み |

#### G-04: ナレッジ画面
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | ナレッジ一覧 | ナレッジ画面を開く | タグ別にナレッジ表示 | ✅ 確認済み |
| 2 | タグフィルタ | タグをクリック | そのタグのナレッジのみ表示 | ✅ 確認済み |
| 3 | ナレッジ追加 | 「+」ボタン → 内容入力 | 新規ナレッジが追加される | ✅ 確認済み |
| 4 | ステージ変更 | trial → proved に変更 | 黄色バッジが表示される | ✅ 確認済み |

#### G-05: 設定画面
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | メモタブ | プロファイル情報を入力 | 入力できる | ✅ 確認済み |
| 2 | AIで要約 | 「AIで要約する」ボタン | プロファイル要約が生成される | ✅ 確認済み（モック） |
| 3 | 要約タブ | 要約結果を確認 | 要約が表示される | ✅ 確認済み |
| 4 | 連携タブ | タブを開く | Google連携状態が表示 | ✅ 確認済み |
| 5 | Googleログイン | 「Googleでログイン」クリック | Googleログイン成功 | ✅ 確認済み |
| 6 | 連携解除 | 「連携を解除」クリック | ログアウト成功 | ✅ 確認済み |

#### PWA・その他
| # | 機能 | 確認手順 | 期待結果 | 状態 |
|---|------|---------|---------|------|
| 1 | PWAインストール | ブラウザのインストールプロンプト | ホーム画面に追加可能 | ✅ 確認済み |
| 2 | Realtime同期 | 別タブでデータ変更 | 自動で画面に反映 | ✅ 確認済み（ログで確認） |
| 3 | レスポンシブ | モバイル幅で表示 | 適切に表示される | ✅ 確認済み |

**検証日**: 2026-01-11
**検証者**: Claude Code (Playwright MCP) + @kiyogon（本番環境）
**検証環境**: localhost:3000 (開発環境) + Vercel本番環境
**検証結果**: 22項目中 **22項目確認済み（100%）** ✅

**備考**:
- AI機能はGEMINI_API_KEY未設定のためモックデータで動作確認（開発環境）
- Googleカレンダー連携はOAuth Scopes設定後に本番環境で確認完了
- PWAインストール・連携解除は本番環境で確認完了

### 4.8 Gemini API設定 (👤)

> AI機能（再提案、メモ整理、プロファイル要約、次の一手生成）を本番環境で有効化する

#### Step 1: Google AI StudioでAPIキー取得

1. [Google AI Studio](https://aistudio.google.com/) にアクセス
2. Googleアカウントでログイン
3. 左メニュー「Get API key」をクリック
4. 「Create API key」→「Create API key in new project」をクリック
   - または既存のGoogle Cloudプロジェクトを選択
5. 生成されたAPIキーをコピー（`AIza...`で始まる文字列）

> ⚠️ **注意**: APIキーは他人に共有しないでください

#### Step 2: Vercel環境変数に追加

1. [Vercel Dashboard](https://vercel.com/) にアクセス
2. プロジェクト「mitsdake」を選択
3. 「Settings」タブ → 「Environment Variables」
4. 以下を追加:
   - **Key**: `GEMINI_API_KEY`
   - **Value**: Step 1でコピーしたAPIキー
   - **Environment**: `Production`, `Preview`, `Development` すべてにチェック
5. 「Save」をクリック

#### Step 3: 再デプロイ

環境変数を追加した後、再デプロイが必要です:

1. 「Deployments」タブを開く
2. 最新のデプロイの「...」メニュー → 「Redeploy」
3. 「Redeploy」ボタンをクリック
4. デプロイ完了を待つ（約1-2分）

#### Step 4: 動作確認

1. 本番URL（https://mitsdake.vercel.app/）にアクセス
2. 以下の機能をテスト:
   - **メイン画面**: 「AIで再提案」ボタンをクリック → タスクが再選択される
   - **メモ画面**: テキスト入力 → 「AIで整理」ボタン → タスク/ナレッジ候補が生成される
   - **設定画面**: プロファイル入力 → 「AIで要約」ボタン → 要約が生成される
3. ブラウザのDevTools（F12）→ Consoleでエラーがないことを確認

#### トラブルシューティング

| 症状 | 原因 | 対処 |
|------|------|------|
| AI機能がモックデータを返す | 環境変数未設定または再デプロイ未実施 | Step 2-3を再確認 |
| 「API key not valid」エラー | APIキーが無効 | Google AI Studioで新しいキーを生成 |
| 「Quota exceeded」エラー | 無料枠の上限到達 | 翌日まで待つか、課金プランに変更 |

#### 料金について

- **無料枠**: 1分あたり60リクエスト、1日あたり1500リクエスト（2024年12月時点）
- 個人利用であれば無料枠で十分
- 詳細: [Google AI Studio Pricing](https://ai.google.dev/pricing)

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

---

## Phase 5: UI刷新 ⏳ 計画中

**目標**: PC版・モバイル版のUIをpc_ui_preview.html / mobile_ui_preview.htmlに合わせて刷新する

**参照ファイル**:
- PC版デザイン: `docs/04_impl/pc_ui_preview.html`
- モバイル版デザイン: `docs/04_impl/mobile_ui_preview.html`

### 5.1 PC版 UI変更

#### 5.1.1 ナビゲーション刷新

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.1.1.1 | ロゴを左端に配置 | 🤖 | mitsdakelogo.pngをナビ左に表示 | ⏳ 未着手 |
| 5.1.1.2 | タブを中央寄せに変更 | 🤖 | 5タブが中央に配置される | ⏳ 未着手 |
| 5.1.1.3 | アクティブタブのアンダーライン | 🤖 | terracotta色のボーダー表示 | ⏳ 未着手 |

#### 5.1.1.2 メイン/メモ統合レイアウト（PC版の目玉機能）

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.1.2.1 | 2カラムレイアウト実装 | 🤖 | 左74%:メモ / 右20%:メイン情報 | ⏳ 未着手 |
| 5.1.2.2 | メモエリア（左側） | 🤖 | ヘッダー(タイトル+AIボタン+タブ) + textarea | ⏳ 未着手 |
| 5.1.2.3 | 「今やる3つだけ」セクション（右側） | 🤖 | コンパクトなカード3枚 + AIで再提案ボタン | ⏳ 未着手 |
| 5.1.2.4 | 「待ち中」セクション（右側） | 🤖 | シンプルなリスト表示 | ⏳ 未着手 |
| 5.1.2.5 | 「今日のスケジュール」セクション（右側） | 🤖 | 時間付きリスト表示 | ⏳ 未着手 |

**レイアウト概要**:
```
+--------------------------------------------------+
|  [LOGO]         メイン/メモ | タスク | ナレッジ | 設定  |
+--------------------------------------------------+
| メモ                           | 今やる3つだけ        |
| [AIで整理提案] [未整理] [整理済み]  | [AIで再提案]         |
| +----------------------------+ | +----------------+ |
| | textarea                   | | | カード1         | |
| |                           | | +----------------+ |
| |                           | | | カード2         | |
| |                           | | +----------------+ |
| |                           | | | カード3         | |
| +----------------------------+ | +----------------+ |
|                               | 待ち中              |
|                               | +----------------+ |
|                               | | item1          | |
|                               | | item2          | |
|                               | +----------------+ |
|                               | 今日のスケジュール    |
|                               | +----------------+ |
|                               | | 10:00 MTG      | |
|                               | | 14:00 打合せ    | |
|                               | +----------------+ |
+--------------------------------------------------+
```

#### 5.1.3 AIボタンデザイン統一

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.1.3.1 | AIアイコン画像追加 | 🤖 | aicon.pngを使用 | ⏳ 未着手 |
| 5.1.3.2 | グラデーション背景 | 🤖 | #C45C5C → #E07A7A | ⏳ 未着手 |
| 5.1.3.3 | 全AIボタンに適用 | 🤖 | AIで整理提案、AIで再提案、AIで整理する | ⏳ 未着手 |

#### 5.1.4 設定画面2カラム化

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.1.4.1 | プロフィール入力（左側） | 🤖 | textarea + 説明文 | ⏳ 未着手 |
| 5.1.4.2 | AI整理済みプロフィール（右側） | 🤖 | グレー背景の読み取り専用エリア | ⏳ 未着手 |
| 5.1.4.3 | Googleカレンダー連携をヘッダーに | 🤖 | 「設定」タイトル横にチップとして配置 | ✅ 完了 |

#### 5.1.5 集中モードUI改善

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.1.5.1 | フルスクリーン表示 | 🤖 | 画面全体を使用 | ✅ 完了 |
| 5.1.5.2 | タイマー大型化 | 🤖 | 96pxフォントサイズ | ⏳ 未着手 |
| 5.1.5.3 | 「これだけやれ」タイトル | 🤖 | terracotta色で中央配置 | ✅ 完了 |
| 5.1.5.4 | 一時停止ボタン追加 | 🤖 | 回数カウント付き | ✅ 完了 |
| 5.1.5.5 | メタ情報表示 | 🤖 | 予想時間、〆切、完了条件 | ✅ 完了 |

---

### 5.2 モバイル版 UI変更

#### 5.2.1 タブナビゲーション

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.2.1.1 | ロゴ + 5タブ横並び | 🤖 | コンパクトなタブ表示 | ⏳ 未着手 |
| 5.2.1.2 | 設定タブをアイコン化 | 🤖 | 👤アイコンで省スペース化 | ⏳ 未着手 |

#### 5.2.2 メイン画面

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.2.2.1 | カードデザイン改善 | 🤖 | 親タスク名 + 次の一手 + 集中ボタン | ⏳ 未着手 |
| 5.2.2.2 | 待ち中 & スケジュール横並び | 🤖 | flex: 1 で均等配置 | ⏳ 未着手 |

#### 5.2.3 メモ画面

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.2.3.1 | タブ（未整理/整理済み） | 🤖 | カウント表示付き | ⏳ 未着手 |
| 5.2.3.2 | AIで整理提案ボトムシート | 🤖 | タスク/ナレッジ選択 + 〆切選択 | ⏳ 未着手 |

#### 5.2.4 設定画面

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.2.4.1 | Googleカレンダー連携リンク | 🤖 | 上部にリンクとして配置 | ⏳ 未着手 |
| 5.2.4.2 | プロフィール入力 + AI整理プロフィール | 🤖 | 縦並び（モバイルは2カラム不可） | ⏳ 未着手 |
| 5.2.4.3 | データリセットボタン | 🤖 | 下部に配置 | ✅ 完了 |

---

### 5.3 共通コンポーネント

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.3.1 | AIボタンコンポーネント | 🤖 | アイコン + グラデーション + disabled状態 | ⏳ 未着手 |
| 5.3.2 | チップコンポーネント | 🤖 | default / active / proved状態 | ⏳ 未着手 |
| 5.3.3 | バッジコンポーネント | 🤖 | overdue / today / waiting / proved | ⏳ 未着手 |
| 5.3.4 | カードコンポーネント | 🤖 | 標準 / small / focus用 | ⏳ 未着手 |

---

### 5.4 レスポンシブ対応

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.4.1 | ブレイクポイント定義 | 🤖 | mobile: <768px / desktop: ≥768px | ⏳ 未着手 |
| 5.4.2 | メイン/メモ統合 → 分離 | 🤖 | モバイルではメインとメモを別タブに | ⏳ 未着手 |
| 5.4.3 | 設定2カラム → 1カラム | 🤖 | モバイルでは縦並び | ⏳ 未着手 |

---

### Phase 5 実装順序

```
1. 共通コンポーネント (5.3)
   ↓
2. PC版ナビゲーション (5.1.1)
   ↓
3. PC版メイン/メモ統合レイアウト (5.1.2) ← 最も大きな変更
   ↓
4. AIボタンデザイン統一 (5.1.3)
   ↓
5. 設定画面2カラム化 (5.1.4)
   ↓
6. 集中モードUI改善 (5.1.5) ← 一部完了
   ↓
7. レスポンシブ対応 (5.4)
   ↓
8. モバイル版微調整 (5.2)
```

### Phase 5 完了条件

- [ ] PC版がpc_ui_preview.htmlと同等のデザインになっている
- [ ] モバイル版がmobile_ui_preview.htmlと同等のデザインになっている
- [ ] AIボタンのデザインが統一されている
- [ ] レスポンシブで適切に切り替わる
- [ ] 既存機能が正常に動作する（回帰テスト）

---

## Phase 5.5: デザインギャップ修正

**目標**: pc_ui_preview.html / mobile_ui_preview.html と現在の実装の差分を修正する

> 以下は2026-01-11時点での差分分析結果

### 現在の実装 vs デザインプレビュー 比較表

#### PC版 主要な差分

| # | 項目 | デザインプレビュー | 現在の実装 | 優先度 | 状態 |
|---|------|------------------|------------|--------|------|
| 1 | **レイアウト方向** | 左:メモ(74%) / 右:メイン情報(20%) | 左:メモ(74%) / 右:メイン情報(20%) | 🔴 高 | ✅ 完了 |
| 2 | **ナビゲーションタブ** | 「メイン/メモ」統合タブ + 「タスク」「ナレッジ」「設定」 | 「メイン/メモ」統合タブ + 「タスク」「ナレッジ」「設定」 | 🔴 高 | ✅ 完了 |
| 3 | **設定タブ表示** | 「設定」テキストタブ | 「設定」テキストタブ | 🟡 中 | ✅ 完了 |
| 4 | **セクション見出しサイズ** | 28px太字「今やる3つだけ」 | 28px太字 | 🟡 中 | ✅ 完了 |
| 5 | **フォーカスカードサイズ** | コンパクト（focus-card-small） | コンパクト（p-3, 11pxフォント） | 🟡 中 | ✅ 完了 |
| 6 | **メモヘッダー構成** | タイトル「メモ」+ AIボタン + タブ（横並び） | タイトル「メモ」+ AIボタン + タブ（横並び） | 🟡 中 | ✅ 完了 |
| 7 | **右パネルスクロール** | scrollableクラスで独立スクロール | overflow-y-autoで独立スクロール | 🟢 低 | ✅ 完了 |

#### モバイル版 主要な差分

| # | 項目 | デザインプレビュー | 現在の実装 | 優先度 | 状態 |
|---|------|------------------|------------|--------|------|
| 1 | **タスクカード構造** | 「次の一手」ラベル表示 + ステップテキスト | 「次の一手」ラベル + ステップ表示（モバイルのみ） | 🟡 中 | ✅ 完了 |
| 2 | **集中ボタン表示** | 2行表示「集中\nする」 | 1行「集中する」 | 🟢 低 | ⏳ 確認要 |
| 3 | **整理済みタブのカウント** | 「整理済み <count>2</count>」 | 「整理済み(n)」表示 | 🟢 低 | ✅ 完了 |

---

### 5.5.1 PC版レイアウト方向の修正（最重要）

**現状**:
```
+------------------------------------------+
| [LOGO] メイン | メモ | タスク | ナレッジ [👤] |
+------------------------------------------+
| 今やる3つだけ        | メモ              |
| [AIで再提案]         | [未整理][整理済み] |
| +----------------+ | +--------------+ |
| | カード1         | | | textarea     | |
| | カード2         | | |              | |
| | カード3         | | +--------------+ |
| +----------------+ |                   |
| 待ち中 / スケジュール |                   |
+------------------------------------------+
```

**デザインプレビュー（目標）**:
```
+------------------------------------------+
| [LOGO]    メイン/メモ | タスク | ナレッジ | 設定 |
+------------------------------------------+
| メモ                    | 今やる3つだけ     |
| [AIで整理提案] [未整理] [整理済み] | [AIで再提案]      |
| +----------------------+ | +------------+ |
| | textarea              | | | カード1     | |
| |                       | | +------------+ |
| |                       | | | カード2     | |
| |                       | | +------------+ |
| |                       | | | カード3     | |
| +----------------------+ | +------------+ |
|                          | 待ち中         |
|                          | スケジュール    |
+------------------------------------------+
```

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.5.1.1 | レイアウト比率を左74%/右20%に変更 | 🤖 | メモが左、メイン情報が右 | ⏳ 要実装 |
| 5.5.1.2 | ナビを「メイン/メモ」統合タブに変更 | 🤖 | 4タブ構成に変更 | ⏳ 要実装 |
| 5.5.1.3 | 設定タブをテキスト表示に戻す | 🤖 | アイコンからテキストへ | ⏳ 要実装 |
| 5.5.1.4 | 右パネルを独立スクロール可能に | 🤖 | scrollableクラス適用 | ⏳ 要実装 |

---

### 5.5.2 PC版セクション見出し・カードサイズ修正

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.5.2.1 | 「今やる3つだけ」見出しを28px太字に | 🤖 | デザイン通りの見出しサイズ | ⏳ 要実装 |
| 5.5.2.2 | フォーカスカードをコンパクト化 | 🤖 | focus-card-small相当のスタイル | ⏳ 要実装 |
| 5.5.2.3 | 「待ち中」「スケジュール」見出しサイズ統一 | 🤖 | 28px太字 | ⏳ 要実装 |

---

### 5.5.3 PC版メモエリアヘッダー修正

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.5.3.1 | 「メモ」タイトルをヘッダーに追加 | 🤖 | h1でタイトル表示 | ⏳ 要実装 |
| 5.5.3.2 | AIボタン + タブを横並びに | 🤖 | memo-header-actions構成 | ⏳ 要実装 |

---

### 5.5.4 モバイル版微調整

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 5.5.4.1 | タスクカードに「次の一手」ラベル追加 | 🤖 | ラベル + ステップの構成 | ⏳ 確認後実装 |
| 5.5.4.2 | 整理済みタブにカウント追加 | 🤖 | 「整理済み(n)」表示 | ⏳ 要実装 |

---

### 5.5 実装優先順序

```
1. 🔴 PC版レイアウト方向修正 (5.5.1) ← 最優先
   - 左右を入れ替え（メモ左、メイン情報右）
   - 比率を74%/20%に変更
   ↓
2. 🔴 ナビゲーション構成変更 (5.5.1.2, 5.5.1.3)
   - 「メイン/メモ」統合タブ
   - 設定をテキストタブに
   ↓
3. 🟡 見出し・カードサイズ調整 (5.5.2)
   ↓
4. 🟡 メモヘッダー構成 (5.5.3)
   ↓
5. 🟢 モバイル版微調整 (5.5.4)
```

---

## 6. UIプレビュー反映計画（2026/01版）

UIプレビュー（`pc_ui_preview.html`, `mobile_ui_preview.html`）で確定したデザインを、現在のNext.jsアプリに反映する。

### 6.1 現状との差分一覧

| # | 対象 | 現状 | UIプレビュー | 優先度 |
|---|------|------|--------------|--------|
| 6.1.1 | ナビゲーション | ロゴ28px、ヘッダー48px | ロゴ60px、ヘッダー56px | 🟡 |
| 6.1.2 | タスク画面 | タイトルとフィルタが別行 | タイトル右にフィルタ配置 | 🟢 |
| 6.1.3 | ナレッジ画面 | 「タグ管理」「新規」がボタン | テキストリンク風 + 区切り線 + フィルタ | 🟢 |
| 6.1.4 | 設定画面 | 左右カラム分割 | プロフィールセクション内で左右分割（50:50） | 🟡 |
| 6.1.5 | 設定画面 | 説明文「得意分野、会社タイプ...」 | 「職種、会社、経験プロジェクト、役割、得意な領域、趣味など」 | 🟢 |
| 6.1.6 | 設定画面 | AI整理結果は通常カード | 灰色背景で編集不可を表現 | 🟢 |
| 6.1.7 | メイン画面 | 左右74:20レイアウト | **対応済み** | ✅ |
| 6.1.8 | AIボタン | グラデーション + アイコン | **対応済み** | ✅ |
| 6.1.9 | globals.css | memo-headerスタイルなし | memo-header追加 | 🟡 |

### 6.2 タスク画面の修正

**現状 (`app/tasks/page.tsx`)**
```tsx
<h1>タスク</h1>
<div className="flex gap-2 ...">
  {/* フィルタボタン群 */}
</div>
```

**変更後**
```tsx
<div className="flex items-center gap-4 mb-4">
  <h1>タスク</h1>
  <div className="flex gap-2">
    {/* フィルタボタン群 */}
  </div>
</div>
```

| # | タスク | 完了条件 | 状態 |
|---|--------|---------|------|
| 6.2.1 | タイトルとフィルタを横並びに | `flex items-center gap-4` | ⏳ 要実装 |
| 6.2.2 | フィルタの横スクロール削除（PC版） | `lg:overflow-visible` | ⏳ 要実装 |

### 6.3 ナレッジ画面の修正

**現状 (`app/knowledge/page.tsx`)**
```tsx
<h1>ナレッジ</h1>
<div className="flex gap-2">
  <button className="chip chip-default">タグ管理</button>
  <button className="chip chip-active">新規</button>
</div>
<div className="flex gap-2 ...">
  {/* ステージフィルター */}
</div>
```

**変更後**
```tsx
<div className="flex items-center gap-4 mb-4">
  <h1>ナレッジ</h1>
  <a href="#" className="text-terracotta underline text-sm">タグ管理</a>
  <a href="#" className="text-terracotta underline text-sm">＋ 新規</a>
  <span className="text-text-secondary mx-2">|</span>
  <div className="flex gap-2">
    {/* ステージフィルター */}
  </div>
</div>
```

| # | タスク | 完了条件 | 状態 |
|---|--------|---------|------|
| 6.3.1 | タイトルとアクションを横並びに | `flex items-center gap-4` | ⏳ 要実装 |
| 6.3.2 | 「タグ管理」「新規」をテキストリンク風に | `text-terracotta underline` | ⏳ 要実装 |
| 6.3.3 | 区切り線追加 | `|` で視覚的に分離 | ⏳ 要実装 |
| 6.3.4 | ステージフィルターを同行に配置 | 横並び継続 | ⏳ 要実装 |

### 6.4 設定画面の修正

**変更内容**
1. 説明文の変更
2. AI整理済みプロフィールの背景を灰色に
3. プロフィールセクション内で左右分割（PC版）

| # | タスク | 完了条件 | 状態 |
|---|--------|---------|------|
| 6.4.1 | 説明文変更 | 「職種、会社、経験プロジェクト、役割、得意な領域、趣味など」 | ⏳ 要実装 |
| 6.4.2 | AI整理結果の背景を灰色に | `bg-gray-200` または `#e5e7eb` | ⏳ 要実装 |
| 6.4.3 | AI整理結果のテキストを灰色に | `text-gray-500` または `#6b7280` | ⏳ 要実装 |
| 6.4.4 | 「AI整理済みプロフィール」ラベル追加 | 説明文として表示 | ⏳ 要実装 |

### 6.5 ナビゲーションの微調整

| # | タスク | 完了条件 | 状態 |
|---|--------|---------|------|
| 6.5.1 | ロゴサイズを60pxに | `h-[60px]` | ⏳ 要実装 |
| 6.5.2 | ヘッダー高さを56pxに | `h-14` | ⏳ 要実装 |
| 6.5.3 | CSS変数 `--header-height` 追加 | globals.cssに追加 | ⏳ 要実装 |

### 6.6 globals.css追加スタイル

```css
/* メモヘッダー（PC版） */
.memo-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.memo-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
```

| # | タスク | 完了条件 | 状態 |
|---|--------|---------|------|
| 6.6.1 | `.memo-header` 追加 | flex横並びスタイル | ⏳ 要実装 |
| 6.6.2 | `.memo-header-actions` 追加 | アクション群のコンテナ | ⏳ 要実装 |
| 6.6.3 | `--header-height: 56px` 追加 | CSS変数 | ⏳ 要実装 |

### 6.7 実装優先順序

```
1. 🟢 タスク画面の修正 (6.2) ← 軽微な変更
   ↓
2. 🟢 ナレッジ画面の修正 (6.3) ← 軽微な変更
   ↓
3. 🟢 設定画面の修正 (6.4)
   ↓
4. 🟡 globals.css追加スタイル (6.6)
   ↓
5. 🟡 ナビゲーション微調整 (6.5)
```

### 6.8 実装チェックリスト

- [x] 6.2 タスク画面の修正 (2026/01/11 完了)
- [x] 6.3 ナレッジ画面の修正 (2026/01/11 完了)
- [x] 6.4 設定画面の修正 (2026/01/11 完了)
- [x] 6.5 ナビゲーション微調整 (2026/01/11 完了)
- [x] 6.6 globals.css追加スタイル (2026/01/11 完了)
- [ ] 動作確認（PC版）
- [ ] 動作確認（モバイル版）

---

---

## Phase 7: GUI差分修正（2026-01-11）

**目標**: `pc_ui_preview.html`と現在の実装(`localhost:3000`)の差分を修正する

**参照ドキュメント**: `docs/04_impl/GUI_difference.md`

### 7.1 高優先度（視覚的影響大）

| # | タスク | 現状 | 目標 | 状態 |
|---|--------|------|------|------|
| 7.1.1 | 右カラム幅修正 | 26% | 20% | ⏳ 要実装 |
| 7.1.2 | AIボタン配置修正 | 見出しの下（別行） | 見出しと同一行（右寄せ） | ⏳ 要実装 |
| 7.1.3 | 集中するボタンにグラデーション追加 | 単色 `#C45C5C` | グラデーション `terracotta → mustard` | ⏳ 要実装 |

### 7.2 中優先度（デザイン忠実性）

| # | タスク | 現状 | 目標 | 状態 |
|---|--------|------|------|------|
| 7.2.1 | PC版フォントサイズ調整 | 1-2px大きい | デザイン通りのサイズ | ⏳ 要実装 |
| 7.2.2 | 待ち中見出しの色修正 | text-secondary | text-primary | ⏳ 要実装 |
| 7.2.3 | メモヘッダーの下線削除 | border-b あり | border-b なし | ⏳ 要実装 |
| 7.2.4 | 集中するボタンサイズ調整 | 大きめ | デザイン通り（11px、6px 10px） | ⏳ 要実装 |

### 7.3 低優先度（微細な差分）

| # | タスク | 現状 | 目標 | 状態 |
|---|--------|------|------|------|
| 7.3.1 | HTMLセマンティクスの統一 | h1/h2混在 | h3ベースに統一 | ⏳ 検討 |
| 7.3.2 | ●マークの前のスペース追加 | スペースなし | スペースあり | ⏳ 要実装 |
| 7.3.3 | テキストエリアボーダー色の統一 | gray-200 | divider | ⏳ 要実装 |

### 7.4 実装順序

```
1. 🔴 右カラム幅修正 (7.1.1)
   ↓
2. 🔴 AIボタン配置修正 (7.1.2)
   ↓
3. 🔴 集中するボタンのグラデーション (7.1.3)
   ↓
4. 🟡 フォントサイズ・パディング調整 (7.2.1, 7.2.4)
   ↓
5. 🟡 見出し色・メモヘッダー修正 (7.2.2, 7.2.3)
   ↓
6. 🟢 微細な差分修正 (7.3)
```

### 7.5 完了チェックリスト

- [x] 7.1.1 右カラム幅26% → 20% (2026-01-11)
- [x] 7.1.2 AIボタンが見出しと同一行 (2026-01-11)
- [x] 7.1.3 集中するボタンにグラデーション (2026-01-11)
- [x] 7.2.1 PC版フォントサイズ調整 (2026-01-11)
- [x] 7.2.2 待ち中見出しの色がprimary (2026-01-11)
- [x] 7.2.3 メモヘッダーの下線なし (2026-01-11)
- [x] 7.2.4 集中するボタンサイズ調整 (2026-01-11)
- [x] 7.3.2 ●マークの前のスペース追加 (2026-01-11)
- [x] 7.3.3 テキストエリアボーダー色の統一 (2026-01-11)
- [x] 動作確認（PC版） (2026-01-11)
- [x] 動作確認（モバイル版に影響ないこと） (2026-01-11)

---

## 次のステップ

1. **GUI差分修正**: Phase 7の実装を順次実施
2. **動作確認**: PC版・モバイル版両方で確認
3. **最終調整**: デザイン微調整

---

## Phase 8: 認証必須化 & 複数ユーザー対応（2026-01-11）

**目標**: Googleログインを必須化し、ユーザーごとにデータを分離する

### 8.1 実装状況

| # | タスク | 状態 |
|---|--------|------|
| 8.1.1 | サーバー側セッション検証ヘルパー | ✅ 完了 |
| 8.1.2 | ログインページ作成 | ✅ 完了 |
| 8.1.3 | proxy.ts ルート保護 | ✅ 完了 |
| 8.1.4 | Auth Callback更新 | ✅ 完了 |
| 8.1.5 | 全17 API Routes更新 | ✅ 完了 |
| 8.1.6 | RLS Policy適用 | ✅ 完了 |
| 8.1.7 | プライバシーポリシー・利用規約 | ✅ 完了 |

### 8.2 作成ファイル

**新規作成**:
- `lib/supabase/server.ts` - サーバー側セッション検証
- `app/(auth)/login/page.tsx` - ログインページ
- `app/(auth)/layout.tsx` - 認証レイアウト
- `app/(public)/privacy/page.tsx` - プライバシーポリシー
- `app/(public)/terms/page.tsx` - 利用規約
- `app/(public)/layout.tsx` - 公開ページレイアウト
- `proxy.ts` - ルート保護（Next.js 16）
- `supabase/migrations/20260111180000_strict_rls_policies.sql` - RLSポリシー

**更新（17 API Routes）**:
```
app/api/daily-focus/route.ts
app/api/memo/route.ts
app/api/tags/route.ts
app/api/knowledge/route.ts
app/api/knowledge/[id]/route.ts
app/api/tasks/route.ts
app/api/tasks/[id]/route.ts
app/api/internal/sort-memo/route.ts
app/api/internal/reset-demo-data/route.ts
app/api/internal/clear-data/route.ts
app/api/internal/evaluate-tasks/route.ts
app/api/internal/generate-next-step/route.ts
app/api/internal/apply-candidate/route.ts
app/api/internal/calc-today-focus/route.ts
app/api/internal/summarize-profile/route.ts
app/api/calendar/events/route.ts
app/api/debug/google-token/route.ts
```

### 8.3 認証パターン

```typescript
// lib/supabase/server.ts
export async function requireAuth(
  request: NextRequest
): Promise<{ userId: string; error?: never } | { userId?: never; error: NextResponse }> {
  const supabase = createServerSupabaseClient(request);
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { userId: user.id };
}

// API Route での使用
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;
  // ...
}
```

### 8.4 ルート保護（proxy.ts）

```typescript
// Next.js 16では middleware.ts → proxy.ts
export async function proxy(request: NextRequest) {
  // ...Supabase認証チェック...
  
  // 公開ルート
  const publicRoutes = ["/login", "/auth/callback", "/privacy", "/terms"];
  
  // 未認証で保護されたルートにアクセス → /login へリダイレクト
  if (!user && !isPublicRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|workbox-.*\\.js|google.*\\.html).*)",
  ],
};
```

### 8.5 RLS Policy

```sql
-- 各テーブルに対して
DROP POLICY IF EXISTS "Allow all for authenticated users" ON tasks;
CREATE POLICY "Users can CRUD own tasks" ON tasks
  FOR ALL USING (auth.uid() = user_id);
```

**対象テーブル**: users, tasks, task_scores, daily_focus, memos, tags, knowledge_items, knowledge_tags, sorting_candidates, user_profiles, today_schedules

### 8.6 発生した問題と解決

| 問題 | 解決 |
|------|------|
| `useSearchParams()` Suspense境界エラー | LoginContentとLoginPage（Suspenseラッパー）に分割 |
| Next.js 16 `Cannot find the middleware module` | `middleware.ts` → `proxy.ts` にリネーム |

---

## Phase 9: プロジェクト名変更 & Google OAuth公開（2026-01-11）

**目標**: プロジェクト名を統一し、Google OAuth公開審査に対応する

### 9.1 プロジェクト名変更

**変更**: `MITSUDAKE` → `MITSDAKE`

**命名の由来**:
- **MITS** = Most Important Things（英語）
- **3つ** = mittsu（日本語）

**変更対象（27ファイル）**:
- アプリUI: layout.tsx, login/page.tsx, privacy/page.tsx, terms/page.tsx
- PWA: manifest.json, sw.js
- 設定: package.json, tailwind.config.ts, CLAUDE.md, README.md
- ドキュメント: docs/配下全般
- コード: lib/ai/prompts.ts, components/layout/TabNavigation.tsx
- プロトタイプ、マイグレーションコメント

### 9.2 Google OAuth公開審査対応

| # | 対応内容 | 状態 |
|---|---------|------|
| 9.2.1 | プライバシーポリシーページ作成 | ✅ 完了 |
| 9.2.2 | 利用規約ページ作成 | ✅ 完了 |
| 9.2.3 | ログインページにリンク追加 | ✅ 完了 |
| 9.2.4 | ログインページにアプリ名テキスト追加 | ✅ 完了 |
| 9.2.5 | Google Search Console確認ファイル配置 | ✅ 完了 |
| 9.2.6 | proxy.ts で google*.html を除外 | ✅ 完了 |

### 9.3 ログインページ構成

```typescript
<div className="text-center mb-6">
  <img src="/icons/mitsdakelogo.png" alt="MITSDAKE" className="h-20 mx-auto mb-2" />
  <h1 className="text-xl font-bold text-text-primary mb-1">MITSDAKE</h1>
  <p className="text-text-secondary text-sm">今日やる3つだけ</p>
</div>

// フッター
<div className="flex justify-center gap-4 mt-6 pt-4 border-t border-divider">
  <a href="/privacy">プライバシーポリシー</a>
  <a href="/terms">利用規約</a>
</div>
```

### 9.4 Google Search Console設定

**確認ファイル**: `public/google6e3d113a818c690c.html`

**確認URL**: `https://mitsdake.vercel.app/google6e3d113a818c690c.html`

**proxy.ts matcher更新**:
```typescript
"/((?!...|google.*\\.html).*)"
```

### 9.5 Google Cloud Console設定

| 項目 | 値 |
|------|-----|
| アプリ名 | MITSDAKE |
| ホームページURL | https://mitsdake.vercel.app |
| プライバシーポリシーURL | https://mitsdake.vercel.app/privacy |
| 利用規約URL | https://mitsdake.vercel.app/terms |

### 9.6 公開手順

1. Google Search Consoleでドメイン所有権を確認
2. Google Cloud Console → OAuth同意画面
3. 上記URLを設定
4. 「公開」ステータスに変更

---

## Git コミット履歴（Phase 8-9）

```
3f3077f fix: exclude Google verification file from auth middleware
09a5f37 fix: add MITSDAKE text to login page for Google verification
ab9bd74 refactor: rename MITSUDAKE to MITSDAKE
9675c9f Add Google Search Console verification file
e5c148d fix: add privacy policy and terms links to login page
63a0b09 feat: mandatory Google login with multi-user support
```

---

## 続き

**新コンセプト（2026-01-12 リファクタリング）の実装計画は以下のドキュメントを参照してください:**

→ [implementation_plan2.md](./implementation_plan2.md)

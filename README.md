# MITSDAKE

迷いなく「次の一手」を選べる、3タスク集中型タスク管理アプリ。

複業フリーランス向け。AIがメモから自動でタスクを抽出・スコアリングし、今やるべき3つだけを提示します。案件タグで脳の切り替えコストを最小化。

## 特徴

- **3つだけ集中** - AIスコアリングで今やるべき3タスクを自動選定
- **メモから始まる** - 雑メモをAIが「やること」「ノート」に自動仕分け
- **案件タグ切替** - ワンタップで案件コンテキストを切り替え
- **次の一手** - 各タスクに「最初の一手」を提示し、着手ハードルを下げる
- **集中モード** - スワイプ操作で完了・保留・待ちをサクサク処理

## 技術スタック

| 項目 | 技術 |
|------|------|
| Frontend | Next.js 15 (App Router) |
| Backend/BFF | Vercel Functions (Node.js) |
| Database | Supabase (PostgreSQL + Realtime + Auth) |
| AI | Google Gemini API |
| Styling | Tailwind CSS |
| State | TanStack Query + Zustand |
| Testing | Vitest + Playwright |

## セットアップ

### 前提条件

- Node.js 20+
- npm
- [Supabase CLI](https://supabase.com/docs/guides/cli)
- Supabase プロジェクト
- Google Gemini API キー

### 手順

1. リポジトリをクローン
   ```bash
   git clone <repository-url>
   cd mitsudake
   ```

2. 依存関係をインストール
   ```bash
   npm install
   ```

3. 環境変数を設定
   ```bash
   cp .env.example .env.local
   # .env.local を編集して各値を設定
   ```

4. DBマイグレーションを適用
   ```bash
   supabase db push
   ```

5. 開発サーバーを起動
   ```bash
   npm run dev
   ```

## 開発コマンド

```bash
npm run dev       # 開発サーバー起動
npm run build     # 本番ビルド
npm run test      # ユニットテスト実行
npm run lint      # Lintチェック
```

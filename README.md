# MITSUDAKE

迷いなく「次の一手」を選べる3タスク集中型アプリ

## ディレクトリ構造

| ディレクトリ | 内容 |
|-------------|------|
| `docs/` | 仕様書・設計書 → [docs/README.md](docs/README.md) |
| `supabase/` | DB設定・マイグレーション → [supabase/README.md](supabase/README.md) |
| `app/` | Next.js App Router（実装時に作成） |
| `components/` | Reactコンポーネント（実装時に作成） |
| `lib/` | ユーティリティ・共通ロジック（実装時に作成） |

※ `src/` ディレクトリは使用しない（Next.js のルート直下構成を採用）

## セットアップ

1. Supabase CLI をインストール
   ```bash
   brew install supabase/tap/supabase
   ```

2. 環境変数を設定（`.env.local`）
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   ```

3. DBスキーマを同期
   ```bash
   supabase db pull
   ```

## 開発コマンド

```bash
npm install          # 依存関係インストール
npm run dev          # 開発サーバー起動
npm run build        # 本番ビルド
npm run test         # テスト実行
supabase db push     # DBマイグレーション適用
```

## ドキュメント

詳細は [CLAUDE.md](CLAUDE.md) を参照（AI向けの技術ガイド）

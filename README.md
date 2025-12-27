---
role: guide
status: active
depends_on: []
---
# MITSUDAKE

迷いなく「次の一手」を選べる3タスク集中型アプリ

> AI（Claude Code など）で作業する場合は [CLAUDE.md](CLAUDE.md) を参照してください。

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

- 全体像/作業ガイド: [docs/README.md](docs/README.md)
- AI向け技術ガイド: [CLAUDE.md](CLAUDE.md)

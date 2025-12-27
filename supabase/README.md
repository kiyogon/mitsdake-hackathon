# Supabase Guide
role: infra-guide
status: active
priority: medium
depends_on: docs/02_design/domain_model.md, docs/02_design/technical_architecture.md

## 方針
- Supabase Postgres を唯一のデータソースとし、スキーマは migrations/ で管理する。
- Realtime はテーブルの変更を購読するため、DDL 変更時は購読設定の確認を行う。
- 本番/開発ともに同一スキーマを前提とし、`supabase` CLI で適用する。

## 前提ツール
- Node.js (開発環境と合わせる)
- supabase CLI（`brew install supabase/tap/supabase` など）
- psql (確認用、任意)

## 環境変数
- `.env`（アプリ用）に Supabase URL/Anon/Service Role を設定。
- `SUPABASE_DB_URL`（ローカルで直接 psql したい場合の接続文字列。管理コンソールで取得）。

## ディレクトリ構成
```
supabase/
├── README.md        # このファイル
├── config.toml      # Supabase CLI 設定
├── migrations/      # SQL DDL（自動生成・手書き両方可）
└── seed.sql         # 初期データ（任意）
```

## 代表テーブル（docs/02_design/domain_model.md より）
- users (単一ユーザー想定だが Supabase 既定を利用可)
- tasks, task_scores
- memo_documents, sorting_candidates
- daily_focus
- knowledge_items

## よく使うコマンド
```bash
supabase db pull              # 最新スキーマ取得
supabase db push              # 変更を本番反映
supabase migration new <name> # 新規マイグレーション作成
supabase start                # ローカルDB起動
```

## 運用フロー（推奨）
1. `supabase db pull` で最新を取得（衝突防止）。
2. スキーマ変更を SQL で作成（`supabase migration new` → ファイル編集）。
3. ローカルで適用テスト（`supabase db push` or `supabase start` + `psql`）。
4. main にマージ後、CI/CD で `supabase db push` を実行して本番に反映。
5. Realtime の購読対象テーブルに変更があれば、ダッシュボードまたは CLI で設定確認。

## 注意点
- 破壊的変更（DROP/ALTER COLUMN など）は必ずバックアップ後に実施。
- `updated_at` を version として衝突解消に用いるため、更新トリガーやデフォルト値の維持を確認する。
- 単一ユーザー運用でも Service Role キーはサーバ側専用とし、クライアントに配布しない。

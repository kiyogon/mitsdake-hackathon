# アーキテクチャ（Vercel + Supabase Realtime 前提）
role: architecture
status: draft
priority: medium
depends_on: 01_spec/requirements.md, 02_design/domain_model.md, 02_design/api_contracts.md

## このドキュメントに書くこと / 書かないこと
- 書くこと: Vercel 上のフロント/BFF と Supabase（Postgres + Realtime）で構成するデプロイ方針、責務分割、同期の仕組み。
- 書かないこと: 画面レイアウトや API I/O の詳細（02_design/ui_flows.md, 02_design/api_contracts.md を参照）。
- 参照: 機能・画面・データ・ロジックの全体像は `02_design/basic_design.md` を参照。

## 前提
- 単一ユーザー利用・軽量運用（01_spec/constraints.md）。
- リアルタイム同期は Supabase Realtime を利用し、専用の自前 WebSocket サーバは持たない。
- API/BFF は Vercel Functions または Edge Functions（Supabase 側）で実装する。

## 全体構成
- フロントエンド: Next.js (App Router 可) を Vercel にデプロイ。静的配信＋ISR/SSR を使い分ける。
- BFF/API: 以下を Vercel Functions（Node）で提供する。重い計算や DB アクセスは Supabase に寄せる。
  - /tasks, /knowledge, /memo, /daily-focus CRUD
  - /internal/evaluate-tasks, /internal/calc-today-focus, /internal/sort-memo, /internal/apply-candidate（02_design/api_contracts.md）
- データストア: Supabase Postgres（02_design/domain_model.md のエンティティをテーブル化）。
- リアルタイム: Supabase Realtime で Postgres の変更を WebSocket で配信。クライアントはチャンネル購読でキャッシュを更新。

## クライアント（フロント）
- UI: 4タブ＋集中モード（02_design/ui_flows.md）を Next.js + React で実装。SWR/React Query で API キャッシュ管理。
- 状態管理: クエリキャッシュ主体。リアルタイムイベントを受信したら該当クエリを無効化または直接パッチする。
- オフライン: IndexedDB にスナップショットを保存し、オンライン復帰時に差分同期（最終更新時刻優先の単純マージ）。
- 認証: 単一ユーザー前提なので、フロントは長期トークンを Supabase Client に渡すシンプル運用（厳密なマルチユーザー認可は不要）。

## BFF/API（Vercel Functions）
- 責務: フロントに最適化した REST I/F を提供し、Supabase PostgREST を直接叩かずにバリデーション・組み立てを行う。
- 呼び出し先: Supabase JS SDK で Postgres を操作。必要に応じて Supabase Edge Function をトリガする。
- リクエストフロー:
  1. タスク作成/更新 → /tasks 経由で DB 反映
  2. 評価実行の明示操作で /internal/evaluate-tasks を実行し TaskScore を保存
  3. 「今日の3つを更新」操作で /internal/calc-today-focus を実行し DailyFocus を更新
  4. DB 変更が Supabase Realtime で配信され、他デバイスが受信
- 長時間接続を伴う WebSocket サーバは Vercel では持たず、Realtime 配信のみを利用。

## Supabase（Postgres + Realtime + Edge Functions）
- Postgres: 02_design/domain_model.md のエンティティをベースにテーブル定義。タイムゾーンは Asia/Tokyo。
- Realtime: テーブル単位で INSERT/UPDATE/DELETE を購読。チャンネル例:
  - `tasks`（Task, TaskScore 更新）
  - `daily_focus`（DailyFocus 更新）
  - `memo`（MemoDocument, SortingCandidate 更新）
  - `knowledge`（KnowledgeItem 更新）
- Edge Functions（必要に応じて）:
  - バッチ系: 週次の重み調整（01_spec/requirements.md の学習手順）は手動で実行（cronは将来検討）。
  - カスタム通知: Realtime 配信に載せたい補助イベントがあれば publish する。

## 同期・リアルタイムの扱い
- DB 更新が発生したら Realtime が WebSocket でイベントを push。クライアントはイベント受信後に該当のクエリキーを更新/無効化。
- 衝突解消: `updated_at` をバージョンとして利用し、新しい方を採用。衝突時はサーバ版で上書きし、クライアント側は再フェッチ。
- オフライン中の編集はローカルキューに保存し、オンライン復帰時に順次 API へ送信。サーバ側は idempotent upsert で処理。

## 環境変数と設定（例）
- VERCEL: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`（サーバ側限定）
- Supabase: Postgres 接続設定、Edge Function 用の JWT シークレット、Realtime の許可テーブル設定。
- タイムゾーン: `TZ=Asia/Tokyo` をフロント/サーバ双方で明示。

## デプロイ/運用の流れ
1. Supabase でプロジェクト作成 → Postgres スキーマを流し込み（migrations）。
2. Vercel プロジェクトを作成し、環境変数に Supabase の URL/キーを登録。
3. Next.js をデプロイ（main ブランチ push で自動デプロイ）。API Routes で Supabase を利用。
4. Realtime 設定: 監視したいテーブルを有効化し、クライアントの購読チャンネルを定義。
5. 週次重み調整やメンテナンスを Edge Function or 手動ジョブで実行。

## リスクとトレードオフ
- Vercel Functions は WebSocket を直接ホストできないため、Realtime 以外のカスタム push が必要になった場合は Edge Function publish か、別ホスト（Fly.io 等）での自前 WebSocket が必要。
- Supabase Realtime は DB 変更起点のイベントに向くが、任意イベントを多用する場合は運用が煩雑化する。
- 単一ユーザー前提のため認可は簡素だが、クライアントキーの漏洩リスクに備え、サービスロールキーは必ずサーバ側のみで使用する。

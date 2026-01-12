---
role: design
depends_on:
  - 01_spec/requirements.md
  - 01_spec/constraints.md
  - 02_design/domain_model.md
---
# アーキテクチャ（Vercel + Supabase Realtime 前提）

## このドキュメントに書くこと / 書かないこと
- 書くこと: Vercel 上のフロント/BFF と Supabase（Postgres + Realtime）で構成するデプロイ方針、責務分割、同期の仕組み。
- 書かないこと: 画面レイアウトや API I/O の詳細（02_design/ui_flows.md, 02_design/api_contracts.md を参照）。
- 参照: 機能・画面・データ・ロジックの全体像は `02_design/basic_design.md` を参照。

## 前提
- 単一ユーザー利用・軽量運用（01_spec/constraints.md）。
- リアルタイム同期は Supabase Realtime を利用し、専用の自前 WebSocket サーバは持たない。
- API/BFF は Vercel Functions で実装する。

## 全体構成
- フロントエンド: Next.js (App Router) を Vercel にデプロイ。レスポンシブ対応（PC: 2カラム、スマホ: シングルカラム）。
- BFF/API: 以下を Vercel Functions（Node）で提供する。重い計算や DB アクセスは Supabase に寄せる。
  - /todos, /notes, /memo, /daily-focus CRUD
  - /internal/select-daily-focus, /internal/generate-next-step, /internal/sort-memo, /internal/apply-candidate, /internal/auto-archive（02_design/api_contracts.md）
- データストア: Supabase Postgres（02_design/domain_model.md のエンティティをテーブル化）。
- リアルタイム: Supabase Realtime で Postgres の変更を WebSocket で配信。クライアントはチャンネル購読でキャッシュを更新。

## クライアント（フロント）
- UI: 3画面＋集中モード（02_design/ui_flows.md）を Next.js + React で実装。React Query で API キャッシュ管理。
- 状態管理: Zustand + React Query。リアルタイムイベントを受信したら該当クエリを無効化または直接パッチする。
- オフライン: IndexedDB にスナップショットを保存し、オンライン復帰時に差分同期。
- 認証: Google OAuth via Supabase Auth。

## BFF/API（Vercel Functions）
- 責務: フロントに最適化した REST I/F を提供し、Supabase PostgREST を直接叩かずにバリデーション・組み立てを行う。
- 呼び出し先: Supabase JS SDK で Postgres を操作。Gemini API で AI 処理を実行。
- リクエストフロー:
  1. やること作成/更新 → /todos 経由で DB 反映
  2. AI整理提案実行 → /internal/sort-memo でLLM呼び出し、候補生成
  3. 候補適用 → /internal/apply-candidate で Todo/Note 作成、次の一手生成
  4. 「3つだけを再提案」操作で /internal/select-daily-focus を実行し DailyFocus を更新
  5. DB 変更が Supabase Realtime で配信され、他デバイスが受信

## Supabase（Postgres + Realtime）
- Postgres: 02_design/domain_model.md のエンティティをベースにテーブル定義。タイムゾーンは Asia/Tokyo。
- Realtime: テーブル単位で INSERT/UPDATE/DELETE を購読。チャンネル例:
  - `todos`（Todo 更新）
  - `daily_focus`（DailyFocus 更新）
  - `notes`（Note 更新）
  - `archives`（Archive 追加）

## 同期・リアルタイムの扱い
- DB 更新が発生したら Realtime が WebSocket でイベントを push。クライアントはイベント受信後に該当のクエリキーを更新/無効化。
- 衝突解消: `updated_at` をバージョンとして利用し、新しい方を採用。
- オフライン中の編集はローカルキューに保存し、オンライン復帰時に順次 API へ送信。

## 環境変数と設定（例）
- VERCEL: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`（サーバ側限定）
- Gemini API: `GEMINI_API_KEY`（サーバ側限定）
- タイムゾーン: `TZ=Asia/Tokyo` をフロント/サーバ双方で明示。

## デプロイ/運用の流れ
1. Supabase でプロジェクト作成 → Postgres スキーマを流し込み（migrations）。
2. Vercel プロジェクトを作成し、環境変数に Supabase の URL/キーと Gemini API キーを登録。
3. Next.js をデプロイ（main ブランチ push で自動デプロイ）。API Routes で Supabase を利用。
4. Realtime 設定: 監視したいテーブルを有効化し、クライアントの購読チャンネルを定義。
5. 自動アーカイブは日次バッチまたは手動実行。

## リスクとトレードオフ
- Vercel Functions は WebSocket を直接ホストできないため、Realtime 以外のカスタム push が必要になった場合は別手段が必要。
- Supabase Realtime は DB 変更起点のイベントに向くが、任意イベントを多用する場合は運用が煩雑化する。
- 単一ユーザー前提のため認可は簡素だが、クライアントキーの漏洩リスクに備え、サービスロールキーは必ずサーバ側のみで使用する。

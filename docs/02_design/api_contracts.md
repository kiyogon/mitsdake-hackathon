---
role: design
depends_on:
  - 01_spec/requirements.md
  - 02_design/domain_model.md
  - 02_design/technical_architecture.md
---
# API・インターフェース契約

## このドキュメントに書くこと / 書かないこと
- 書くこと: 内部サービスや評価モジュールのエンドポイント、入出力スキーマ、インターフェースの契約事項。
- 書かないこと: 実装手順や例外ハンドリングのコード詳細、UI文言や画面レイアウト。

## 実行環境（アーキテクチャ参照）
- デプロイ: Vercel Functions（フロント/BFF） + Supabase（Postgres + Realtime）。詳細は 02_design/technical_architecture.md。
- リアルタイム: DB 変更イベントは Supabase Realtime が WebSocket 経由で配信する。自前 WebSocket サーバは持たない。

## 3つだけ選定モジュール（外部AI選定）
- エンドポイント: `POST /api/daily-focus/regenerate`
- 入力スキーマ:
  - todos: Todo[]（status = active のみ）
  - profile: UserProfile
  - today: ISO8601（現在日付）
- 出力スキーマ:
  - daily_focus: DailyFocus
    - id: string
    - date: ISO8601
    - todo_ids: [string, string, string]（選定された3件、固定長）
  - todos: Todo[]（選定された3件のTodo詳細、title/next_step/due_date含む）
  - selected_at: ISO8601
- 選定ロジック: LLMがGTD/タスク管理の概念に基づき「早めに着手すべき」「やりたくなさそう」を優先して3件選定。
- 更新フロー: ユーザーの「AIで3つを再提案」ボタン押下、または「できた」→「3つだけに戻る」選択時に呼び出し。

## 次の一手生成モジュール
- エンドポイント: `POST /api/internal/generate-next-step`
- 入力スキーマ:
  - todo_id: string
  - title: string
  - profile: UserProfile
- 出力スキーマ:
  - next_step: string（Baby Step）
- 生成ロジック: LLMが5分以内で完了できる具体的行動を生成（道具・場所・成果物を明示）。
- 更新フロー:
  1. AI整理提案で「やる」選択時に自動生成
  2. 集中モードで「できた」→「次の一手を続ける」選択時に再生成

## AI整理提案モジュール
- エンドポイント: `POST /api/internal/sort-memo`
- 入力スキーマ:
  - content: string（未整理メモのテキスト）
  - profile: UserProfile
- 出力スキーマ:
  - session_id: string（整理セッションID）
  - candidates: SortingCandidate[]
    - id: string
    - session_id: string
    - original_text: string
    - kind: "todo" | "note"
    - title: string
    - suggested_due_date: ISO8601 | null
    - status: "pending"
- 期限認識ルール:
  - "明日" → 翌日
  - "明後日" → 2日後
  - "今度の土曜日" → 次の土曜日
  - "来週" → 来週の月曜日
  - 認識できない場合は null

### 入出力例
**入力**
```json
{
  "content": "会社AのMTGの準備\n明後日の面接に備えて履歴書の更新\n豚角煮のレシピ https://example.com/recipe",
  "profile": {
    "profileMemo": "IT企業のPM、効率的な仕事の進め方に興味あり",
    "profileSummary": "IT企業PMとして効率重視"
  }
}
```

**出力**
```json
{
  "candidates": [
    {
      "id": "cand-001",
      "original_text": "会社AのMTGの準備",
      "kind": "todo",
      "title": "会社AのMTGの準備",
      "suggested_due_date": null,
      "status": "pending"
    },
    {
      "id": "cand-002",
      "original_text": "明後日の面接に備えて履歴書の更新",
      "kind": "todo",
      "title": "面接に備えて履歴書の更新",
      "suggested_due_date": "2026-01-14",
      "status": "pending"
    },
    {
      "id": "cand-003",
      "original_text": "豚角煮のレシピ https://example.com/recipe",
      "kind": "note",
      "title": "豚角煮のレシピ",
      "suggested_due_date": null,
      "status": "pending"
    }
  ]
}
```

## 整理候補適用モジュール
- エンドポイント: `POST /api/internal/apply-candidate`
- 入力スキーマ:
  - candidate_id: string
  - action: "apply" | "skip"
- 処理:
  - apply（タスクへ/ノートへ）: kind に応じて Todo または Note を作成、Todo の場合は次の一手も生成
  - skip（スキップ）: status を skipped に更新、元テキストは雑メモに残る
- 出力スキーマ:
  - success: boolean
  - created_id: string | null（apply 時のみ）
  - pending_todo_count: number（残りのやること候補数）
  - pending_note_count: number（残りのノート候補数）
  - should_prompt_daily_focus_update: boolean（やること候補がすべて処理され、1件以上採用された場合 true）

## やること保留モジュール
- エンドポイント: `POST /api/todos/[id]/hold`
- 入力スキーマ:
  - elapsed_seconds: number（今回セッションの経過時間）
- 処理:
  - 既存の elapsed_seconds に加算して保存
  - last_action_at を更新
- 出力スキーマ:
  - success: boolean
  - elapsed_seconds: number（累計経過時間）

## 待ちリストモジュール
- エンドポイント: `GET /api/todos/waiting`
- 出力スキーマ:
  - waiting_todos: Todo[]（status=waiting のやること）

## 待ち解除モジュール
- エンドポイント: `POST /api/todos/[id]/activate`
- 処理:
  - status=waiting のやることを status=active に変更
  - last_action_at を更新
- 出力スキーマ:
  - success: boolean
  - status: "active"

## 長期放置やることモジュール
- やること取得API（`GET /api/todos`）のクエリパラメータで制御:
  - デフォルト: 7日以内にアクションがあるやることのみ取得
  - `?stale_only=true`: 放置中のやることのみ取得
  - `?include_stale=true`: 全件取得
- 放置中やることのアクション更新API:
  - エンドポイント: `POST /api/todos/[id]/touch`
  - 処理: last_action_at を更新して通常リストに復帰

## プロフィール整理モジュール
- エンドポイント: `POST /api/profile/organize`
- 入力スキーマ:
  - なし（user_id は認証から取得）
- 処理:
  - profile_memo を取得
  - AIで整理（150文字以内に要約）
  - ai_organized_profile を更新
- 出力スキーマ:
  - ai_organized_profile: string（【AI】整理済みプロフィール）
- 用途: 3つだけ選定、次の一手生成の参考情報として使用

## UI連携ポイント

### 雑メモ画面
- 「【AI】AIで整理整頓」操作は `POST /api/internal/sort-memo` を実行し、session_id と SortingCandidate[] を取得して整理提案プレビューに渡す。
- スワイプ/タップ操作（タスクへ/スキップ）は `POST /api/internal/apply-candidate` で対象を処理。
- やること候補すべて処理後、`should_prompt_daily_focus_update` が true なら「3つだけを更新しますか？」ダイアログを表示。

### 3つだけ画面
- 「【AI】AIで再提案」操作は `POST /api/daily-focus/regenerate` を実行して DailyFocus を更新。
- 表示時は DailyFocus を読み取り、レスポンスに含まれる todos 詳細を表示。
- 下部に「待ち」リスト（`GET /api/todos/waiting`）と「スケジュール」を2カラムで表示。
- 待ちリストのアイテムをタップすると `POST /api/todos/[id]/activate` で status=active に戻す。

### 集中モード
- 「できた」→「次の一手を続ける」は `generate-next-step` を実行して Todo.next_step を更新。
- 「できた」→「3つだけに戻る」は `select-daily-focus` を実行して DailyFocus を再選定。
- 「おしまい」（右スワイプ）は Todo.status を completed に変更し、Archive を作成。
- 「削除」（左スワイプ）は Todo.status を deleted に変更し、Archive を作成。
- 「保留」は `POST /api/todos/[id]/hold` で経過時間を保存し、元の画面（遷移元）に戻る（ステータス変更なし）。

### 設定画面
- 「【AI】整理する」操作は `POST /api/profile/organize` を実行して UserProfile.ai_organized_profile を更新。
- 「アーカイブを見る」は Archive 一覧を表示。

## エラーハンドリング

### AI API呼び出し失敗時
- 前回の結果を維持（キャッシュがあれば）
- エラーログを記録
- ユーザーに再試行を促す通知
- フォールバック: 手動での操作を案内

### APIクォータ超過時
- 処理を停止し、時間をおいて再試行するよう案内
- 重要な操作（完了など）はローカルで処理し、後でサーバーに同期

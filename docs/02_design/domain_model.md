# ドメインモデル
role: core-spec
status: active
priority: medium
depends_on: 01_spec/glossary.md, 01_spec/requirements.md

## このドキュメントに書くこと / 書かないこと
- 書くこと: ドメインエンティティの一覧と属性、不変条件、関連の整理。実装に依存しないデータモデルの定義。
- 書かないこと: UIフローやAPIの入出力形式、技術的な実装手順やデータベース最適化の話題。

## エンティティ概要
### User
- id
- google_account_id (optional)
- name
- settings (JSON, optional)
- note: 単一ユーザー利用を前提とし、認証用途の外部ID（Google OAuth）を保持する。

### Task
- id, user_id
- title, detail, next_step
- parent_task (optional)
- project (例: work / hobby / life)
- category (core_work / admin / learning / life / hobby)
- time_tag (today / this_week / this_month / someday)
- status (active / waiting / someday / done)
- due_at, created_at, last_touched_at, estimated_minutes
- energy (high / medium / low)
- tags[]
- completed_at
- 不変条件: parent_task が存在する場合、同一 user_id であること

### TaskScore
- id, user_id, task_id
- is_two_minute (bool)
- impact_score (1-5)
- urgency_score (1-5)
- dislike_score (1-5)
- focus_needed (high/medium/low)
- priority_score (int)
- evaluated_at
- 不変条件: task_id は Task に存在し、user_id が一致する
- 更新タイミング: ユーザーの明示操作で評価モジュールが再計算する

### MemoDocument
- id, user_id
- body (単一テキスト)
- boundary_marker (例: "── ここから未整理 ──")
- unsorted_line_count
- last_sorted_at

### SortingCandidate
- id, user_id, memo_document_id
- kind (task / knowledge / task_update)
- content_preview
- target_reference (例: タスクカテゴリや既存タスクID)
- status (pending / applied)
- created_at, applied_at

### DailyFocus
- id, user_id
- date
- task_ids[3]（今日の3つ）
- completed_count (0-3)
- created_at, updated_at
- 不変条件: task_ids の要素は Task.user_id と一致し、重複しない

### KnowledgeItem
- id, user_id
- stage: trial / proved
- title, detail, tags[]
- source_links[]
- created_at, updated_at

## 関係性
- User 1:N Task / KnowledgeItem / MemoDocument / SortingCandidate / DailyFocus
- Task 1:1 TaskScore（履歴を残す場合は別テーブルを検討）
- DailyFocus 1:1 User/Date
- SortingCandidate N:1 MemoDocument

## データ整合ルール
- DailyFocus は未完了タスク（status: active/waiting/someday）から今日スコアを計算して task_ids を保持する。スコアは `02_design/api_contracts.md` の評価モジュールに従う。
- status=done の Task は完了時刻を必須とし、未設定なら保存エラー。
- MemoDocument の unsorted_line_count は境界より下の行数と一致させる。
- SortingCandidate.status=applied の場合、適用先(Task/KnowledgeItem)が存在すること。

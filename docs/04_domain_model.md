# ドメインモデル
role: core-spec
status: active
priority: medium

## このドキュメントに書くこと / 書かないこと
- 書くこと: ドメインエンティティの一覧と属性、不変条件、関連の整理。実装に依存しないデータモデルの定義。
- 書かないこと: UIフローやAPIの入出力形式、技術的な実装手順やデータベース最適化の話題。

## エンティティ概要
### User
- id
- google_account_id
- name
- settings (JSON: 通知ON/OFF、対象カレンダー等)
- 不変条件: google_account_id はユニーク

### Task
- id, user_id
- title, detail, next_step
- parent_task (optional)
- project (例: bandai / x_mobile / seed / egos / private)
- category (core_work / admin / learning / life / hobby)
- time_tag (today / this_week / this_month / someday)
- status (active / waiting / someday / done)
- due_at, created_at, last_touched_at, estimated_minutes
- impact_score (静的推定値)、feature_vector { urgency, impact, staleness, effort, blocked } (0〜1スケール想定)
- pinned_for_today (bool)、excluded_until (date)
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
- reason
- status (pending / applied)
- created_at, applied_at

### DailyFocus
- id, user_id
- date
- task_ids[3]（今日の3つ）
- completed_count (0-3)
- selection_reasons[3]（各タスクの1行理由）
- created_at, updated_at
- 不変条件: task_ids の要素は Task.user_id と一致し、重複しない

### KnowledgeItem
- id, user_id
- stage: trial / proved
- title, detail, tags[]
- source_links[]
- created_at, updated_at

### ScheduleEvent
- id, user_id
- external_source (google_calendar 等)
- title, start_at, end_at
- calendar_label

### ExportLog（任意）
- id, user_id
- file_path
- exported_at / imported_at
- count

## 関係性
- User 1:N Task / KnowledgeItem / ScheduleEvent / MemoDocument / SortingCandidate / DailyFocus
- Task 1:1 TaskScore（再評価履歴は別途検討）
- DailyFocus 1:1 User/Date
- SortingCandidate N:1 MemoDocument

## データ整合ルール
- 毎朝6:00評価後に TaskScore を更新し、表示時にも特徴量ベクトルと今日スコアを再計算して DailyFocus を更新する。今日スコアは静的な impact_score に対し動的要素（締切・放置・ブロック・見積りペナルティ）を合成する。
- DailyFocus は候補プール足切り（完了除外、待ちは原則除外、実行不能除外）後のランキング＋ガードレール（締切枠確保、合計見積り調整、カテゴリ偏り回避、小粒タスク混在推奨）に基づき task_ids を保持し、selection_reasons を紐付ける。Undo 用に直前の結果を履歴として保持してもよい。
- status=done の Task は完了時刻を必須とし、未設定なら保存エラー。
- MemoDocument の unsorted_line_count は境界より下の行数と一致させる。
- SortingCandidate.status=applied の場合、適用先(Task/KnowledgeItem)が存在すること。

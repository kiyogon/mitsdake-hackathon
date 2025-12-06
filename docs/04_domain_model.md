# ドメインモデル
role: core-spec
status: active
priority: medium

## エンティティ概要
### User
- id
- google_account_id
- name
- settings (JSON: 通知ON/OFF、対象カレンダー等)
- 不変条件: google_account_id はユニーク

### InboxItem
- id, user_id
- text, url
- role_tags[], type_tag, time_tag
- status: inbox / processed / deleted
- auto_extracted (project, due_at, time_estimate_min)
- created_at
- 不変条件: status=processed の場合 source Task が存在するか archiveに記録

### Task
- id, user_id
- title, detail
- project (例: bandai / x_mobile / seed / egos / private)
- category (core_work / admin / learning / life / hobby)
- time_tag (today / this_week / this_month / someday)
- status (planned / in_progress / done)
- due_at, created_at, time_estimate_min
- energy (high / medium / low)
- tags[]
- source_inbox_id
- completed_at
- 不変条件: source_inbox_id が存在する場合、InboxItem.user_id と一致する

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

### DailyOverview
- id, user_id
- date
- task_ids[3]（今日の3つ）
- summary_message
- created_at, updated_at
- 不変条件: task_ids の要素は Task.user_id と一致し、重複しない

### KnowledgeItem
- id, user_id
- stage: primary / secondary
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
- User 1:N InboxItem / Task / KnowledgeItem / ScheduleEvent
- Task 1:1 TaskScore（再評価履歴は別途検討）
- DailyOverview 1:1 User/Date
- Task references source InboxItem (0 or 1)

## データ整合ルール
- 毎朝6:00評価後、TaskScore を更新し DailyOverview を再計算する。
- status=done の Task は完了時刻を必須とし、未設定なら保存エラー。
- TaskScore がない Task は「未評価」としてUIが扱う。

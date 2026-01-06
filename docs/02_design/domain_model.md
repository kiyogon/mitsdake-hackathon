---
role: design
depends_on:
  - 01_spec/glossary.md
  - 01_spec/requirements.md
---
# ドメインモデル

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
- title: タスク名（ユーザーが入力）
- category: "仕事" / "プライベート" / "その他"（固定3種）
- status: "active" / "waiting" / "someday" / "done"
- dueType: "overdue" / "today" / "tomorrow" / "week" / "someday"
- estimateMin: 見積もり時間（分）
- priorityScore: 優先度スコア（0-100、今日スコア計算用）
- completionCriteria: 完了条件（AI生成、手動変更不可）
- nextStep: 次の一手（AI生成、手動登録不可）
- created_at, updated_at
- completed_at (optional)
- 不変条件: 親タスク概念は廃止。タスクはフラット構造とする。
- note: nextStep と completionCriteria は「AIで3つを再提案」実行時にAIが生成する。

### TaskScore
- id, user_id, task_id
- impact_score (1-5)
- urgency_score (1-5)
- priority_score (int)
- evaluated_at
- 不変条件: task_id は Task に存在し、user_id が一致する
- 更新タイミング: ユーザーの明示操作で評価モジュールが再計算する

### Memo
- sorted: string（整理済みメモ）
- unsorted: string（未整理メモ）
- note: 境界マーカーは廃止し、タブで整理済み/未整理を切り替える。

### SortingCandidate
- id, user_id
- kind: "task" / "knowledge"
- title: メモから抽出したテキスト
- type: "task" / "knowledge"（AIが提案）
- dueType: "today" / "tomorrow" / "week" / "someday"（タスクの場合）
- status: "pending" / "applied"
- created_at, applied_at

### DailyFocus
- id, user_id
- date
- task_ids[3]（今やる3つ）
- completed_count (0-3)
- needs_update: boolean（再計算が必要かどうか）
- created_at, updated_at
- 不変条件: task_ids の要素は Task.user_id と一致し、重複しない

### KnowledgeItem
- id, user_id
- title: 概要（空の場合はOGPで補完）
- url: URL（任意）
- tags[]: タグIDの配列
- stage: "trial" / "proved"（お試し / 実証済み）
- created_at, updated_at

### Tag
- id
- name: タグ名
- note: デフォルトタグ: コーディング, 画像, 動画, プロンプト, その他AI, 料理, その他

### TodaySchedule（モック用）
- time: 時刻（例: "10:00"）
- title: 予定タイトル
- note: Googleカレンダー連携のモック表示用

### UserProfile
- profileMemo: string（自分の情報メモ）
- profileSummary: string（AI生成の要約）

### AppState（クライアント状態）
- focusTaskId: 集中モード対象タスクID
- focusTimerRunning: boolean
- knowledgeTagFilter: タグフィルター
- knowledgeStageFilter: "all" / "trial" / "proved"（デフォルト: "proved"）
- memoTab: "sorted" / "unsorted"
- todayFocusIds: 今やる3つのタスクID配列
- todayFocusNeedsUpdate: boolean（再計算が必要か）
- categoryFilter: カテゴリフィルター
- settingsTab: "memo" / "summary"

## 関係性
- User 1:N Task / KnowledgeItem / DailyFocus
- Task 1:1 TaskScore（履歴を残す場合は別テーブルを検討）
- DailyFocus 1:1 User/Date
- KnowledgeItem N:N Tag

## データ整合ルール
- DailyFocus は status=active のタスクから今日スコアを計算して task_ids を保持する。
- status=done の Task は completed_at を必須とし、未設定なら保存エラー。
- Task の nextStep と completionCriteria はAI生成のみ許可し、手動入力は不可。
- KnowledgeItem の stage は trial から proved への昇格のみ許可（降格なし）。
- todayFocusNeedsUpdate はタスク完了/追加/削除時に true に設定される。

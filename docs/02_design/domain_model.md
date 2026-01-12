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

### Todo（やること）
- id, user_id
- title: やることタイトル（ユーザーが入力 or AIが整理提案から抽出）
- status: "active" / "completed" / "deleted"
- dueDate: 期限（Date, optional）。メモから自動認識 or 手動設定。任意項目。
- estimateMin: 見積もり時間（分、optional）
- nextStep: 次の一手（AI生成）
- created_at, updated_at
- last_action_at: 最後にアクションがあった日時（自動アーカイブ判定用）
- completed_at (optional): 完了日時
- deleted_at (optional): 削除日時
- 不変条件: 7日間 last_action_at が更新されない場合、自動でアーカイブ（status変更）される。
- note: nextStep は「AIで整理提案」実行時、または「できた」選択時にAIが生成する。

### DailyFocus（3つだけ）
- id, user_id
- date
- todo_ids[3]（今やる3つ）
- created_at, updated_at
- 不変条件: todo_ids の要素は Todo.user_id と一致し、重複しない
- note: AIが「早めに着手すべき」「やりたくなさそう」を優先して選定する。

### RawMemo（雑メモ・未整理）
- id, user_id
- content: string（未整理メモのテキスト）
- updated_at

### SortingCandidate（AI整理提案の候補）
- id, user_id
- original_text: メモから抽出した元テキスト
- kind: "todo" / "note"（AIが提案した種別）
- title: 抽出されたタイトル
- suggested_due_date: 期限（AIが認識した場合、optional）
- status: "pending" / "applied" / "discarded" / "restored"
- created_at, applied_at

### Note（ノート）
- id, user_id
- content: ノート本文
- tags[]: タグIDの配列
- pinned: boolean（ピン止め）
- created_at, updated_at

### Tag
- id, user_id
- name: タグ名
- note: ユーザーが自由に作成・削除できる

### Archive（アーカイブ）
- id, user_id
- todo_id
- title: やることタイトル（コピー）
- status: "completed" / "deleted" / "auto_archived"
- archived_at
- note: 完了/削除/自動アーカイブされたやることの履歴。アーカイブから履歴削除も可能。

### TodaySchedule（Googleカレンダー連携）
- time: 時刻（例: "10:00"）
- title: 予定タイトル
- note: Googleカレンダーから読み取った今日の予定

### UserProfile
- id, user_id
- profileMemo: string（自分の情報メモ: 得意分野、会社タイプ、役割など）
- profileSummary: string（AI生成の要約）
- note: 3つだけ選定にプロファイル情報が活用される。

### AppState（クライアント状態）
- focusTodoId: 集中モード対象やることID
- focusTimerRunning: boolean
- memoTab: "unsorted" / "todo"
- noteListVisible: boolean（PC版ノート画面の左一覧表示）
- settingsTab: "profile" / "summary"
- deviceType: "pc" / "mobile"

## 関係性
- User 1:N Todo / Note / DailyFocus / Archive
- DailyFocus 1:1 User/Date
- Note N:N Tag
- Archive 1:1 Todo（履歴として保持）

## データ整合ルール
- DailyFocus は status=active の Todo から AI が選定して todo_ids を保持する。
- status=completed/deleted の Todo は completed_at/deleted_at を必須とし、未設定なら保存エラー。
- Todo の nextStep はAI生成のみ許可し、手動入力は不可。
- 7日間 last_action_at が更新されない Todo は自動で status="deleted"（自動アーカイブ）となり、Archive に履歴が作成される。
- Archive からの履歴削除は物理削除（完全削除）。

## 廃止されたエンティティ（旧設計）
- Task: Todo に統合
- TaskScore: 廃止（AIプロンプトで選定）
- KnowledgeItem: Note に統合
- Memo.sorted/unsorted: RawMemo に統合（やることタブは Todo を直接参照）

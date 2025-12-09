# API・インターフェース契約
role: core-spec
status: active
priority: medium

## このドキュメントに書くこと / 書かないこと
- 書くこと: 外部サービスや内部APIのエンドポイント、入出力スキーマ、スケジューラなどインターフェースの契約事項。
- 書かないこと: 実装手順や例外ハンドリングのコード詳細、UI文言や画面レイアウト。

## Gemini タスク評価API
- エンドポイント: `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent`
- ヘッダー: `Content-Type: application/json`, `x-goog-api-key: <env>`
- 入力スキーマ（tasks.jsonl相当を統合送信）:
  - tasks: Task[]（status=planned のみ）
  - evaluationDate: ISO8601
  - userContext (任意): completion率や好みのカテゴリ
- 出力スキーマ:
  - evaluated_at: ISO8601
  - tasks_with_scores: [{id, is_two_minute, impact_score, urgency_score, dislike_score, focus_needed, priority_score}]
- エラー時: リトライ最大3回（指数バックオフ）。失敗時は例外を投げ、前回スコアを利用。

## バッチ/スケジューラ
- cron: `0 6 * * *` (Asia/Tokyo)
- 流れ: 未完了タスク取得 → 50件バッチで順次評価 → TaskScore保存 → DailyFocus再計算 → 通知送信。

## データエクスポート
- tasks.jsonl: Task(status=planned)を1行1タスクで出力。
- インポート: tasks_with_scores JSONを取り込み TaskScore を更新。

## Googleカレンダー読み取り
- 認証: Google OAuth 2.0
- 操作: 読み取りのみ。予定取得時にカレンダーIDをラベルとして保持。
- 設定: 複数カレンダー選択を許可。

## UI連携ポイント
- 「整理整頓」操作は MemoDocument を読み取り SortingCandidate を生成し、整理結果プレビューに渡す。
- 「適用」操作は SortingCandidate を Task / KnowledgeItem に反映し、適用済みフラグとトーストを返す。
- 「今すぐ評価」ボタンは evaluateTasks を手動呼び出し、DailyFocus を再計算してメインに反映する。

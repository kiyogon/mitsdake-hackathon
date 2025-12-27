# API・インターフェース契約
role: core-spec
status: active
priority: medium
depends_on: 01_spec/requirements.md, 02_design/domain_model.md, 02_design/technical_architecture.md

## このドキュメントに書くこと / 書かないこと
- 書くこと: 内部サービスや評価モジュールのエンドポイント、入出力スキーマ、スケジューラなどインターフェースの契約事項。
- 書かないこと: 実装手順や例外ハンドリングのコード詳細、UI文言や画面レイアウト。

## 実行環境（アーキテクチャ参照）
- デプロイ: Vercel Functions（フロント/BFF） + Supabase（Postgres + Realtime）。詳細は 02_design/technical_architecture.md。
- リアルタイム: DB 変更イベントは Supabase Realtime が WebSocket 経由で配信する。自前 WebSocket サーバは持たない。

## タスク評価モジュール（外部AI評価）
- エンドポイント: `POST /internal/evaluate-tasks`
- 入力スキーマ:
  - tasks: Task[]（status は active / waiting / someday のみ受理）
  - evaluationDate: ISO8601
- 出力スキーマ:
  - evaluated_at: ISO8601
  - tasks_with_scores: [{id, is_two_minute, impact_score, urgency_score, dislike_score, focus_needed, priority_score}]
- 計算ロジック: LLMは docs/03_prompts/task_evaluation_prompt.md に従って impact/urgency/dislike/focus/priority を返す。priority_score は LLM 出力を保存し、今日スコアは calc-today-focus で別途算出する。
- 更新フロー: ユーザーの明示操作（設定画面の評価実行など）で呼び出し、TaskScore を保存する。DailyFocus はこのタイミングでは更新しない。

## 今日スコア計算ユーティリティ
- 関数: `POST /internal/calc-today-focus`
- 入力:
  - mode: replace | fill（default: replace）
  - current_task_ids: [id | null, id | null, id | null]（mode=fill のとき必須、空き枠は null）
  - tasks_with_scores: [{ task: Task, score: TaskScore }]（未完了のみ）
- 処理:
  - 特徴量を正規化し、ガードレール（24h以内1件確保・合計見積り180分超なら60分以下を混ぜる）を適用する。
  - mode=replace は task_ids[3] を再選定する。
  - mode=fill は current_task_ids を維持し、空き枠のみを上位から補充する（既存の task_id は再選定しない）。
- 出力: { task_ids: [id,id,id], selected_at: ISO8601 }

### 入出力例
- 例: 手動更新（mode=replace）
```json
{
  "mode": "replace",
  "tasks_with_scores": [
    {
      "task": {
        "id": "task-001",
        "status": "active",
        "due_at": "2025-01-20T09:00:00+09:00",
        "estimated_minutes": 45,
        "last_touched_at": "2025-01-18T12:30:00+09:00"
      },
      "score": {
        "impact_score": 4,
        "urgency_score": 3,
        "dislike_score": 1,
        "focus_needed": "high",
        "priority_score": 82
      }
    },
    {
      "task": {
        "id": "task-002",
        "status": "active",
        "due_at": "2025-01-22T09:00:00+09:00",
        "estimated_minutes": 30,
        "last_touched_at": "2025-01-17T08:00:00+09:00"
      },
      "score": {
        "impact_score": 3,
        "urgency_score": 2,
        "dislike_score": 2,
        "focus_needed": "medium",
        "priority_score": 58
      }
    },
    {
      "task": {
        "id": "task-003",
        "status": "waiting",
        "due_at": "2025-01-19T18:00:00+09:00",
        "estimated_minutes": 20,
        "last_touched_at": "2025-01-10T09:00:00+09:00"
      },
      "score": {
        "impact_score": 5,
        "urgency_score": 4,
        "dislike_score": 1,
        "focus_needed": "high",
        "priority_score": 76
      }
    }
  ]
}
```
```json
{
  "task_ids": ["task-001", "task-003", "task-002"],
  "selected_at": "2025-01-19T07:00:00+09:00"
}
```
- 例: 完了後の補充（mode=fill）
```json
{
  "mode": "fill",
  "current_task_ids": ["task-001", "task-002", null],
  "tasks_with_scores": [
    {
      "task": {
        "id": "task-004",
        "status": "active",
        "due_at": "2025-01-20T20:00:00+09:00",
        "estimated_minutes": 15,
        "last_touched_at": "2025-01-18T18:30:00+09:00"
      },
      "score": {
        "impact_score": 2,
        "urgency_score": 4,
        "dislike_score": 1,
        "focus_needed": "low",
        "priority_score": 61
      }
    }
  ]
}
```
```json
{
  "task_ids": ["task-001", "task-002", "task-004"],
  "selected_at": "2025-01-19T09:10:00+09:00"
}
```

## メモ整理
- エンドポイント: `POST /internal/sort-memo`
- 入力: { memo_document_id, body }
- 出力: SortingCandidate[] を生成して返す（kind, content_preview, target_reference を含む）。
- 適用: `POST /internal/apply-candidate` で対象タスク/ナレッジに反映し、status=applied にする。

## UI連携ポイント
- 「整理整頓」操作は MemoDocument を読み取り SortingCandidate を生成し、整理結果プレビューに渡す。
- 「適用」操作は SortingCandidate を Task / KnowledgeItem に反映し、適用済みフラグとトーストを返す。
- 「今日の3つを更新」操作は `calc-today-focus`（mode=replace）を実行して DailyFocus を更新する。
- 「完了した」操作で今日の3つに含まれるタスクが完了した場合は `calc-today-focus`（mode=fill）で空き枠のみ補充する。
- 「メイン表示」時は DailyFocus を読み取り、未設定/不足の場合は空状態を表示する。

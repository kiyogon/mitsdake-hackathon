# API・インターフェース契約
role: core-spec
status: active
priority: medium

## このドキュメントに書くこと / 書かないこと
- 書くこと: 内部サービスや評価モジュールのエンドポイント、入出力スキーマ、スケジューラなどインターフェースの契約事項。
- 書かないこと: 実装手順や例外ハンドリングのコード詳細、UI文言や画面レイアウト。

## タスク評価モジュール（ローカル計算）
- エンドポイント: `POST /internal/evaluate-tasks`
- 入力スキーマ:
  - tasks: Task[]（status は active / waiting / someday のみ受理）
  - evaluationDate: ISO8601
- 出力スキーマ:
  - evaluated_at: ISO8601
  - tasks_with_scores: [{id, is_two_minute, impact_score, urgency_score, dislike_score, focus_needed, priority_score}]
- 計算ロジック: 02_requirements.md の今日スコア用特徴量と重みを用いて priority_score を算出する。waiting の場合は blocked ペナルティを適用。
- 更新フロー: Task の新規作成・更新時に呼び出し、TaskScore を保存した後 DailyFocus を再計算する。

## 今日スコア計算ユーティリティ
- 関数: `POST /internal/calc-today-focus`
- 入力: TaskScore と Task の組み合わせ（未完了のみ）
- 処理: 特徴量を正規化し、ガードレール（24h以内1件確保・合計見積り180分超なら60分以下を混ぜる）を適用して task_ids[3] を返す。
- 出力: { task_ids: [id,id,id], selected_at: ISO8601 }

## メモ整理
- エンドポイント: `POST /internal/sort-memo`
- 入力: { memo_document_id, body }
- 出力: SortingCandidate[] を生成して返す（kind, content_preview, target_reference を含む）。
- 適用: `POST /internal/apply-candidate` で対象タスク/ナレッジに反映し、status=applied にする。

## UI連携ポイント
- 「整理整頓」操作は MemoDocument を読み取り SortingCandidate を生成し、整理結果プレビューに渡す。
- 「適用」操作は SortingCandidate を Task / KnowledgeItem に反映し、適用済みフラグとトーストを返す。
- 「メイン表示」時は `calc-today-focus` を実行して DailyFocus を更新し、理由表示は出さずに3カードを描画する。

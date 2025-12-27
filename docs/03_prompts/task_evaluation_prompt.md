---
role: prompt
status: active
depends_on:
  - 01_spec/requirements.md
  - 02_design/api_contracts.md
---
# タスク評価プロンプト

> 仕様は01_spec/requirements.md と 02_design/api_contracts.md を優先

## このドキュメントに書くこと / 書かないこと
- 書くこと: プロンプトの目的、入出力スキーマ、モデル設定、スコア算出ルールなど生成に必要な指示。
- 書かないこと: アプリ全体の要件やUI仕様の再掲、LLM以外の処理フロー。

## 目的
- 未完了タスクをGoogle Geminiで評価し、優先度算出に必要なスコアを得る。
- 関連: 01_spec/requirements.md の REQ-002、02_design/api_contracts.md

## 入力スキーマ
- tasks: status=active / waiting / someday のタスク配列
  - 各項目: id, title, detail, project, category, time_tag, status, due_at, created_at, time_estimate_min, energy, tags, source(optional)
- userContext (任意): recentCompletionRate, preferredCategories
- evaluationDate: ISO8601

## 出力スキーマ
```json
{
  "evaluated_at": "2025-11-30T06:00:00Z",
  "tasks_with_scores": [
    {
      "id": "t_001",
      "is_two_minute": false,
      "impact_score": 5,
      "urgency_score": 4,
      "dislike_score": 5,
      "focus_needed": "high",
      "priority_score": 20
    }
  ]
}
```

## ルール
- モデル: gemini-1.5-flash（responseMimeType="application/json"）。
- is_two_minute: 見積≤5分かつ単純作業なら true。
- impact_score: 成果インパクト 1-5。主要クライアントや成長/健康に効くものを高評価。
- urgency_score: 期限基準（期限切れ=5、明日〜3日=4、1週間=3、1ヶ月=2、なし=1）。time_tag=today は3〜4。
- dislike_score: 面倒/重い作業は4-5、趣味や軽作業は1-2。
- focus_needed: high/medium/low を作業の集中度で判定。
- priority_score: impact_score*2 + urgency_score + focus_weight(high=2/medium=1/low=0) + dislike_bonus(dislike>=4なら+2)。
- 説明文は出さず、有効なJSONのみを返す。

## エラー扱い
- API失敗時は最大3回リトライし、それでも失敗した場合はエラーを返却し、前回スコアを利用する。

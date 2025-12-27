---
role: guide
status: active
priority: medium
depends_on: []
---
# AGENTS.md

## 目的
- このリポジトリで作業するAI/人間のための短いガイド。

## 参照順（矛盾時）
- `DOCS_INDEX.md` の「参照順（矛盾時）」に従う。

## ドキュメントの役割
- `DOCS_INDEX.md` を参照する。

## 主要な正規値
- Task.status: active / waiting / someday / done
- Task.time_tag: today / this_week / this_month / someday

## 外部連携（MVP）
- Google OAuth（単一ユーザー）
- Google Calendar（読み取り）
- Gemini API（手動評価）

## 運用ルール
- 「今日の3つ」はユーザーの明示的な更新操作でのみ再計算する
- 仕様や方針の変更は docs/90_decisions/decision_log.md に追記する

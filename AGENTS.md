# AGENTS.md
role: agent-guide
status: active
priority: medium

## 目的
- このリポジトリで作業するAI/人間のための短いガイド。

## 参照順（矛盾時）
- docs/01_spec/overview.md の「ドキュメント優先順位」に従う。

## ドキュメントの役割
- 仕様: docs/01_spec/*
- 設計: docs/02_design/*
- 実装計画: docs/04_impl/implementation_plan.md
- テスト計画: docs/05_test/test_plan.md
- 決定ログ: docs/90_decisions/decision_log.md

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

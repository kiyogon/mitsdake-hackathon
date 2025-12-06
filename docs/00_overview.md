# プロダクト概要
role: overview
status: active
priority: low (他ドキュメントと矛盾する場合は03_constraints.mdを優先)

## 目的・タグライン
- プロダクト名: **MITSUDAKE（ミツダケ）**
- タグライン: マルチワーク向けGTD支援PWAアプリケーション
- 目的:
  - タスクの優先順位決定をシステムとLLMに委ね、判断コストを最小化する
  - 収集/処理/整理/レビュー/実行を一貫して回せる単一の作業場を提供する
  - 「思いつき入力3秒・処理5秒・完了1秒」の操作体験を目指す
- 非目的:
  - 複数ユーザー/権限管理（MVP対象外）
  - 外部ドキュメント管理サービス（Notion/Slack等）との自動同期

## 背景
- 仕事/趣味/イベントが並行し、情報が分散しているため「今日何を優先するか」の判断負荷が大きい。
- GTDの原則（2分ルール、重要20%集中など）を組み込んだ自動評価を行い、毎朝6:00に「今日の3つ」を提示する。

## 主要ユーザータイプ
- 複数社と契約するフリーランスや複業ワーカー
- 複数法人の役員/顧問
- 趣味・イベント企画を複数並行する個人

## 提供形態と範囲
- 提供形態: スマホ/PC対応のPWA
- 外部連携（MVP）: Googleカレンダー読み取り、Google Gemini APIによるタスク評価
- 非対象: カレンダー書き込みや外部タスクサービスへの双方向同期

## ドキュメント優先順位（矛盾時の参照順）
1. docs/03_constraints.md
2. docs/02_requirements.md
3. docs/04_domain_model.md
4. docs/05_flows_ui.md
5. docs/06_api_contracts.md
6. docs/01_glossary.md
7. docs/00_overview.md
8. docs/07_prompts/
9. docs/90_decision_log.md（歴史参照）

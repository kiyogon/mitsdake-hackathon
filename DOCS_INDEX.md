---
role: index
status: active
priority: high
depends_on: []
---
# ドキュメント全体像

## 目的
- ディレクトリ構造、各ファイルの役割、参照順の唯一の定義をここに集約する。

## リポジトリ構造（要約）
```
/
├── DOCS_INDEX.md      # ドキュメントの唯一の索引
├── README.md          # プロジェクト概要/セットアップ
├── AGENTS.md          # AI/人間の作業ガイド（索引参照）
├── CLAUDE.md          # AI向け技術ガイド（索引参照）
├── docs/              # 仕様/設計/計画/テスト/決定ログ
└── supabase/          # DB設定・マイグレーション
```

## アプリケーションの配置
- アプリケーションはルート直下に配置する（`src/` は使用しない）。

## メタデータ（必須）
- すべてのドキュメントは YAML Front Matter を持つ。
- 必須キー: role / status / priority / depends_on
- role の値: spec / design / plan / test / prompt / decision / guide / index
- depends_on がない場合は空配列（`depends_on: []`）を設定する。

## フォルダ命名規約
- 01_, 02_, 03_... の連番で並べる。
- 10刻みは使わず、カテゴリ追加時は次の番号を採番する。
- 数字の順序がそのまま読み順になるように保つ。

## ドキュメントマップ（docs/）
### docs/README.md
- docs 配下の入口。詳細は本ファイル（DOCS_INDEX.md）を参照。

### 01_spec（要件定義 / 全員）
- 01_spec/overview.md: プロダクトの位置づけ、目的/非目的、提供範囲の概要。
- 01_spec/glossary.md: 用語定義、例と非例、言葉遣いの統一ルール。
- 01_spec/requirements.md: 機能要件と受入条件（REQ-XXX）。
- 01_spec/constraints.md: 最低限の非機能要件と制約。
- 01_spec/use_cases.md: ユースケース詳細、基本/例外フロー、事後条件。

### 02_design（設計 / 開発者）
- 02_design/domain_model.md: ドメインエンティティ/属性/不変条件。
- 02_design/ui_flows.md: 画面構成、導線、UIの振る舞い。
- 02_design/api_contracts.md: 内部API/評価モジュールのI/F契約。
- 02_design/technical_architecture.md: Vercel + Supabase のアーキテクチャと同期方針。
- 02_design/basic_design.md: 機能/画面/データ/ロジックの全体像。
- 02_design/detailed_design.md: 実装に必要な具体例（擬似コード/設定例/サンプル）。

### 03_prompts（AI評価 / 開発者）
- 03_prompts/task_evaluation_prompt.md: Gemini評価プロンプトと入出力仕様。

### 04_impl（実装計画 / 開発者）
- 04_impl/implementation_plan.md: マイルストーン、作業順序。

### 05_test（テスト / 開発者・QA）
- 05_test/test_plan.md: テスト方針、範囲、実行手順。

### 90_decisions（決定履歴 / 全員）
- 90_decisions/decision_log.md: 重要な決定と理由の要約。

## 記述ガイド（書くこと/書かないこと）
| ファイル | 書くべき内容 | 書かないこと |
| --- | --- | --- |
| 01_spec/overview.md | プロダクト全体の位置づけ、目的/非目的、提供範囲 | 個別機能の詳細仕様やUI遷移、APIスキーマ |
| 01_spec/glossary.md | 用語の定義、例と非例、言葉遣いの統一ルール | 機能要件や設計判断の履歴 |
| 01_spec/requirements.md | 機能要件と受入条件 | 技術的実装案やUI細部の描写 |
| 01_spec/constraints.md | 最低限の非機能要件 | 高度なSLOやコスト試算 |
| 01_spec/use_cases.md | ユースケース詳細、基本/例外フロー | 仕様の細部や実装方針 |
| 02_design/domain_model.md | エンティティ/属性/不変条件などのドメイン構造 | 画面設計やAPIのI/O詳細 |
| 02_design/ui_flows.md | 画面構成、遷移フロー、UI上の振る舞い | バックエンド処理の実装手順 |
| 02_design/api_contracts.md | 内部API・評価モジュールのI/F契約、入出力スキーマ | アプリのUXコピーや設計意図の長文解説 |
| 02_design/basic_design.md | 基本設計の骨子（機能・画面・データ・ロジックの全体像） | 実装レベルのコード例や環境設定の詳細 |
| 02_design/technical_architecture.md | Vercel + Supabase Realtime 前提の技術アーキテクチャ、運用・同期方針 | 画面レイアウトやAPI I/Oの詳細 |
| 02_design/detailed_design.md | 実装に必要な具体例（データ形式、サンプル、擬似コード、設定例） | 全体設計の説明や意思決定の背景 |
| 04_impl/implementation_plan.md | 実装の進め方、マイルストーン、作業順序 | 仕様・設計の確定事項の上書き |
| 05_test/test_plan.md | テスト方針、範囲、観点、実行手順 | 仕様・設計の本文 |
| 03_prompts/task_evaluation_prompt.md | プロンプト本文と入出力の期待値、前提となる仕様参照 | アプリ全体の要件や設計の再掲 |
| 90_decisions/decision_log.md | 重要な決定の記録と理由の要約 | 未確定の議論メモや雑多なリンク集 |

## Supabase（データベース）
- supabase/README.md: DB運用/マイグレーションの手順。
- supabase/migrations/*.sql: DBスキーマ履歴。
- supabase/config.toml: Supabase CLI 設定。

## 参照順（矛盾時）
1. Spec（docs/01_spec/*）
2. Design（docs/02_design/*）
3. Impl/Test（docs/04_impl/*, docs/05_test/*）
4. Prompts（docs/03_prompts/*）
5. Decisions（docs/90_decisions/*）

## 変更の流れ（簡易）
- ドキュメント追加/削除/改名/移動/アーカイブ: `DOCS_INDEX.md` を更新する
- 仕様や方針の変更: docs/01_spec/* と docs/90_decisions/decision_log.md
- 実装/設計の変更: docs/02_design/*

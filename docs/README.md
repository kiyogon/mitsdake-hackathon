---
role: index
depends_on: []
---
# ドキュメント全体像

## 目的
- ディレクトリ構造、各ファイルの役割、参照順の唯一の定義をここに集約する。

## 作業ガイド
- 目的: このリポジトリで作業する AI/人間のための短いガイド。
- 参照順（矛盾時）: 本文末尾の「参照順（矛盾時）」に従う。
- ドキュメントの役割: 「ドキュメントマップ（docs/）」を参照する。
- 運用ルール: 仕様や方針の変更は docs/90_decisions/decision_log.md に追記する

## リポジトリ構造（要約）
```
/
├── README.md              # プロジェクト概要/セットアップ
├── STATUS.md              # プロジェクト状況のサマリ/次アクション
├── CLAUDE.md              # AI向け技術ガイド（索引参照）
├── docs/
│   ├── README.md          # ドキュメントの唯一の索引（本ファイル）
│   ├── 01_spec/           # 要件定義
│   ├── 02_design/         # 設計
│   ├── 03_prompts/        # AI評価プロンプト
│   ├── 04_impl/           # 実装計画
│   ├── 05_test/           # テスト
│   ├── feedback/          # フィードバック管理
│   └── 90_decisions/      # 決定履歴
└── supabase/              # DB設定・マイグレーション
```

## アプリケーションの配置
- アプリケーションはルート直下に配置する（`src/` は使用しない）。

## メタデータ（必須）
- すべてのドキュメントは YAML Front Matter を持つ。
- 必須キー: role / depends_on
- role の値: spec / design / plan / test / prompt / decision / guide / index
- depends_on がない場合は空配列（`depends_on: []`）を設定する。
- status / priority は使用しない（全ドキュメントがアクティブ前提）。

### depends_on のパス表記ルール
- docs/配下のファイル間: `01_spec/requirements.md` のように docs/ を省略した相対パス
- ルートファイルから docs/配下: `docs/README.md` のように完全パス
- 循環依存は禁止（一方向のみ許可）
- 上位カテゴリから下位への参照のみ許可（01_spec から 02_design への依存は不可）

## フォルダ命名規約
- 01_, 02_, 03_... の連番で並べる。
- 10刻みは使わず、カテゴリ追加時は次の番号を採番する。
- 数字の順序がそのまま読み順になるように保つ。
- 90_decisions は「常に末尾に表示」する意図で 90 番台を使用。通常カテゴリと区別し、決定履歴が最後に来ることを保証する。

## ルートファイル
- README.md: プロジェクト概要、セットアップ手順、開発コマンド。
- STATUS.md: プロジェクトの現況サマリ、次のアクション、ブロッカー。
- CLAUDE.md: Claude Code 向け技術ガイド。本索引を参照して作業を進める。

## ドキュメントマップ（docs/）

### docs/README.md
- ドキュメントの唯一の索引（本ファイル）。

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
- 02_design/tech_stack.md: フレームワーク/ライブラリの方針とバージョン管理。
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
| 02_design/tech_stack.md | フレームワーク/ライブラリの方針とバージョン | 仕様の本文やUI詳細 |
| 02_design/detailed_design.md | 実装に必要な具体例（データ形式、サンプル、擬似コード、設定例） | 全体設計の説明や意思決定の背景 |
| 04_impl/implementation_plan.md | 実装の進め方、マイルストーン、作業順序 | 仕様・設計の確定事項の上書き、工数、**実装コード（TypeScript/TSX等）** |
| 05_test/test_plan.md | テスト方針、範囲、観点、実行手順 | 仕様・設計の本文 |
| 03_prompts/task_evaluation_prompt.md | プロンプト本文と入出力の期待値、前提となる仕様参照 | アプリ全体の要件や設計の再掲 |
| 90_decisions/decision_log.md | 重要な決定の記録と理由の要約 | 未確定の議論メモや雑多なリンク集 |

## Supabase（データベース）
- supabase/README.md: DB運用/マイグレーションの手順。
- supabase/migrations/*.sql: DBスキーマ履歴。
- supabase/config.toml: Supabase CLI 設定。

## 実装計画の記述ルール

`04_impl/` 配下の実装計画ファイルには以下のルールを適用する。

### 書くべき内容
- 実装の進め方、マイルストーン、作業順序
- 作成/修正するファイルパスの一覧
- API/関数のシグネチャ（引数・戻り値の型）
- 変更点の概要説明
- 完了条件・テスト項目

### 書かないこと
- **実装コード（TypeScript, TSX, JavaScript 等）は記載しない**
  - コードが計画書と実際の実装で二重管理になり、乖離が発生しやすい
  - 計画書は「何をするか」を示す場であり、「どう実装するか」の詳細コードは実装時に書く
- 仕様・設計の確定事項の上書き

### 例外
- SQLマイグレーションは計画書に記載してもよい（DDL は設計の一部として扱うため）
- AIプロンプトのテンプレートは `03_prompts/` に記載する

## 参照順（矛盾時）
1. Spec（docs/01_spec/*）
2. Design（docs/02_design/*）
3. Impl/Test（docs/04_impl/*, docs/05_test/*）
4. Prompts（docs/03_prompts/*）
5. Decisions（docs/90_decisions/*）

## 変更の流れ（簡易）
- ドキュメント追加/削除/改名/移動/アーカイブ: `docs/README.md` を更新する
- 仕様や方針の変更: docs/01_spec/* と docs/90_decisions/decision_log.md
- 実装/設計の変更: docs/02_design/*

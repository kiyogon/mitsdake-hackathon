# プロダクト概要
role: overview
status: active
priority: low (他ドキュメントと矛盾する場合は01_spec/requirements.md/02_design/domain_model.mdを優先)
depends_on: none

## このドキュメントに書くこと / 書かないこと
- 書くこと: プロダクト全体の位置づけ、優先度の参照順、各ドキュメントの役割と記載範囲のガイド。
- 書かないこと: 個別機能の詳細仕様やUI遷移、APIスキーマなど他ドキュメントで扱う具体的な内容。

## ドキュメント構造と記述ガイド
| ファイル | 書くべき内容 | 書かないこと |
| --- | --- | --- |
| 01_spec/glossary.md | 用語の定義、例と非例、言葉遣いの統一ルール | 機能要件や設計判断の履歴 |
| 01_spec/requirements.md | 機能要件と受入条件 | 技術的実装案やUI細部の描写 |
| 01_spec/constraints.md | 個人開発としての最低限の非機能要件 | 高度なSLOやコスト試算 |
| 01_spec/use_cases.md | 代表的なユースケースと利用シナリオ | 仕様の細部や実装方針 |
| 02_design/domain_model.md | エンティティ/属性/不変条件などのドメイン構造 | 画面設計やAPIのI/O詳細 |
| 02_design/ui_flows.md | 画面構成、遷移フロー、UI上の振る舞い | バックエンド処理の実装手順 |
| 02_design/api_contracts.md | 内部API・評価モジュールのI/F契約、入出力スキーマ | アプリのUXコピーや設計意図の長文解説 |
| 02_design/basic_design.md | 基本設計の骨子（機能・画面・データ・ロジックの全体像） | 実装レベルのコード例や環境設定の詳細 |
| 02_design/technical_architecture.md | Vercel + Supabase Realtime 前提の技術アーキテクチャ、運用・同期方針 | 画面レイアウトやAPI I/Oの詳細 |
| 02_design/detailed_design.md | 実装に必要な具体例（データ形式、サンプル、擬似コード、設定例） | 全体設計の説明や意思決定の背景 |
| 04_impl/implementation_plan.md | 実装の進め方、マイルストーン、作業順序 | 仕様・設計の確定事項の上書き |
| 05_test/test_plan.md | テスト方針、範囲、観点、実行手順 | 仕様・設計の本文 |
| 03_prompts/task_evaluation_prompt.md | プロンプト本文と入出力の期待値、前提となる要件ID | アプリ全体の要件や設計の再掲 |
| 90_decisions/decision_log.md | 重要な決定の記録と理由の要約 | 未確定の議論メモや雑多なリンク集 |

ドキュメント全体の構造（親子まで）は docs/README.md を参照。

## 目的・タグライン
- プロダクト名: **MITSUDAKE（ミツダケ）**
- タグライン: 迷いなく「次の一手」を選べる3タスク集中型アプリ
- 目的:
  - 今日やる「3つだけ」を常に提示し、主役の次の一手に迷わない状態を維持する
  - メモ→整理→タスク/ナレッジ反映を最小UIで回し、思考の滞留を減らす
  - 集中モードで余計な情報を隠し、完了ボタンに集中できる体験を作る
- 非目的:
  - 複数ユーザー/権限管理（単一ユーザー利用のみ）
  - 外部ドキュメントサービスとの同期
  - 外部カレンダーの書き込み/双方向同期（読み取りは許可）

## 背景
- 仕事/趣味/イベントが並行し、情報が分散しているため「今日何を優先するか」の判断負荷が大きい。
- 「3つだけ」のボードを軸に、メモ整理→反映→実行までを一貫させ、常に次の一手が可視になる状態を目指す。

## 主要ユーザータイプ
- 複数案件を抱える個人ワーカーや複業者
- 趣味・イベント企画を複数並行する個人

## 提供形態と範囲
- 提供形態: スマホ/PC対応のシンプルなWebアプリ（PWA要件は課さない）
- 外部連携: MVPから外部カレンダー（読み取り）と外部AI評価APIを利用する

## ドキュメント優先順位（矛盾時の参照順）
1. 01_spec/requirements.md
2. 02_design/domain_model.md
3. 02_design/ui_flows.md
4. 02_design/api_contracts.md
5. 02_design/basic_design.md
6. 02_design/technical_architecture.md
7. 01_spec/constraints.md
8. 01_spec/use_cases.md
9. 01_spec/glossary.md
10. 01_spec/overview.md
11. 02_design/detailed_design.md
12. 04_impl/implementation_plan.md
13. 05_test/test_plan.md
14. 03_prompts/
15. 90_decisions/decision_log.md（歴史参照）

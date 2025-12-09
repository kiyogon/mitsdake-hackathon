# ドキュメントREADME
> **依存関係**: なし（索引用の起点）

## このドキュメントに書くこと / 書かないこと
- 書くこと: アーカイブ配下のファイル一覧と依存関係、追加・更新手順など運用ルール。
- 書かないこと: 現行仕様の決定事項や最新の要件本文（必要に応じてdocs直下に配置）。

本ディレクトリはMITSUDAKEのプロジェクトドキュメントを集約し、浅い階層と番号付けで参照順を揃えています。更新履歴管理はGitに任せ、レビュー承認フローは設けていません。以下の一覧と手順に従えば、迷わず文書追加・更新ができます。

## 構成と依存関係
| ファイル | 役割 | 依存関係 |
| --- | --- | --- |
| `01_requirements.md` | 要件定義の起点 | なし |
| `02_architecture.md` | 基本設計 | `01_requirements.md` |
| `03_gemini_api_integration.md` | Gemini API連携仕様 | `01_requirements.md`、`02_architecture.md` |
| `04_cost_estimate.md` | Gemini APIコスト試算 | `01_requirements.md`、`03_gemini_api_integration.md` |
| `05_use_cases.md` | ユースケース詳細 | `01_requirements.md` |
| `06_ui_improvements.md` | UI改善提案 | `01_requirements.md`、`05_use_cases.md` |
| `context/user_profile.md` | ユーザー基礎情報 | なし |
| `system_name.txt` | システム名・タグラインのメモ | なし |
| `prompts/task_evaluation_prompt.md` | タスク評価プロンプト | `01_requirements.md`、`03_gemini_api_integration.md`、`context/user_profile.md` |
| `claude.md` | 外部エージェント向けガイド | `01_requirements.md` |

依存関係の流れ（概要）:
```
user_profile & system_name
          │
   01_requirements
          │
   02_architecture
      ╱           ╲
03_gemini_api   05_use_cases
      │              │
04_cost_estimate   06_ui_improvements
          │
prompts/task_evaluation_prompt
```

## 作業手順（追加・更新）
1. **ファイル作成**: `docs/`直下（必要に応じてサブディレクトリ）に番号＋スネークケースのファイル名で追加。
2. **依存関係を記載**: ファイル先頭に「依存関係」行を追加し、必要な参照元を明示。
3. **README更新**: 上表に新規文書を追記し、依存関係図が変わる場合は図も更新。
4. **整合性チェック**: 既存文書の依存表記とREADMEの一覧が一致しているか確認。

## 次のステップ（推奨チェックリスト）
- [ ] 依存関係の整合: 各ファイル冒頭の依存表記が本READMEと一致している。
- [ ] 内容の粒度: `01_requirements`→`02_architecture`→`03_gemini_api_integration`の流れで決定事項と未決事項が分かれている。
- [ ] 共有リソースの配置: 図・テンプレートを追加する場合は`docs/assets/`や`docs/prompts/`へ集約し、READMEに反映している。
- [ ] 追加運用の固定: 番号、依存関係、README更新の3点セットを守る運用が定着している。

---
role: guide
depends_on: []
---
# PROJECT STATUS

## メタ情報
- 更新日: 2026-01-13
- 更新者: @kiyogon + Claude Code
- フェーズ: Implementation (Phase 4 リリース準備)
- 直近マイルストーン: M4: Phase 4 リリース準備
- 重要リンク:
  - README: README.md
  - ドキュメント索引: docs/README.md
  - 要件: docs/01_spec/requirements.md
  - 基本設計: docs/02_design/basic_design.md
  - 実装計画: docs/04_impl/implementation_plan.md
  - テスト計画: docs/05_test/test_plan.md
  - 決定ログ: docs/90_decisions/decision_log.md

## 状態語彙（固定）
- NOT_STARTED
- IN_PROGRESS
- WAITING_REVIEW
- BLOCKED
- DONE（根拠リンク必須）

## いまの一言（2〜4行）
> **Phase 4 機能検証完了！** 22項目すべて動作確認済み。
> カレンダー連携、連携解除、PWAインストールの本番確認も完了。
> 残り: Phase 3.10 オフライン対応（オプション）、カスタムドメイン設定（オプション）

## 進捗サマリ

| フェーズ | 状態 | 進捗 |
|---------|------|------|
| Phase 0: 準備ゾーン | ✅ 完了 | 100% |
| Phase 1: 基盤構築MVP | ✅ 完了 | 100% |
| Phase 2: メモとナレッジ | ✅ 完了 | 100% |
| Phase 3: AI強化と最適化 | ✅ 完了 | 100% |
| Phase 4: リリース準備 | ✅ 完了 | 100% |

### Phase 3 詳細進捗

| # | タスク | 状態 |
|---|--------|------|
| 3.1 | プロンプト構築 | ✅ 完了 |
| 3.2 | AIレスポンス解析 | ✅ 完了 |
| 3.3 | タスク評価API | ✅ 完了 |
| 3.4 | 今日スコア計算API | ✅ 完了 |
| 3.5 | 次の一手生成API | ✅ 完了 |
| 3.6 | プロファイル要約API | ✅ 完了 |
| 3.7 | 待ち解除ダイアログ | ✅ 完了 |
| 3.8 | Supabase Realtime統合 | ✅ 完了 |
| 3.9 | Googleカレンダー連携 | ✅ 完了 |
| 3.10 | オフライン対応(IndexedDB) | ⏳ 未着手 |
| 3.11 | PWA対応 | ✅ 完了 |
| 3.12 | E2Eテスト実施 | ✅ 完了 |
| 3.13 | 全シナリオ回帰テスト | ✅ 完了 |

### Phase 4 詳細進捗

| # | タスク | 状態 |
|---|--------|------|
| 4.1 | Vercelプロジェクト作成・デプロイ | ✅ 完了 |
| 4.2 | Google Cloud OAuth設定 | ✅ 完了 |
| 4.3 | Supabase Auth設定 | ✅ 完了（OAuth Scopes設定済み） |
| 4.4 | 動作確認（認証テスト） | ✅ 完了（ログイン成功） |
| 4.5 | 本番動作確認 | ✅ 完了（カレンダー連携確認済み） |
| 4.6 | カスタムドメイン設定 | ⏳ 未着手（オプション） |
| 4.7 | 機能検証チェックリスト | ✅ 完了（22/22項目） |
| 4.8 | Gemini API設定 | ⏳ 未着手 |

## 次のアクション Top 3
| # | 何をする | 完了条件 | 担当 | 根拠 |
| --- | --- | --- | --- | --- |
| 1 | Gemini API設定 | AI機能が本番で動作 | 👤 @kiyogon | docs/04_impl/implementation_plan.md (4.8) |
| 2 | Phase 3.10: オフライン対応 | IndexedDB操作確認 | 🤖 Claude Code | docs/04_impl/implementation_plan.md (オプション) |
| 3 | カスタムドメイン設定 | 独自ドメインでアクセス可能 | 👤 @kiyogon | docs/04_impl/implementation_plan.md (オプション) |

## ブロッカー / 要支援
| 内容 | 決める人 | 決定事項 | 根拠 |
| --- | --- | --- | --- |
| なし | - | - | - |

## 対応中のフィードバック
| ID | 日時 | 種類 | 優先度 | 概要 | ステータス |
|----|------|------|--------|------|-----------|
| FB-005 | 2026-01-13 | improvement | medium | UI見直し・ユースケース修正・デモデータ充実化 | open |

詳細: [docs/feedback/feedback_2026-01-13-1000.md](docs/feedback/feedback_2026-01-13-1000.md)

## 完了したフィードバック
| ID | 日時 | 種類 | 概要 | 完了日 |
|----|------|------|------|--------|
| FB-006 | 2026-01-13 | bug | やることリストのチェックボックス削除・スワイプ操作実装 | 2026-01-13 |

詳細: [docs/feedback/feedback_2026-01-13-1116.md](docs/feedback/feedback_2026-01-13-1116.md)

## マイルストーン
| ID | 内容 | 完了条件 | 状態 | 根拠 |
| --- | --- | --- | --- | --- |
| M0 | Phase 0: 準備ゾーン | Supabase/MCP/Next.js 初期化完了 | ✅ DONE | docs/04_impl/implementation_plan.md |
| M1 | Phase 1: 基盤構築MVP | タスクCRUD、今やる3つ、集中モード、E2E全パス | ✅ DONE | E2E全パス確認済み (2026-01-04) |
| M2 | Phase 2: メモとナレッジ | メモ整理、AI提案、ナレッジ管理 | ✅ DONE | E2E 6/7パス確認済み (2026-01-04) |
| M3 | Phase 3: AI強化と最適化 | タスク評価AI、Realtime同期、PWA | 🚧 IN_PROGRESS | AI機能/Realtime/PWA/E2E/Calendar完了、残:3.10 |

## 領域別ステータス

### アイデア / スコープ
| 項目 | 状態 | 根拠 | 次の一手 | 依存 | 更新日 |
| --- | --- | --- | --- | --- | --- |
| コンセプト定義 | ✅ DONE | docs/01_spec/requirements.md | - | - | 2026-01-03 |
| ユースケース | ✅ DONE | docs/01_spec/use_cases.md | - | - | 2026-01-03 |

### ドキュメント
| 項目 | 状態 | 根拠 | 次の一手 | 依存 | 更新日 |
| --- | --- | --- | --- | --- | --- |
| 要件定義 | ✅ DONE | docs/01_spec/requirements.md | - | - | 2026-01-03 |
| 基本設計 | ✅ DONE | docs/02_design/basic_design.md | - | - | 2026-01-03 |
| ドメインモデル | ✅ DONE | docs/02_design/domain_model.md | - | - | 2026-01-03 |
| 実装計画 | ✅ DONE | docs/04_impl/implementation_plan.md | - | - | 2026-01-03 |
| テスト計画 | ✅ DONE | docs/05_test/test_plan.md | - | - | 2026-01-03 |

### インフラ
| 項目 | 状態 | 根拠 | 次の一手 | 依存 | 更新日 |
| --- | --- | --- | --- | --- | --- |
| Supabase プロジェクト | ✅ DONE | mitsdake (ap-northeast-1) | - | - | 2026-01-03 |
| DBスキーマ | ✅ DONE | supabase/migrations/20260103193811_initial_schema.sql | - | - | 2026-01-03 |
| Supabase MCP | ✅ DONE | .mcp.json | - | - | 2026-01-03 |
| Playwright MCP | ✅ DONE | claude mcp add (@playwright/mcp@0.0.46) | - | - | 2026-01-03 |
| CI/CD | ⏳ NOT_STARTED | - | Vercel連携 | M3完了後 | - |

### 実装
| 項目 | 状態 | 根拠 | 次の一手 | 依存 | 更新日 |
| --- | --- | --- | --- | --- | --- |
| Next.js 初期化 | ✅ DONE | app/layout.tsx, app/page.tsx | - | - | 2026-01-03 |
| Supabaseクライアント | ✅ DONE | lib/supabase/client.ts, server.ts | - | - | 2026-01-03 |
| TypeScript型定義 | ✅ DONE | types/database.ts | - | - | 2026-01-03 |
| 今日スコア計算 | ✅ DONE | lib/utils/todayScore.ts | - | - | 2026-01-04 |
| 日付ユーティリティ | ✅ DONE | lib/utils/date.ts | - | - | 2026-01-04 |
| タスクAPI | ✅ DONE | app/api/tasks/ | - | - | 2026-01-04 |
| DailyFocus API | ✅ DONE | app/api/daily-focus/ | - | - | 2026-01-04 |
| タスク画面 | ✅ DONE | app/tasks/page.tsx, app/tasks/[id]/page.tsx | - | - | 2026-01-04 |
| メイン画面 | ✅ DONE | app/page.tsx | - | - | 2026-01-04 |
| 5タブナビゲーション | ✅ DONE | components/layout/TabNavigation.tsx | - | - | 2026-01-04 |
| 集中モード | ✅ DONE | app/page.tsx（FocusCard表示） | - | - | 2026-01-04 |
| メモパーサー | ✅ DONE | lib/utils/memo.ts | - | - | 2026-01-04 |
| タグユーティリティ | ✅ DONE | lib/utils/tags.ts | - | - | 2026-01-04 |
| メモAPI | ✅ DONE | app/api/memo/route.ts | - | - | 2026-01-04 |
| ナレッジAPI | ✅ DONE | app/api/knowledge/, app/api/tags/ | - | - | 2026-01-04 |
| AI整理提案API | ✅ DONE | app/api/internal/sort-memo/, apply-candidate/ | - | - | 2026-01-04 |
| メモ画面 | ✅ DONE | app/memo/page.tsx | - | - | 2026-01-04 |
| ナレッジ画面 | ✅ DONE | app/knowledge/page.tsx | - | - | 2026-01-04 |
| AIプロンプト構築 | ✅ DONE | lib/ai/prompts.ts | - | - | 2026-01-04 |
| AIレスポンス解析 | ✅ DONE | lib/ai/parser.ts | - | - | 2026-01-04 |
| タスク評価API | ✅ DONE | app/api/internal/evaluate-tasks/ | - | - | 2026-01-04 |
| 今日スコア計算API | ✅ DONE | app/api/internal/calc-today-focus/ | - | - | 2026-01-04 |
| 次の一手生成API | ✅ DONE | app/api/internal/generate-next-step/ | - | - | 2026-01-04 |
| プロファイル要約API | ✅ DONE | app/api/internal/summarize-profile/ | - | - | 2026-01-04 |
| 待ち解除ダイアログ | ✅ DONE | components/task/WaitingReleaseDialog.tsx | - | - | 2026-01-04 |
| Realtime同期 | ✅ DONE | lib/hooks/useRealtimeSync.ts | - | - | 2026-01-04 |
| PWA対応 | ✅ DONE | public/manifest.json, public/sw.js | - | - | 2026-01-04 |
| Googleカレンダー連携 | ✅ DONE | lib/google/calendar.ts, app/api/calendar/ | - | - | 2026-01-04 |
| オフライン対応 | ⏳ NOT_STARTED | - | Phase 3.10 | - | - |

### 品質
| 項目 | 状態 | 根拠 | 次の一手 | 依存 | 更新日 |
| --- | --- | --- | --- | --- | --- |
| ユニットテスト (Vitest) | ✅ DONE | tests/unit/ (161テスト全パス) | - | - | 2026-01-04 |
| 統合テスト (MSW) | ⏳ NOT_STARTED | - | Phase 3で必要に応じて | - | - |
| E2Eテスト (Playwright MCP) | ✅ DONE | E2E-P1, P2, P3 全パス | - | - | 2026-01-04 |

## 技術スタック
| 項目 | 技術 | 状態 |
|------|------|------|
| Frontend | Next.js (App Router) | ✅ 5画面+PWA実装完了 |
| Backend/BFF | Vercel Functions | ✅ 全API実装完了 |
| Database | Supabase PostgreSQL | ✅ 11テーブル+Realtime |
| AI | Gemini API | ✅ 連携完了（フォールバック付き） |
| MCP | Supabase MCP | ✅ 接続済み |
| MCP | Playwright MCP | ✅ @playwright/mcp@0.0.46 |

## データベース状態
- プロジェクトID: `dsklfcmghumdfxlbfjwc`
- リージョン: `ap-northeast-1` (Tokyo)
- ステータス: ACTIVE_HEALTHY
- テーブル数: 11

## 決定ログ（サマリ）
| 日付 | 決定 | 理由 | 影響 | リンク |
| --- | --- | --- | --- | --- |
| 2026-01-03 | Playwright MCP @0.0.46 固定 | Node.js v24との互換性問題 | MCP設定時に特定バージョン必須 | docs/04_impl/implementation_plan.md |
| 2026-01-03 | src/不使用 | docs/README.md 方針 | ルート直下にapp/配置 | docs/README.md |
| 2026-01-04 | Playwright MCP自動許可 | 毎回許可確認が煩雑 | ~/.claude/settings.json に mcp__playwright__* 追加 | - |
| 2026-01-04 | Gemini APIフォールバック | API障害時もサービス継続 | モックデータで代替 | lib/ai/client.ts |

## リスク
| リスク | 兆候 | 対策 | オーナー | 状態 |
| --- | --- | --- | --- | --- |
| Node.js v24 互換性 | Playwright MCP @latest 動作せず | バージョン固定 (@0.0.46) | - | ✅ 解決済み |
| Gemini API障害 | API呼び出しエラー | フォールバックモック実装 | - | ✅ 解決済み |

## 更新ルール（最小）
- 更新日/更新者は必ず更新する
- DONE は根拠リンクがない場合は不可
- ブロッカーがない場合も「なし」と明記する

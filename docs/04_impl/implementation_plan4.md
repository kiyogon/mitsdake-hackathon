---
role: plan
depends_on:
  - 04_impl/implementation_plan3.md
  - feedback/feedback_2026-01-12-1842.md
---
# 実装計画 Phase 4: パフォーマンス改善

> **作成日**: 2026-01-22
> **前提**: [implementation_plan3.md](./implementation_plan3.md) の Phase 15-20 を基盤とする
> **対象**: feedback_2026-01-12-1842.md に基づくパフォーマンス改善

## 凡例

- 👤 = 人間が実施
- 🤖 = Claude Codeが実施

---

## 概要

### 目標

画面遷移時間を **1.5-2秒 → 500-700ms** に短縮（約3倍改善）

### 調査結果サマリー

| 項目 | 問題 | 重大度 | 改善効果 |
|------|------|--------|---------|
| Promise.all 化 | 5つのAPIが逐次実行 | 🔴 高 | 40-50% |
| Realtime 過度リッスン | 全データ再取得トリガー | 🔴 高 | 70%削減 |
| N+1 クエリ (evaluate-tasks) | ループ内upsert | 🟡 中 | 60% |
| React Query 未使用 (v1) | 手動キャッシング | 🟡 中 | 30-40% |
| SELECT * 使用 | 不要フィールド含む | 🟢 低 | 5-10% |

---

## Phase 21: 高優先度改善

### 21.1 Promise.all化（API並列呼び出し）

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 21.1.1 | app/page.tsx - fetchData内の5つのfetchをPromise.allに変更 | 🤖 | 並列実行確認 | ✅ |
| 21.1.2 | app/tasks/page.tsx - 同様にPromise.all化 | 🤖 | 並列実行確認 | ✅ (API1つのみ) |
| 21.1.3 | app/knowledge/page.tsx - 同様にPromise.all化 | 🤖 | 並列実行確認 | ✅ (現状維持) |

**対象ファイル**:
- `app/page.tsx` (fetchData関数)
- `app/tasks/page.tsx`
- `app/knowledge/page.tsx`

### 21.2 Realtimeバッチ処理（デバウンス導入）

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 21.2.1 | lib/hooks/useRealtimeSync.ts - デバウンス関数追加 | 🤖 | 500msデバウンス | ✅ |
| 21.2.2 | useMainPageRealtime - デバウンス適用 | 🤖 | 連続イベント統合 | ✅ |
| 21.2.3 | useMemoPageRealtime - デバウンス適用 | 🤖 | 連続イベント統合 | ✅ |

**対象ファイル**:
- `lib/hooks/useRealtimeSync.ts`

### 21.3 N+1クエリ削除（バッチupsert）

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 21.3.1 | api/internal/evaluate-tasks - ループupsertをバッチupsertに変更 | 🤖 | 単一クエリ化 | ✅ |
| 21.3.2 | api/internal/calc-today-focus - ループupdateを並列updateに変更 | 🤖 | 並列実行化 | ✅ |

**対象ファイル**:
- `app/api/internal/evaluate-tasks/route.ts`
- `app/api/internal/calc-today-focus/route.ts`

---

## Phase 22: 中優先度改善

### 22.1 React Query 移行

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.1.1 | app/page.tsx - React Query hooks使用に変更 | 🤖 | キャッシュ動作確認 | ✅ |
| 22.1.2 | app/memo/page.tsx - React Query hooks使用に変更 | 🤖 | キャッシュ動作確認 | ✅ |
| 22.1.3 | app/tasks/page.tsx - React Query hooks使用に変更 | 🤖 | キャッシュ動作確認 | ✅ |
| 22.1.4 | app/knowledge/page.tsx - React Query hooks使用に変更 | 🤖 | キャッシュ動作確認 | ✅ |
| 22.1.5 | lib/hooks/use-queries-v2.ts - V1 API hooks追加 | 🤖 | 全ページ対応 | ✅ |

**対象ファイル**:
- `app/page.tsx` ✅
- `app/memo/page.tsx` ✅
- `app/tasks/page.tsx` ✅
- `app/knowledge/page.tsx` ✅
- `lib/hooks/use-queries-v2.ts` ✅

### 22.2 Zustand状態管理活用

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.2.1 | lib/store/app-store.ts - グローバル状態定義 | 🤖 | store作成 | ❌ |
| 22.2.2 | 各ページコンポーネント - store連携 | 🤖 | 状態共有確認 | ❌ |

**対象ファイル**:
- `lib/store/app-store.ts` (新規作成)

---

## Phase 22.3: 追加パフォーマンス改善

### 22.3.1 calc-today-focus AI生成バックグラウンド化

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.3.1 | calc-today-focus - AI生成を非同期バックグラウンド化 | 🤖 | レスポンス1秒以下 | ✅ |

### 22.3.2 プリフェッチ導入

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.3.2 | app/page.tsx - tasks ページデータをプリフェッチ | 🤖 | キャッシュヒット確認 | ✅ |

### 22.3.3 invalidateQueries 最適化

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.3.3a | app/page.tsx - await 除去 | 🤖 | 即時UI更新 | ✅ |
| 22.3.3b | app/memo/page.tsx - await 除去 | 🤖 | 即時UI更新 | ✅ |
| 22.3.3c | app/tasks/page.tsx - await 除去 | 🤖 | 即時UI更新 | ✅ |
| 22.3.3d | app/knowledge/page.tsx - await 除去 | 🤖 | 即時UI更新 | ✅ |

### 22.3.4 ノートページ React Query 移行

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 22.3.4a | lib/hooks/use-queries-v2.ts - useV1Notes hook追加 | 🤖 | hook作成 | ✅ |
| 22.3.4b | app/notes/page.tsx - React Query使用に変更 | 🤖 | キャッシュ動作確認 | ✅ |

**対象ファイル**:
- `lib/hooks/use-queries-v2.ts`
- `app/notes/page.tsx`

---

## Phase 23: 低優先度改善

### 23.1 next.config最適化

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 23.1.1 | next.config.ts - compress, optimizePackageImports設定 | 🤖 | ビルド成功 | ✅ |

**対象ファイル**:
- `next.config.ts`

### 23.2 SELECT最適化

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 23.2.1 | api/daily-focus/route.ts - select('*')を必要フィールドのみに変更 | 🤖 | 動作確認 | ✅ |
| 23.2.2 | api/tasks/route.ts - 同様に最適化 | 🤖 | 動作確認 | ✅ |
| 23.2.3 | api/tasks/[id]/route.ts - 同様に最適化 | 🤖 | 動作確認 | ✅ |

**対象ファイル**:
- `app/api/daily-focus/route.ts`
- `app/api/tasks/route.ts`
- `app/api/tasks/[id]/route.ts`

---

## 実装順序

| Phase | 内容 | 推定改善効果 | 状態 |
|-------|------|-------------|------|
| Phase 21 | 高優先度改善 | 60-70% | ✅ 完了 |
| Phase 22.1 | React Query 移行 | 20-30% | ✅ 完了 |
| Phase 22.3 | 追加パフォーマンス改善 | 50%+ | ✅ 完了 |
| Phase 22.2 | Zustand状態管理 | 10% (UX) | ⏸️ 保留（React Queryで十分） |
| Phase 23 | 低優先度改善 | 5-10% | ✅ 完了 |

---

## 検証方法

### 開発環境での計測

1. Chrome DevTools Network タブで画面遷移時間を計測
2. Before/After 比較で改善効果を確認

### 動作確認項目

| 確認項目 | 期待値 | 実施者 | 状態 |
|---------|--------|--------|------|
| 3つだけ画面の初期表示 | 500-700ms以下 | 👤 | ❌ |
| メモ画面への遷移 | 500ms以下 | 👤 | ❌ |
| Realtime更新時の挙動 | 連続イベントが統合される | 👤 | ❌ |
| キャッシュヒット確認 | 2回目アクセスが高速化 | 👤 | ❌ |

---

## 完了条件

### 機能要件
- [ ] 画面遷移時間が 500-700ms 以下
- [ ] Realtimeイベント発火時のAPI呼び出し回数が削減
- [ ] N+1クエリが解消
- [ ] React Query キャッシュが有効動作

### 非機能要件
- [ ] 既存機能にリグレッションがない
- [ ] ビルドが成功する

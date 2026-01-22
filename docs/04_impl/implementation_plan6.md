---
role: plan
depends_on:
  - 04_impl/implementation_plan5.md
---
# 実装計画 Phase 6: 技術的負債解消リファクタリング

> **作成日**: 2026-01-22
> **前提**: [implementation_plan5.md](./implementation_plan5.md) のPhase 24-32を基盤とする
> **目的**: コードベースの品質向上、保守性向上、技術的負債の解消
> **優先度**: P0-P3（P0が最優先）

## 凡例

- 👤 = 人間が実施
- 🤖 = Claude Codeが実施
- P0 = 必須（リリース前に対応）
- P1 = 重要（次リリースまでに対応）
- P2 = 推奨（余裕があれば対応）
- P3 = 将来検討

---

## 概要

### 調査で発見された問題

| カテゴリ | 問題数 | 影響 |
|----------|--------|------|
| コードの重複 | 5箇所以上 | 保守性低下、バグ混入リスク |
| アーキテクチャ混乱 | 3箇所 | 開発速度低下、新規参入障壁 |
| 型安全性不足 | 5箇所 | ランタイムエラーリスク |
| パフォーマンス | 4箇所 | UX低下 |
| テストカバレッジ | 全体 | リグレッションリスク |

---

## Phase 33: 日付ユーティリティ統一 [P0]

### 問題

期限計算ロジック（`computeDueType`, `computeDueDate`）が4ファイルで独立実装されている：
- `/app/api/tasks/route.ts` (6-40行目)
- `/app/api/tasks/[id]/route.ts` (8-44行目)
- `/app/api/internal/sort-memo/route.ts` (63-81行目)
- `/app/page.tsx` (192-204行目: `getDueTypeFromDate`)

### 解決策

`/lib/utils/due-date.ts` に統一ユーティリティを作成し、全ファイルから参照

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 33.1.1 | `/lib/utils/due-date.ts` 作成 | 🤖 | 型定義付きで実装 | ✅ |
| 33.1.2 | `computeDueType(dueDate: string | null | undefined): DueType` | 🤖 | 単体テスト付き | ✅ |
| 33.1.3 | `computeDueDate(dueType: DueType): string | null` | 🤖 | 単体テスト付き | ✅ |
| 33.1.4 | `getDueLabel(dueType: DueType): string` | 🤖 | 表示用ラベル | ✅ |
| 33.1.5 | `getDueClass(dueType: DueType): string` | 🤖 | CSSクラス名 | ✅ |
| 33.1.6 | 4ファイルのコードを統一ユーティリティに置換 | 🤖 | 重複コード削除 | ✅ |
| 33.1.7 | 単体テスト作成 | 🤖 | vitest実行成功 | ✅ |

**型定義**:
```typescript
// lib/utils/due-date.ts
export type DueType = 'overdue' | 'today' | 'tomorrow' | 'week' | 'someday';

export function computeDueType(dueDate: string | null | undefined): DueType;
export function computeDueDate(dueType: DueType): string | null;
export function getDueLabel(dueType: DueType): string;
export function getDueClass(dueType: DueType): string;
```

---

## Phase 34: Task/Todo型統一 [P0]

### 問題

- `/api/tasks` は実際には `todos` テーブルを読み込む
- Task型定義（types/database.ts:219-274）とTodo型定義（677-715）が共存
- 変換処理（`convertTodoToTask`）が複数箇所に散在
- フロントエンドで `status: "done"` を送信するが、DBは `"completed"` を期待

### 解決策

1. 型変換層を統一
2. API層でフロントエンドとDB間のマッピングを一元管理
3. 将来的に `/api/tasks` を非推奨化し `/api/v2/todos` に移行

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 34.1.1 | `/lib/utils/task-todo-converter.ts` 作成 | 🤖 | 型定義付き | ❌ |
| 34.1.2 | `convertTodoToTask(todo: Todo): Task` | 🤖 | 一元化 | ❌ |
| 34.1.3 | `convertTaskToTodo(task: Partial<Task>): Partial<Todo>` | 🤖 | 一元化 | ❌ |
| 34.1.4 | `normalizeStatus(status: string): TodoStatus` | 🤖 | done→completed変換 | ❌ |
| 34.1.5 | API層（route.ts, [id]/route.ts）のコード置換 | 🤖 | 重複削除 | ❌ |
| 34.1.6 | 型エラー修正 | 🤖 | tsc成功 | ❌ |

**型定義**:
```typescript
// lib/utils/task-todo-converter.ts
import { Task, Todo, TodoStatus } from '@/types/database';

export function convertTodoToTask(todo: Todo): Task;
export function convertTaskToTodo(task: Partial<Task>): Partial<Todo>;
export function normalizeStatus(status: string): TodoStatus; // done→completed
```

---

## Phase 35: app/page.tsx 分割 [P1]

### 問題

- 1,279行の巨大ファイル
- 15+ useState、11 useEffect
- 責務過多：状態管理、API呼び出し、スワイプ検出、メモ編集、etc.

### 解決策

機能ごとにカスタムフックとコンポーネントに分割

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 35.1.1 | `hooks/useTodoSwipe.ts` 作成（スワイプロジック分離） | 🤖 | 604-703行目の分離 | ❌ |
| 35.1.2 | `hooks/useMemoAutoSave.ts` 作成（メモ自動保存） | 🤖 | 298-323行目の分離 | ❌ |
| 35.1.3 | `hooks/useTaskDetailModal.ts` 作成（モーダル状態管理） | 🤖 | 262-267行目の分離 | ❌ |
| 35.1.4 | `components/home/TaskDetailModal.tsx` 作成 | 🤖 | 1141-1245行目の分離 | ❌ |
| 35.1.5 | `components/home/MemoSortingUI.tsx` 作成 | 🤖 | 797-846行目の分離 | ❌ |
| 35.1.6 | `components/home/TodoListPanel.tsx` 作成 | 🤖 | 左側パネルの分離 | ❌ |
| 35.1.7 | app/page.tsx をリファクタリング | 🤖 | 500行以下に削減 | ❌ |

**分割後の構造**:
```
app/page.tsx (500行以下)
├── components/home/
│   ├── TaskDetailModal.tsx
│   ├── MemoSortingUI.tsx
│   ├── TodoListPanel.tsx
│   └── FocusCard.tsx (既存)
└── hooks/
    ├── useTodoSwipe.ts
    ├── useMemoAutoSave.ts
    └── useTaskDetailModal.ts
```

---

## Phase 36: API統一方針 [P1]

### 問題

- V1 API（`/api/tasks`）とV2 API（`/api/v2/todos`）が並存
- `use-queries-v2.ts` でV1 APIを使用しながらカスタム fetch も混在
- 型定義がインラインで重複

### 解決策

1. 新規開発はV2 API使用を推奨
2. V1 APIは互換性維持のため残すが、内部実装をV2に委譲
3. Response型を`types/api-responses.ts`に集約（DB型とは別管理）

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 36.1.1 | `types/api-responses.ts` 作成 | 🤖 | API応答型を集約 | ❌ |
| 36.1.2 | V1DailyFocusResponse等をtypes/に移動 | 🤖 | use-queries-v2.tsからexport | ❌ |
| 36.1.3 | V1 APIの@deprecatedコメント追加 | 🤖 | 移行促進 | ❌ |
| 36.1.4 | READMEにAPI使い分けガイド追加 | 🤖 | 開発者向けドキュメント | ❌ |

---

## Phase 37: 型安全性強化 [P2]

### 問題

- `Record<string, unknown>` を多用
- キャスト多用: `as string | null`, `as string[]`
- インラインインターフェース（再利用不可）

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 37.1.1 | `Record<string, unknown>` を適切な型に置換 | 🤖 | route.ts等 | ❌ |
| 37.1.2 | 不要なキャストを削除 | 🤖 | 型推論活用 | ❌ |
| 37.1.3 | インラインインターフェースをtypes/に移動 | 🤖 | CalendarEvent, SortingCandidate等 | ❌ |
| 37.1.4 | tscのstrictモード有効化確認 | 🤖 | tsconfig.json確認 | ❌ |

---

## Phase 38: パフォーマンス改善 [P2]

### 問題

- focusSlotsUnfiltered が毎フレーム再計算
- getDueTypeFromDate がtodos.map内で毎回呼び出し
- デバウンス実装が重複
- fetchData()が全クエリを即座にinvalidate（キャッシュ無効化）

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 38.1.1 | `hooks/useDebounce.ts` 作成 | 🤖 | 汎用デバウンスフック | ❌ |
| 38.1.2 | メモ保存・タスク編集をuseDebounce化 | 🤖 | 重複削除 | ❌ |
| 38.1.3 | useMemo追加（focusSlots計算） | 🤖 | 再計算防止 | ❌ |
| 38.1.4 | invalidateQueries の精密化 | 🤖 | 必要なクエリのみ無効化 | ❌ |

**useDebounce実装**:
```typescript
// hooks/useDebounce.ts
export function useDebounce<T>(value: T, delay: number): T;
export function useDebouncedCallback(
  callback: () => void,
  delay: number
): () => void;
```

---

## Phase 39: ユニットテスト追加 [P2]

### 問題

- ロジック層に単体テストなし
- スコア計算、日付計算がテスト対象外
- リグレッションリスクが高い

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 39.1.1 | vitest設定確認・更新 | 🤖 | 既存vitest.config.tsの設定確認 | ❌ |
| 39.1.2 | `lib/utils/todayScore.test.ts` 作成 | 🤖 | selectTodayTasks, calcTaskScoreテスト | ❌ |
| 39.1.3 | `lib/utils/date.test.ts` 作成 | 🤖 | todayString, daysSinceTouchedテスト | ❌ |
| 39.1.4 | _(Phase 33.1.7に統合済み)_ | - | - | ✅ |
| 39.1.5 | `lib/utils/task-todo-converter.test.ts` 作成 | 🤖 | 変換処理テスト | ❌ |
| 39.1.6 | package.jsonにtestスクリプト追加 | 🤖 | npm test実行可能 | ❌ |

**テスト対象の優先度**:
1. スコア計算（Guardrailロジック）
2. 日付計算（timezone依存）
3. 型変換（Task↔Todo）

---

## Phase 40: デバウンス・キャッシュ戦略統一 [P3]

### 問題

- デバウンス値が散らばり（500ms, 1000ms）
- staleTime: 30秒だが、fetchData()で即座に無効化
- キャッシュが活かされていない

### タスク

| # | タスク | 実施者 | 完了条件 | 状態 |
|---|--------|--------|---------|------|
| 40.1.1 | `lib/constants/timing.ts` 作成 | 🤖 | DEBOUNCE_MS, STALE_TIME等を定義 | ❌ |
| 40.1.2 | デバウンス値を定数参照に統一 | 🤖 | ハードコード削除 | ❌ |
| 40.1.3 | キャッシュ無効化戦略の見直し | 🤖 | 必要時のみinvalidate | ❌ |
| 40.1.4 | React Query DevTools導入 | 🤖 | 開発時のキャッシュ可視化 | ❌ |

---

## 実装順序（推奨）

| Phase | 優先度 | 内容 | 工数 | 依存 |
|-------|--------|------|------|------|
| Phase 33 | P0 | 日付ユーティリティ統一 | 小 | なし |
| Phase 34 | P0 | Task/Todo型統一 | 中 | なし |
| Phase 35 | P1 | app/page.tsx分割 | 大 | Phase 34 |
| Phase 36 | P1 | API統一方針 | 中 | Phase 34 |
| Phase 37 | P2 | 型安全性強化 | 小 | Phase 34 |
| Phase 38 | P2 | パフォーマンス改善 | 中 | Phase 35 |
| Phase 39 | P2 | ユニットテスト追加 | 中 | Phase 33, 34 |
| Phase 40 | P3 | デバウンス・キャッシュ戦略 | 小 | Phase 38 |

**推奨実行順序**: Phase 33 → Phase 34 → Phase 39 → Phase 35 → Phase 36 → Phase 37 → Phase 38 → Phase 40

---

## 完了条件

### P0（必須）
- [x] E2Eテスト14件全パス済み（2026-01-22時点）
- [x] 日付計算ロジックが1箇所に統一（Phase 33完了: 2026-01-23）
- [ ] Task/Todo変換が1箇所に統一
- [x] 既存機能にリグレッションなし（E2E 14件パス確認）

### P1（重要）
- [ ] app/page.tsxが500行以下
- [ ] API使い分けガイドが存在
- [ ] カスタムフック3つ以上作成

### P2（推奨）
- [ ] vitest設定完了
- [ ] スコア計算の単体テストカバレッジ80%以上
- [ ] 型安全性向上（any, unknown削減）

### P3（将来）
- [ ] タイミング定数が集約
- [ ] React Query DevTools導入

---

## リスク・注意事項

1. **リグレッションリスク**: 各Phase完了後にE2Eテストを実行して確認
2. **Phase 35の工数**: app/page.tsx分割は影響範囲が大きいため、段階的に実施
3. **V1/V2 API混在**: 急激な移行は避け、互換性を維持しながら段階的に移行
4. **タイムゾーン**: 日付計算はAsia/Tokyo前提、テストでもタイムゾーン考慮

---

## 参考情報

### 現在のコードベース統計（2026-01-22時点）

| ファイル | 行数 | 問題 |
|----------|------|------|
| app/page.tsx | 1,279行 | 巨大すぎる |
| lib/hooks/use-queries-v2.ts | 525行 | 型定義重複 |
| app/api/tasks/route.ts | 180行 | 変換ロジック重複 |
| app/api/tasks/[id]/route.ts | 216行 | 変換ロジック重複 |

### E2Eテスト状況

- smoke.spec.ts: 6テスト（認証済み4件、未認証2件）
- data-operations.spec.ts: 8テスト（雑メモ1件、やること4件、設定2件）
- **全14テスト通過済み**（2026-01-22時点）

---

## Codex Review 結果（2026-01-22）

OpenAI Codex CLI によるセカンドオピニオンを実施。以下の不整合を検出・修正済み。

### 検出された不整合（6件）

| # | 問題 | 修正内容 |
|---|------|---------|
| 1 | computeDueType引数型の不一致（57行 vs 69行） | `string \| null \| undefined` に統一 |
| 2 | convertTaskToTodo引数型の不一致（98行 vs 108行） | `Partial<Task>` に統一 |
| 3 | API Response型の配置場所が矛盾（165-167行 vs 173行） | `types/api-responses.ts` に統一 |
| 4 | 重複コード箇所数のカウント不一致（概要表 vs 詳細） | 「5箇所以上」に修正 |
| 5 | テスト作成タスクの重複（Phase 33 vs Phase 39） | Phase 39.1.4をPhase 33.1.7に統合 |
| 6 | vitest.config.ts作成タスク（既存ファイル） | 「設定確認・更新」に修正 |

**レビュー実行コマンド**:
```bash
codex exec --skip-git-repo-check -C . "docs/04_impl/implementation_plan6.md を読んで矛盾点・不整合を洗い出してください"
```

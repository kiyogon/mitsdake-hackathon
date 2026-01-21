---
role: feedback
depends_on: []
status: resolved
priority: medium
type: bug
---

# フィードバック

**日時**: 2026-01-22
**報告者**: E2Eテスト自動検出
**優先度**: medium
**種類**: bug

## 概要

E2Eテスト実装時に発見されたAPI実装の課題。やること（todos）詳細ページで見積もり時間（estimate_min）が更新できない。

## 詳細

### 現象・要望
- やること詳細ページで見積もり時間を編集して保存しても、DBに反映されない
- フロントエンドは`estimate_min`をAPIに送信しているが、APIが無視している

### 現在の実装（app/api/tasks/[id]/route.ts:117-145）
```typescript
// 更新可能なフィールドのみ抽出
const updateData: Record<string, unknown> = {};

if (body.title !== undefined) updateData.title = body.title.trim();
if (body.status !== undefined) {
  // ...status処理
}

// due_typeが指定されたらdue_dateに変換
if (body.due_type !== undefined) {
  updateData.due_date = computeDueDate(body.due_type);
}

if (body.next_step !== undefined) updateData.next_step = body.next_step;

// ⚠️ estimate_min の処理が欠落している
```

### フロントエンドの実装（app/tasks/[id]/page.tsx:81-87）
```typescript
body: JSON.stringify({
  title: title.trim(),
  category,
  estimate_min: estimateMin === "" ? null : estimateMin,  // 送信している
  due_type: dueType,
  status,
}),
```

### 期待動作
- 見積もり時間を編集して保存すると、DBのestimate_minが更新される

## 影響範囲

- `app/api/tasks/[id]/route.ts` - PUT処理
- やること詳細編集機能

## 対応方針（Claudeが記入）

### 原因分析
- APIのPUT処理で`estimate_min`フィールドの更新処理が実装されていない
- `todos`テーブルには`estimate_min`カラムが存在する（DB確認済み）

### 対応内容
| 優先度 | 項目 | 対応内容 | ファイル |
|--------|------|---------|---------|
| 1 | estimate_min更新追加 | APIのPUT処理にestimate_min更新を追加 | app/api/tasks/[id]/route.ts |

### 修正案
```typescript
// app/api/tasks/[id]/route.ts の PUT 関数内に追加
if (body.estimate_min !== undefined) {
  updateData.estimate_min = body.estimate_min;
}
```

### 確認方法
- やること詳細ページで見積もり時間を編集
- 保存後、DBで値が更新されていることを確認
- E2Eテストで検証可能

## 関連情報

### テスト実装済み
- `tests/e2e/data-operations.spec.ts` にテストケースあり（現在はestimate_min検証をスキップ）

### 発見経緯
- E2Eテスト作成時に`tasks`テーブルと`todos`テーブルの不一致を調査中に発見
- 詳細ページの編集テストで見積もり時間が更新されないことを確認

### 変更したファイル
1. **app/api/tasks/[id]/route.ts** - PUT処理にestimate_min更新を追加、GET処理でestimate_minをDBから取得するよう修正

### 確認済み
- E2Eテスト（tests/e2e/data-operations.spec.ts）で見積もり時間の更新が正常に動作することを確認

## ステータス履歴

| 日時 | ステータス | 備考 |
|------|-----------|------|
| 2026-01-22 | open | E2Eテスト実装時に発見 |
| 2026-01-22 | resolved | API修正完了、E2Eテストで検証済み |

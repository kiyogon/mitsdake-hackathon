/**
 * メモパーサーユーティリティ
 * メモの解析・変換・行操作を提供
 */

export interface MemoLine {
  index: number;
  text: string;
  isEmpty: boolean;
}

export interface Memo {
  sorted: string;
  unsorted: string;
}

/**
 * メモテキストを行ごとに分割してパース
 */
export function parseLines(text: string): MemoLine[] {
  if (!text) return [];

  return text.split('\n').map((line, index) => ({
    index,
    text: line,
    isEmpty: line.trim() === '',
  }));
}

/**
 * MemoLine配列をテキストに結合
 */
export function linesToText(lines: MemoLine[]): string {
  return lines.map((l) => l.text).join('\n');
}

/**
 * 空でない行だけを抽出
 */
export function getNonEmptyLines(text: string): MemoLine[] {
  return parseLines(text).filter((l) => !l.isEmpty);
}

/**
 * 特定インデックスの行を削除
 */
export function removeLine(text: string, lineIndex: number): string {
  const lines = parseLines(text);
  const filtered = lines.filter((l) => l.index !== lineIndex);
  return linesToText(filtered);
}

/**
 * 行を追加（末尾に追加、空行で区切る場合はオプション）
 */
export function appendLine(text: string, newLine: string, ensureNewLine = true): string {
  if (!text) return newLine;

  const trimmed = text.trimEnd();
  if (ensureNewLine && trimmed && !trimmed.endsWith('\n')) {
    return trimmed + '\n' + newLine;
  }
  return trimmed + newLine;
}

/**
 * 未整理メモから整理済みメモへ行を移動
 */
export function moveLineToSorted(memo: Memo, lineIndex: number): Memo {
  const unsortedLines = parseLines(memo.unsorted);
  const targetLine = unsortedLines.find((l) => l.index === lineIndex);

  if (!targetLine) {
    return memo;
  }

  const newUnsorted = removeLine(memo.unsorted, lineIndex);
  const newSorted = appendLine(memo.sorted, targetLine.text);

  return {
    sorted: newSorted,
    unsorted: newUnsorted,
  };
}

/**
 * 複数行を未整理から整理済みへ移動
 */
export function moveLinesToSorted(memo: Memo, lineIndices: number[]): Memo {
  let result = { ...memo };

  // インデックスを降順にソートして、削除時にインデックスがずれないようにする
  const sortedIndices = [...lineIndices].sort((a, b) => b - a);

  for (const index of sortedIndices) {
    result = moveLineToSorted(result, index);
  }

  return result;
}

/**
 * メモテキストからタスク候補を抽出（AIへの入力用）
 * 空行や明らかに短すぎる行は除外
 */
export function extractCandidateLines(text: string): string[] {
  const minLength = 3; // 最小文字数

  return getNonEmptyLines(text)
    .filter((l) => l.text.trim().length >= minLength)
    .map((l) => l.text.trim());
}

/**
 * メモが空かどうかを判定
 */
export function isMemoEmpty(memo: Memo): boolean {
  return (
    getNonEmptyLines(memo.sorted).length === 0 &&
    getNonEmptyLines(memo.unsorted).length === 0
  );
}

/**
 * 未整理メモが空かどうかを判定
 */
export function isUnsortedEmpty(memo: Memo): boolean {
  return getNonEmptyLines(memo.unsorted).length === 0;
}

/**
 * 行数をカウント（空行除外）
 */
export function countNonEmptyLines(text: string): number {
  return getNonEmptyLines(text).length;
}

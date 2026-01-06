import { describe, it, expect } from 'vitest';
import {
  parseLines,
  linesToText,
  getNonEmptyLines,
  removeLine,
  appendLine,
  moveLineToSorted,
  moveLinesToSorted,
  extractCandidateLines,
  isMemoEmpty,
  isUnsortedEmpty,
  countNonEmptyLines,
  type Memo,
} from '@/lib/utils/memo';

describe('memo parser', () => {
  describe('parseLines', () => {
    it('空文字列は空配列を返す', () => {
      expect(parseLines('')).toEqual([]);
    });

    it('単一行をパースする', () => {
      const result = parseLines('タスク1');
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ index: 0, text: 'タスク1', isEmpty: false });
    });

    it('複数行をパースする', () => {
      const result = parseLines('タスク1\nタスク2\nタスク3');
      expect(result).toHaveLength(3);
      expect(result[0].text).toBe('タスク1');
      expect(result[1].text).toBe('タスク2');
      expect(result[2].text).toBe('タスク3');
    });

    it('空行を正しく識別する', () => {
      const result = parseLines('タスク1\n\nタスク2');
      expect(result).toHaveLength(3);
      expect(result[0].isEmpty).toBe(false);
      expect(result[1].isEmpty).toBe(true);
      expect(result[2].isEmpty).toBe(false);
    });

    it('スペースのみの行は空行と見なす', () => {
      const result = parseLines('タスク1\n   \nタスク2');
      expect(result[1].isEmpty).toBe(true);
    });
  });

  describe('linesToText', () => {
    it('MemoLine配列をテキストに結合する', () => {
      const lines = [
        { index: 0, text: 'タスク1', isEmpty: false },
        { index: 1, text: 'タスク2', isEmpty: false },
      ];
      expect(linesToText(lines)).toBe('タスク1\nタスク2');
    });

    it('空配列は空文字列を返す', () => {
      expect(linesToText([])).toBe('');
    });
  });

  describe('getNonEmptyLines', () => {
    it('空でない行だけを抽出する', () => {
      const result = getNonEmptyLines('タスク1\n\nタスク2\n   \nタスク3');
      expect(result).toHaveLength(3);
      expect(result[0].text).toBe('タスク1');
      expect(result[1].text).toBe('タスク2');
      expect(result[2].text).toBe('タスク3');
    });
  });

  describe('removeLine', () => {
    it('指定インデックスの行を削除する', () => {
      const result = removeLine('タスク1\nタスク2\nタスク3', 1);
      expect(result).toBe('タスク1\nタスク3');
    });

    it('先頭行を削除する', () => {
      const result = removeLine('タスク1\nタスク2\nタスク3', 0);
      expect(result).toBe('タスク2\nタスク3');
    });

    it('末尾行を削除する', () => {
      const result = removeLine('タスク1\nタスク2\nタスク3', 2);
      expect(result).toBe('タスク1\nタスク2');
    });

    it('存在しないインデックスは何も変更しない', () => {
      const result = removeLine('タスク1\nタスク2', 99);
      expect(result).toBe('タスク1\nタスク2');
    });
  });

  describe('appendLine', () => {
    it('末尾に行を追加する', () => {
      const result = appendLine('タスク1', 'タスク2');
      expect(result).toBe('タスク1\nタスク2');
    });

    it('空文字列に追加する', () => {
      const result = appendLine('', 'タスク1');
      expect(result).toBe('タスク1');
    });

    it('既存の改行を正規化する', () => {
      const result = appendLine('タスク1\n', 'タスク2');
      expect(result).toBe('タスク1\nタスク2');
    });
  });

  describe('moveLineToSorted', () => {
    it('未整理から整理済みに行を移動する', () => {
      const memo: Memo = {
        sorted: '整理済み1',
        unsorted: '未整理1\n未整理2\n未整理3',
      };

      const result = moveLineToSorted(memo, 1);

      expect(result.sorted).toBe('整理済み1\n未整理2');
      expect(result.unsorted).toBe('未整理1\n未整理3');
    });

    it('空の整理済みに移動する', () => {
      const memo: Memo = {
        sorted: '',
        unsorted: '未整理1',
      };

      const result = moveLineToSorted(memo, 0);

      expect(result.sorted).toBe('未整理1');
      expect(result.unsorted).toBe('');
    });

    it('存在しないインデックスは何も変更しない', () => {
      const memo: Memo = {
        sorted: '整理済み1',
        unsorted: '未整理1',
      };

      const result = moveLineToSorted(memo, 99);

      expect(result.sorted).toBe('整理済み1');
      expect(result.unsorted).toBe('未整理1');
    });
  });

  describe('moveLinesToSorted', () => {
    it('複数行を移動する', () => {
      const memo: Memo = {
        sorted: '',
        unsorted: 'A\nB\nC\nD',
      };

      // インデックス 0, 2 (AとC) を移動
      const result = moveLinesToSorted(memo, [0, 2]);

      expect(result.unsorted).toBe('B\nD');
      // 降順で処理されるので、Cが先に追加され、次にAが追加される
      expect(result.sorted).toContain('C');
      expect(result.sorted).toContain('A');
    });
  });

  describe('extractCandidateLines', () => {
    it('候補行を抽出する', () => {
      const result = extractCandidateLines('タスク1\n\nタスク2\nab');
      // 'ab' は2文字なので除外される
      expect(result).toEqual(['タスク1', 'タスク2']);
    });

    it('空白をトリムする', () => {
      const result = extractCandidateLines('  タスク1  \n  タスク2  ');
      expect(result).toEqual(['タスク1', 'タスク2']);
    });

    it('空テキストは空配列を返す', () => {
      expect(extractCandidateLines('')).toEqual([]);
    });
  });

  describe('isMemoEmpty', () => {
    it('両方空の場合はtrue', () => {
      expect(isMemoEmpty({ sorted: '', unsorted: '' })).toBe(true);
    });

    it('空行のみの場合はtrue', () => {
      expect(isMemoEmpty({ sorted: '\n\n', unsorted: '   ' })).toBe(true);
    });

    it('sortedに内容がある場合はfalse', () => {
      expect(isMemoEmpty({ sorted: 'タスク', unsorted: '' })).toBe(false);
    });

    it('unsortedに内容がある場合はfalse', () => {
      expect(isMemoEmpty({ sorted: '', unsorted: 'タスク' })).toBe(false);
    });
  });

  describe('isUnsortedEmpty', () => {
    it('未整理が空の場合はtrue', () => {
      expect(isUnsortedEmpty({ sorted: 'タスク', unsorted: '' })).toBe(true);
    });

    it('未整理に内容がある場合はfalse', () => {
      expect(isUnsortedEmpty({ sorted: '', unsorted: 'タスク' })).toBe(false);
    });
  });

  describe('countNonEmptyLines', () => {
    it('空でない行数をカウントする', () => {
      expect(countNonEmptyLines('A\n\nB\nC')).toBe(3);
    });

    it('空文字列は0を返す', () => {
      expect(countNonEmptyLines('')).toBe(0);
    });

    it('空行のみは0を返す', () => {
      expect(countNonEmptyLines('\n\n\n')).toBe(0);
    });
  });
});

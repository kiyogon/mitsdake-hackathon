import { describe, it, expect } from 'vitest';
import {
  filterByTagName,
  filterByTagId,
  filterByAllTags,
  filterByAnyTag,
  filterByStage,
  extractUniqueTagNames,
  countTagUsage,
  isValidTagName,
  normalizeTagName,
  isTagNameUnique,
  addTagToItem,
  removeTagFromItem,
  DEFAULT_TAG_NAMES,
  type Tag,
  type KnowledgeItem,
} from '@/lib/utils/tags';

// テスト用タグ
const tag1: Tag = { id: 'tag-1', name: 'コーディング', user_id: 'user-1' };
const tag2: Tag = { id: 'tag-2', name: '画像', user_id: 'user-1' };
const tag3: Tag = { id: 'tag-3', name: 'プロンプト', user_id: 'user-1' };

// テスト用ナレッジアイテム
const items: KnowledgeItem[] = [
  { id: 'k1', title: 'Python入門', stage: 'proved', tags: [tag1] },
  { id: 'k2', title: '画像生成AI', stage: 'trial', tags: [tag2, tag3] },
  { id: 'k3', title: 'TypeScript Tips', stage: 'proved', tags: [tag1, tag3] },
  { id: 'k4', title: 'ChatGPT活用', stage: 'trial', tags: [tag3] },
  { id: 'k5', title: 'URLなしナレッジ', stage: 'trial', tags: [] },
];

describe('tags utility', () => {
  describe('DEFAULT_TAG_NAMES', () => {
    it('デフォルトタグが定義されている', () => {
      expect(DEFAULT_TAG_NAMES).toContain('コーディング');
      expect(DEFAULT_TAG_NAMES).toContain('画像');
      expect(DEFAULT_TAG_NAMES).toContain('動画');
      expect(DEFAULT_TAG_NAMES).toContain('プロンプト');
      expect(DEFAULT_TAG_NAMES).toContain('その他AI');
      expect(DEFAULT_TAG_NAMES).toContain('料理');
      expect(DEFAULT_TAG_NAMES).toContain('その他');
    });
  });

  describe('filterByTagName', () => {
    it('タグ名でフィルタリングする', () => {
      const result = filterByTagName(items, 'コーディング');
      expect(result).toHaveLength(2);
      expect(result.map((i) => i.id)).toEqual(['k1', 'k3']);
    });

    it('存在しないタグ名は空配列を返す', () => {
      const result = filterByTagName(items, '存在しないタグ');
      expect(result).toHaveLength(0);
    });
  });

  describe('filterByTagId', () => {
    it('タグIDでフィルタリングする', () => {
      const result = filterByTagId(items, 'tag-3');
      expect(result).toHaveLength(3);
      expect(result.map((i) => i.id)).toEqual(['k2', 'k3', 'k4']);
    });
  });

  describe('filterByAllTags', () => {
    it('全てのタグを持つアイテムを抽出（AND条件）', () => {
      const result = filterByAllTags(items, ['tag-1', 'tag-3']);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('k3');
    });

    it('空の配列は全てのアイテムを返す', () => {
      const result = filterByAllTags(items, []);
      expect(result).toHaveLength(5);
    });
  });

  describe('filterByAnyTag', () => {
    it('いずれかのタグを持つアイテムを抽出（OR条件）', () => {
      const result = filterByAnyTag(items, ['tag-1', 'tag-2']);
      expect(result).toHaveLength(3);
      expect(result.map((i) => i.id)).toEqual(['k1', 'k2', 'k3']);
    });

    it('空の配列は全てのアイテムを返す', () => {
      const result = filterByAnyTag(items, []);
      expect(result).toHaveLength(5);
    });
  });

  describe('filterByStage', () => {
    it('stageでフィルタリングする (proved)', () => {
      const result = filterByStage(items, 'proved');
      expect(result).toHaveLength(2);
      expect(result.map((i) => i.id)).toEqual(['k1', 'k3']);
    });

    it('stageでフィルタリングする (trial)', () => {
      const result = filterByStage(items, 'trial');
      expect(result).toHaveLength(3);
      expect(result.map((i) => i.id)).toEqual(['k2', 'k4', 'k5']);
    });

    it('all は全てのアイテムを返す', () => {
      const result = filterByStage(items, 'all');
      expect(result).toHaveLength(5);
    });
  });

  describe('extractUniqueTagNames', () => {
    it('ユニークなタグ名を抽出する', () => {
      const result = extractUniqueTagNames(items);
      expect(result).toEqual(['コーディング', 'プロンプト', '画像']);
    });

    it('タグがない場合は空配列を返す', () => {
      const result = extractUniqueTagNames([{ id: 'k', title: 'test', stage: 'trial' }]);
      expect(result).toEqual([]);
    });
  });

  describe('countTagUsage', () => {
    it('タグの使用回数をカウントする', () => {
      const result = countTagUsage(items);
      expect(result.get('tag-1')).toBe(2);
      expect(result.get('tag-2')).toBe(1);
      expect(result.get('tag-3')).toBe(3);
    });
  });

  describe('isValidTagName', () => {
    it('有効なタグ名はtrue', () => {
      expect(isValidTagName('コーディング')).toBe(true);
    });

    it('空文字列はfalse', () => {
      expect(isValidTagName('')).toBe(false);
    });

    it('スペースのみはfalse', () => {
      expect(isValidTagName('   ')).toBe(false);
    });
  });

  describe('normalizeTagName', () => {
    it('前後の空白を削除する', () => {
      expect(normalizeTagName('  タグ  ')).toBe('タグ');
    });
  });

  describe('isTagNameUnique', () => {
    const existingTags: Tag[] = [tag1, tag2];

    it('新しいタグ名はtrue', () => {
      expect(isTagNameUnique(existingTags, '新しいタグ')).toBe(true);
    });

    it('既存のタグ名はfalse', () => {
      expect(isTagNameUnique(existingTags, 'コーディング')).toBe(false);
    });

    it('大文字小文字を区別しない（日本語はそのまま）', () => {
      expect(isTagNameUnique(existingTags, 'コーディング')).toBe(false);
    });
  });

  describe('addTagToItem', () => {
    it('アイテムにタグを追加する', () => {
      const item: KnowledgeItem = { id: 'k', title: 'test', stage: 'trial', tags: [tag1] };
      const result = addTagToItem(item, tag2);
      expect(result.tags).toHaveLength(2);
      expect(result.tags).toContainEqual(tag2);
    });

    it('既に追加済みのタグは追加しない', () => {
      const item: KnowledgeItem = { id: 'k', title: 'test', stage: 'trial', tags: [tag1] };
      const result = addTagToItem(item, tag1);
      expect(result.tags).toHaveLength(1);
    });

    it('tagsがundefinedの場合は新規作成', () => {
      const item: KnowledgeItem = { id: 'k', title: 'test', stage: 'trial' };
      const result = addTagToItem(item, tag1);
      expect(result.tags).toHaveLength(1);
    });
  });

  describe('removeTagFromItem', () => {
    it('アイテムからタグを削除する', () => {
      const item: KnowledgeItem = { id: 'k', title: 'test', stage: 'trial', tags: [tag1, tag2] };
      const result = removeTagFromItem(item, 'tag-1');
      expect(result.tags).toHaveLength(1);
      expect(result.tags?.[0].id).toBe('tag-2');
    });

    it('存在しないタグIDは何もしない', () => {
      const item: KnowledgeItem = { id: 'k', title: 'test', stage: 'trial', tags: [tag1] };
      const result = removeTagFromItem(item, 'tag-999');
      expect(result.tags).toHaveLength(1);
    });
  });
});

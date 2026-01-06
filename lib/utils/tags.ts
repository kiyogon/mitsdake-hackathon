/**
 * タグ操作ユーティリティ
 */

export interface Tag {
  id: string;
  name: string;
  user_id: string;
  created_at?: string;
}

export interface KnowledgeItem {
  id: string;
  title: string;
  url?: string | null;
  stage: 'trial' | 'proved';
  tags?: Tag[];
}

/**
 * デフォルトタグ名一覧
 */
export const DEFAULT_TAG_NAMES = [
  'コーディング',
  '画像',
  '動画',
  'プロンプト',
  'その他AI',
  '料理',
  'その他',
] as const;

export type DefaultTagName = (typeof DEFAULT_TAG_NAMES)[number];

/**
 * タグ名でフィルタリング
 */
export function filterByTagName(items: KnowledgeItem[], tagName: string): KnowledgeItem[] {
  return items.filter((item) => item.tags?.some((tag) => tag.name === tagName));
}

/**
 * タグIDでフィルタリング
 */
export function filterByTagId(items: KnowledgeItem[], tagId: string): KnowledgeItem[] {
  return items.filter((item) => item.tags?.some((tag) => tag.id === tagId));
}

/**
 * 複数タグでフィルタリング（AND条件）
 */
export function filterByAllTags(items: KnowledgeItem[], tagIds: string[]): KnowledgeItem[] {
  if (tagIds.length === 0) return items;

  return items.filter((item) =>
    tagIds.every((tagId) => item.tags?.some((tag) => tag.id === tagId))
  );
}

/**
 * 複数タグでフィルタリング（OR条件）
 */
export function filterByAnyTag(items: KnowledgeItem[], tagIds: string[]): KnowledgeItem[] {
  if (tagIds.length === 0) return items;

  return items.filter((item) =>
    tagIds.some((tagId) => item.tags?.some((tag) => tag.id === tagId))
  );
}

/**
 * ステージでフィルタリング
 */
export function filterByStage(
  items: KnowledgeItem[],
  stage: 'all' | 'trial' | 'proved'
): KnowledgeItem[] {
  if (stage === 'all') return items;
  return items.filter((item) => item.stage === stage);
}

/**
 * タグ名の一覧を抽出（重複なし）
 */
export function extractUniqueTagNames(items: KnowledgeItem[]): string[] {
  const tagNames = new Set<string>();
  items.forEach((item) => {
    item.tags?.forEach((tag) => {
      tagNames.add(tag.name);
    });
  });
  return Array.from(tagNames).sort();
}

/**
 * タグの使用回数をカウント
 */
export function countTagUsage(items: KnowledgeItem[]): Map<string, number> {
  const counts = new Map<string, number>();

  items.forEach((item) => {
    item.tags?.forEach((tag) => {
      const current = counts.get(tag.id) ?? 0;
      counts.set(tag.id, current + 1);
    });
  });

  return counts;
}

/**
 * タグ名が有効かどうかを検証（空でない、トリム後に内容がある）
 */
export function isValidTagName(name: string): boolean {
  return name.trim().length > 0;
}

/**
 * タグ名を正規化（前後の空白を削除）
 */
export function normalizeTagName(name: string): string {
  return name.trim();
}

/**
 * タグ名が重複していないかチェック
 */
export function isTagNameUnique(existingTags: Tag[], newName: string): boolean {
  const normalized = normalizeTagName(newName).toLowerCase();
  return !existingTags.some((tag) => tag.name.toLowerCase() === normalized);
}

/**
 * アイテムにタグを追加
 */
export function addTagToItem(item: KnowledgeItem, tag: Tag): KnowledgeItem {
  const existingTags = item.tags ?? [];

  // 既に追加済みの場合は何もしない
  if (existingTags.some((t) => t.id === tag.id)) {
    return item;
  }

  return {
    ...item,
    tags: [...existingTags, tag],
  };
}

/**
 * アイテムからタグを削除
 */
export function removeTagFromItem(item: KnowledgeItem, tagId: string): KnowledgeItem {
  return {
    ...item,
    tags: item.tags?.filter((t) => t.id !== tagId) ?? [],
  };
}

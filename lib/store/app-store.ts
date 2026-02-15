import { create } from 'zustand';

interface AppState {
  // UI状態
  activeTab: 'memo' | 'notes' | 'settings';
  memoSubTab: 'unsorted' | 'todo';
  focusTodoId: string | null;
  focusTimerRunning: boolean;
  noteListVisible: boolean;

  // 案件コンテキスト（グローバル: / と /memo で共有）
  selectedProjectTagId: string | null;

  // アクション
  setActiveTab: (tab: AppState['activeTab']) => void;
  setMemoSubTab: (tab: AppState['memoSubTab']) => void;
  setFocusTodoId: (id: string | null) => void;
  setFocusTimerRunning: (running: boolean) => void;
  toggleNoteList: () => void;
  setSelectedProjectTagId: (id: string | null) => void;
}

/** 案件タグIDから背景色を返す（storyboard準拠） */
export function getProjectBgColor(tagId: string | null, projectTags: { id: string; color: string }[]): string {
  if (!tagId || tagId === 'untagged') return '';
  const tag = projectTags.find(t => t.id === tagId);
  if (!tag) return '';
  // storyboard準拠: 案件背景を視認できる濃さに調整
  const color = tag.color.toLowerCase();
  // 現行デモカラー
  if (color.includes('c4785c')) return '#F2E2DA'; // terracotta
  if (color.includes('7d8b6a')) return '#E3EBDD'; // olive
  if (color.includes('d4a84b')) return '#F4EACF'; // mustard
  // 既存カラー互換
  if (color.includes('1e40af') || color.includes('3b82f6') || color.includes('2563eb') || color.includes('blue')) return '#F0F5FF';
  if (color.includes('065f46') || color.includes('22c55e') || color.includes('16a34a') || color.includes('green')) return '#F0FBF4';
  // 汎用: 透過率を上げて見える濃さにする
  return `${tag.color}20`;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'memo',
  memoSubTab: 'unsorted',
  focusTodoId: null,
  focusTimerRunning: false,
  noteListVisible: true,
  selectedProjectTagId: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setMemoSubTab: (tab) => set({ memoSubTab: tab }),
  setFocusTodoId: (id) => set({ focusTodoId: id }),
  setFocusTimerRunning: (running) => set({ focusTimerRunning: running }),
  toggleNoteList: () => set((state) => ({ noteListVisible: !state.noteListVisible })),
  setSelectedProjectTagId: (id) => set({ selectedProjectTagId: id }),
}));

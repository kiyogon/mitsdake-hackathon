import { create } from 'zustand';

interface AppState {
  // UI状態
  activeTab: 'memo' | 'notes' | 'settings';
  memoSubTab: 'unsorted' | 'todo';
  focusTodoId: string | null;
  focusTimerRunning: boolean;
  noteListVisible: boolean;

  // アクション
  setActiveTab: (tab: AppState['activeTab']) => void;
  setMemoSubTab: (tab: AppState['memoSubTab']) => void;
  setFocusTodoId: (id: string | null) => void;
  setFocusTimerRunning: (running: boolean) => void;
  toggleNoteList: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'memo',
  memoSubTab: 'unsorted',
  focusTodoId: null,
  focusTimerRunning: false,
  noteListVisible: true,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setMemoSubTab: (tab) => set({ memoSubTab: tab }),
  setFocusTodoId: (id) => set({ focusTodoId: id }),
  setFocusTimerRunning: (running) => set({ focusTimerRunning: running }),
  toggleNoteList: () => set((state) => ({ noteListVisible: !state.noteListVisible })),
}));

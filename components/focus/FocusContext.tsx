"use client";

import { createContext, useContext, useState, useRef, useEffect, useCallback } from "react";

interface FocusTodo {
  id: string;
  title: string;
  next_step: string | null;
  estimate_min: number | null;
  due_date?: string | null;
  project_tag_color?: string | null;
}

interface FocusState {
  todo: FocusTodo | null;
  isOpen: boolean;
  isMinimized: boolean;
  elapsedSeconds: number;
  isRunning: boolean;
}

interface FocusContextValue extends FocusState {
  openFocus: (todo: FocusTodo) => void;
  minimize: () => void;
  restore: () => void;
  closeFocus: () => void;
  getElapsedSeconds: () => number;
}

const FocusContext = createContext<FocusContextValue | null>(null);

export function FocusProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FocusState>({
    todo: null,
    isOpen: false,
    isMinimized: false,
    elapsedSeconds: 0,
    isRunning: false,
  });

  const elapsedRef = useRef(0);

  // タイマー（バックグラウンド継続）
  useEffect(() => {
    if (!state.isRunning || (!state.isOpen && !state.isMinimized)) return;

    const interval = setInterval(() => {
      elapsedRef.current += 1;
      // isOpen時のみstateを更新（UIに反映するため）
      if (state.isOpen) {
        setState(prev => ({ ...prev, elapsedSeconds: elapsedRef.current }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [state.isRunning, state.isOpen, state.isMinimized]);

  const openFocus = useCallback((todo: FocusTodo) => {
    elapsedRef.current = 0;
    setState({
      todo,
      isOpen: true,
      isMinimized: false,
      elapsedSeconds: 0,
      isRunning: true,
    });
  }, []);

  const minimize = useCallback(() => {
    setState(prev => ({
      ...prev,
      isOpen: false,
      isMinimized: true,
    }));
  }, []);

  const restore = useCallback(() => {
    setState(prev => ({
      ...prev,
      isOpen: true,
      isMinimized: false,
      elapsedSeconds: elapsedRef.current,
    }));
  }, []);

  const closeFocus = useCallback(() => {
    setState({
      todo: null,
      isOpen: false,
      isMinimized: false,
      elapsedSeconds: 0,
      isRunning: false,
    });
    elapsedRef.current = 0;
  }, []);

  const getElapsedSeconds = useCallback(() => {
    return elapsedRef.current;
  }, []);

  return (
    <FocusContext.Provider value={{
      ...state,
      openFocus,
      minimize,
      restore,
      closeFocus,
      getElapsedSeconds,
    }}>
      {children}
    </FocusContext.Provider>
  );
}

export function useFocusContext() {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error("useFocusContext must be used within FocusProvider");
  return ctx;
}

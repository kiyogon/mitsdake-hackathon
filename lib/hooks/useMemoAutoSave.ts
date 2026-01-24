/**
 * useMemoAutoSave - メモの自動保存を管理するフック
 * Phase 35: app/page.tsx から分離
 * Phase 36: ローカルキャッシュ追加（画面遷移時のデータ消失防止）
 */

import { useState, useEffect, useCallback, useRef } from "react";

const LOCAL_STORAGE_KEY = "mitsdake_memo_cache";
const LOCAL_STORAGE_DIRTY_KEY = "mitsdake_memo_dirty";

interface LocalMemoCache {
  content: string;
  timestamp: number;
}

interface UseMemoAutoSaveProps {
  /** 初期値（APIから取得した値） */
  initialValue?: string;
  /** 保存間隔（ミリ秒） */
  debounceMs?: number;
  /** ローディング中かどうか */
  isLoading?: boolean;
}

interface UseMemoAutoSaveReturn {
  /** 現在のメモテキスト */
  text: string;
  /** テキストを更新（自動保存トリガー） */
  setText: (value: string) => void;
  /** 保存中かどうか */
  isSaving: boolean;
  /** 保存エラー */
  error: Error | null;
  /** 手動保存 */
  saveNow: () => Promise<void>;
}

/**
 * ローカルキャッシュに保存
 */
function saveToLocalCache(content: string): void {
  try {
    const cache: LocalMemoCache = {
      content,
      timestamp: Date.now(),
    };
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cache));
    localStorage.setItem(LOCAL_STORAGE_DIRTY_KEY, "true");
  } catch (e) {
    console.warn("Failed to save to localStorage:", e);
  }
}

/**
 * ローカルキャッシュから読み込み
 */
function loadFromLocalCache(): LocalMemoCache | null {
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!cached) return null;
    return JSON.parse(cached) as LocalMemoCache;
  } catch (e) {
    console.warn("Failed to load from localStorage:", e);
    return null;
  }
}

/**
 * ローカルキャッシュが未同期（dirty）かどうか
 */
function isLocalCacheDirty(): boolean {
  try {
    return localStorage.getItem(LOCAL_STORAGE_DIRTY_KEY) === "true";
  } catch {
    return false;
  }
}

/**
 * ローカルキャッシュの同期フラグをクリア
 */
function clearLocalCacheDirty(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_DIRTY_KEY);
  } catch (e) {
    console.warn("Failed to clear dirty flag:", e);
  }
}

export function useMemoAutoSave({
  initialValue = "",
  debounceMs = 500, // 1000ms → 500ms に短縮
  isLoading = false,
}: UseMemoAutoSaveProps): UseMemoAutoSaveReturn {
  const [text, setText] = useState<string>(() => {
    // 初期化時にローカルキャッシュをチェック
    if (typeof window !== "undefined" && isLocalCacheDirty()) {
      const cached = loadFromLocalCache();
      if (cached) {
        return cached.content;
      }
    }
    return initialValue;
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const lastSavedContentRef = useRef<string>("");

  // 初期値がセットされたらisInitializedをtrueに
  useEffect(() => {
    if (initialValue !== undefined && !isLoading && !isInitialized) {
      // ローカルキャッシュが未同期の場合は、ローカルの内容を優先
      if (isLocalCacheDirty()) {
        const cached = loadFromLocalCache();
        if (cached) {
          setText(cached.content);
          setIsInitialized(true);
          return;
        }
      }
      // ローカルキャッシュがない or 同期済みの場合はサーバーの値を使用
      setText(initialValue);
      lastSavedContentRef.current = initialValue;
      setIsInitialized(true);
    }
  }, [initialValue, isLoading, isInitialized]);

  // テキスト更新時に即座にローカルキャッシュに保存
  const handleSetText = useCallback((newText: string) => {
    setText(newText);
    saveToLocalCache(newText);
  }, []);

  // 実際の保存処理
  const saveToServer = useCallback(async (content: string) => {
    // 前回保存した内容と同じなら保存しない
    if (content === lastSavedContentRef.current) {
      clearLocalCacheDirty();
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/memo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unsorted: content }),
      });
      if (!res.ok) {
        throw new Error("Failed to save memo");
      }
      // 保存成功したらdirtyフラグをクリア
      lastSavedContentRef.current = content;
      clearLocalCacheDirty();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Unknown error"));
      console.error("Failed to save memo:", err);
      // エラー時はdirtyフラグは残す（次回リトライ）
    } finally {
      setIsSaving(false);
    }
  }, []);

  // デバウンス保存
  useEffect(() => {
    // 初期化前、またはローディング中は保存しない
    if (!isInitialized || isLoading) return;

    const timer = setTimeout(() => {
      saveToServer(text);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [text, isInitialized, isLoading, debounceMs, saveToServer]);

  // 手動保存
  const saveNow = useCallback(async () => {
    await saveToServer(text);
  }, [text, saveToServer]);

  // ページ離脱時に保存を試みる
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (isLocalCacheDirty()) {
        // sendBeaconで非同期保存を試みる
        const data = JSON.stringify({ unsorted: text });
        navigator.sendBeacon?.("/api/memo", new Blob([data], { type: "application/json" }));
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [text]);

  return {
    text,
    setText: handleSetText,
    isSaving,
    error,
    saveNow,
  };
}

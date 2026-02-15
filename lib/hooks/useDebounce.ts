/**
 * useDebounce - 汎用デバウンスフック
 * Phase 38: パフォーマンス改善
 */

import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * 値のデバウンス
 * @param value デバウンス対象の値
 * @param delay 遅延時間（ミリ秒）
 * @returns デバウンスされた値
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * コールバックのデバウンス
 * @param callback 実行するコールバック
 * @param delay 遅延時間（ミリ秒）
 * @returns デバウンスされたコールバック
 */
export function useDebouncedCallback<T extends (...args: Parameters<T>) => ReturnType<T>>(
  callback: T,
  delay: number
): T {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(callback);

  // 常に最新のコールバックを参照
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  // クリーンアップ
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const debouncedCallback = useCallback(
    (...args: Parameters<T>) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        callbackRef.current(...args);
      }, delay);
    },
    [delay]
  ) as T;

  return debouncedCallback;
}

/**
 * 自動リセットフラグ（例：「完了」ボタンの一時的な状態表示）
 * @param initialValue 初期値
 * @param resetDelay リセットまでの遅延時間（ミリ秒）
 * @returns [value, setValue] - setValueで値を変更すると、resetDelay後に初期値に戻る
 */
export function useAutoResetFlag(
  initialValue: boolean = false,
  resetDelay: number = 3000
): [boolean, (value: boolean) => void] {
  const [value, setValueInternal] = useState(initialValue);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setValue = useCallback((newValue: boolean) => {
    // 既存のタイマーをクリア
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setValueInternal(newValue);

    // trueに設定された場合、resetDelay後にfalseに戻す
    if (newValue) {
      timeoutRef.current = setTimeout(() => {
        setValueInternal(false);
      }, resetDelay);
    }
  }, [resetDelay]);

  // クリーンアップ
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return [value, setValue];
}

"use client";

import { useRouter, usePathname } from "next/navigation";
import { useFocusContext } from "./FocusContext";

/**
 * 集中フロートバー
 * 集中モード最小化時に全画面の下部に半透明カードとして常駐表示。
 * パルスアニメーション付きドット + 「集中：{やるかも名}」 + 「戻る →」
 */
export function FocusFloatBar() {
  const { todo, isMinimized, restore } = useFocusContext();
  const router = useRouter();
  const pathname = usePathname();

  if (!isMinimized || !todo) return null;

  const handleRestore = () => {
    restore();
    if (pathname !== "/") {
      router.push("/");
    }
  };

  return (
    <button
      onClick={handleRestore}
      className="fixed bottom-20 left-4 right-4 z-40 flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-sm border border-divider rounded-xl shadow-lg active:scale-[0.98] transition-transform"
    >
      {/* パルスアニメーション付きドット */}
      <span className="relative flex h-3 w-3 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-terracotta opacity-75" />
        <span className="relative inline-flex rounded-full h-3 w-3 bg-terracotta" />
      </span>

      {/* やるかも名 */}
      <span className="flex-1 text-left text-sm font-medium text-text-primary truncate">
        集中：{todo.title}
      </span>

      {/* 戻る */}
      <span className="text-sm text-terracotta font-medium shrink-0">
        戻る &rarr;
      </span>
    </button>
  );
}

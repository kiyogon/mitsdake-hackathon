"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/hooks/useAuth";

// Phase 2: 新コンセプトのタブ構造
// PC版タブ: 雑メモ/メイン(2カラム)/ノート/設定
const pcTabs = [
  { href: "/", label: "雑メモ/メイン" },
  { href: "/notes", label: "ノート" },
  { href: "/settings", label: "設定" },
];

// モバイル版タブ: 雑メモ/ノート (設定はアイコン、ロゴで3つだけ)
const mobileTabs = [
  { href: "/memo", label: "雑メモ" },
  { href: "/notes", label: "ノート" },
];

export function TabNavigation() {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();

  // ユーザーアバターURL（Googleログイン時）
  const avatarUrl = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/memo") return pathname === "/memo";
    if (href === "/notes") return pathname === "/notes" || pathname.startsWith("/notes/");
    return pathname.startsWith(href);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-cream border-b border-divider">
      <div className="flex items-center px-4 lg:px-6 h-14 lg:h-16">
        {/* Left: Logo */}
        <Link href="/" className="flex items-center mr-2 lg:mr-4">
          <img
            src="/icons/mitsdakelogo.png"
            alt="MITSDAKE"
            className="h-12 lg:h-[72px] w-auto"
          />
        </Link>

        {/* Center: PC版タブ */}
        <div className="hidden lg:flex flex-1 justify-center gap-1">
          {pcTabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className={`
                flex items-center justify-center px-6 py-2 text-lg font-medium
                transition-colors relative
                ${
                  isActive(tab.href)
                    ? "text-terracotta"
                    : "text-text-secondary hover:text-text-primary"
                }
              `}
            >
              {tab.label}
              {isActive(tab.href) && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-terracotta" />
              )}
            </Link>
          ))}
        </div>

        {/* Center: モバイル版タブ */}
        <div className="flex lg:hidden flex-1 justify-center gap-0 overflow-x-auto">
          {mobileTabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className={`
                flex items-center justify-center px-2 py-2 text-base font-medium
                transition-colors relative whitespace-nowrap
                ${
                  isActive(tab.href)
                    ? "text-terracotta"
                    : "text-text-secondary hover:text-text-primary"
                }
              `}
            >
              {tab.label}
              {isActive(tab.href) && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-terracotta" />
              )}
            </Link>
          ))}
        </div>

        {/* Right: モバイル版設定（ユーザーアイコン） */}
        <Link
          href="/settings"
          className={`lg:hidden flex items-center justify-center w-8 h-8 rounded-full transition-colors overflow-hidden ${
            isActive("/settings")
              ? "ring-2 ring-terracotta"
              : "hover:ring-2 hover:ring-gray-300"
          }`}
        >
          {isAuthenticated && avatarUrl ? (
            <img
              src={avatarUrl}
              alt="User"
              className="w-8 h-8 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 text-gray-500"
                fill="currentColor"
              >
                <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
              </svg>
            </div>
          )}
        </Link>

        {/* Right: spacer for balance (PC only) */}
        <div className="hidden lg:block w-20" />
      </div>
    </nav>
  );
}

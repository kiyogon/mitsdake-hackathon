"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// PC版タブ（メイン/メモ統合）
const pcTabs = [
  { href: "/", label: "メイン/メモ" },
  { href: "/tasks", label: "タスク" },
  { href: "/knowledge", label: "ナレッジ" },
  { href: "/settings", label: "設定" },
];

// モバイル版タブ（メインとメモを分離）
const mobileTabs = [
  { href: "/", label: "メイン" },
  { href: "/memo", label: "メモ" },
  { href: "/tasks", label: "タスク" },
  { href: "/knowledge", label: "ナレッジ" },
  { href: "/settings", label: "設定" },
];

export function TabNavigation() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/memo") return pathname === "/memo";
    return pathname.startsWith(href);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-cream border-b border-divider">
      <div className="flex items-center px-4 lg:px-6 h-14 lg:h-16">
        {/* Left: Logo */}
        <Link href="/" className="flex items-center mr-2 lg:mr-4">
          <img
            src="/icons/mitsdakelogo.png"
            alt="MITSUDAKE"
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

        {/* Right: spacer for balance (PC only) */}
        <div className="hidden lg:block w-20" />
      </div>
    </nav>
  );
}

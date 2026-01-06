"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "メイン" },
  { href: "/memo", label: "メモ" },
  { href: "/tasks", label: "タスク" },
  { href: "/knowledge", label: "ナレッジ" },
  { href: "/settings", label: "設定", icon: true },
];

export function TabNavigation() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-cream border-b border-divider">
      <div className="flex justify-between items-center px-4 h-12">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={`
              flex items-center justify-center px-3 py-2 text-sm font-medium
              transition-colors relative
              ${
                isActive(tab.href)
                  ? "text-terracotta"
                  : "text-text-secondary hover:text-text-primary"
              }
            `}
          >
            {tab.icon ? (
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            ) : (
              tab.label
            )}
            {isActive(tab.href) && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-terracotta" />
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}

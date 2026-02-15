"use client";

import Image from "next/image";

interface AILoadingOverlayProps {
  /** 表示中かどうか */
  visible: boolean;
  /** 表示テキスト */
  message?: string;
}

/**
 * AI処理中の共通ローディングオーバーレイ
 * 整理整頓 / プロフィール整理 / 再提案 等で共通使用
 */
export function AILoadingOverlay({ visible, message = "AIが処理中..." }: AILoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white rounded-2xl p-6 shadow-xl flex flex-col items-center gap-4 max-w-[240px] mx-4">
        {/* AIアイコン + シマーアニメーション */}
        <div className="relative w-16 h-16">
          <Image
            src="/icons/aicon.png"
            alt="AI"
            width={64}
            height={64}
            className="animate-pulse"
          />
          {/* リング */}
          <div className="absolute inset-0 rounded-full border-2 border-terracotta/30 animate-ping" />
        </div>

        {/* シマーバー */}
        <div className="w-full space-y-2">
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-terracotta/20 via-terracotta/50 to-terracotta/20 animate-shimmer" />
          </div>
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden" style={{ animationDelay: "0.2s" }}>
            <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-terracotta/20 via-terracotta/50 to-terracotta/20 animate-shimmer" style={{ animationDelay: "0.15s" }} />
          </div>
        </div>

        {/* メッセージ */}
        <p className="text-sm text-text-secondary text-center">{message}</p>
      </div>
    </div>
  );
}

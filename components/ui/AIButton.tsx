"use client";

import Image from "next/image";

interface AIButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function AIButton({
  children,
  onClick,
  disabled = false,
  size = "md",
  className = "",
}: AIButtonProps) {
  // プレビュー版に合わせたサイズ
  const sizeClasses = {
    sm: "px-4 py-0 text-sm",
    md: "px-6 py-1 text-base",
  };

  // プレビュー版: sm=40px, md=48px
  const iconSize = size === "sm" ? 40 : 48;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        inline-flex items-center gap-2 rounded-2xl font-medium
        transition-all whitespace-nowrap
        ${sizeClasses[size]}
        ${
          disabled
            ? "bg-text-secondary/50 cursor-not-allowed opacity-70"
            : "bg-gradient-to-r from-[#C45C5C] to-[#E07A7A] hover:opacity-90 hover:-translate-y-0.5"
        }
        text-white
        ${className}
      `}
    >
      <Image
        src="/icons/aicon.png"
        alt="AI"
        width={iconSize}
        height={iconSize}
        className="flex-shrink-0"
      />
      <span>{children}</span>
    </button>
  );
}

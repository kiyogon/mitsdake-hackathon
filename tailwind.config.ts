import type { Config } from "tailwindcss";

export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // MITSUDAKE カラーパレット（紙の手帳コンセプト）
        cream: "#FAF8F5", // 背景
        surface: "#F5F1EB", // サーフェス（生成り）
        text: {
          primary: "#3D3630", // ダークブラウン
          secondary: "#8B7E74", // サブテキスト
        },
        terracotta: "#C4785C", // アクセント
        olive: "#7D8B6A", // 成功
        mustard: "#D4A84B", // 警告（実証済みバッジ）
        dusty: "#C45C5C", // 危険（期限超過のみ）
        divider: "#E5DFD6", // 区切り線
      },
      fontFamily: {
        sans: [
          "Rounded Mplus 1c",
          "Hiragino Maru Gothic ProN",
          "Hiragino Kaku Gothic ProN",
          "Hiragino Sans",
          "Yu Gothic",
          "Meiryo",
          "sans-serif",
        ],
      },
      fontSize: {
        base: "14px",
      },
      spacing: {
        "1": "4px",
        "2": "8px",
        "3": "12px",
        "4": "16px",
        "6": "24px",
      },
      borderRadius: {
        sm: "8px", // 入力
        DEFAULT: "12px", // カード
        lg: "16px", // ボタン/チップ
      },
    },
  },
  plugins: [],
} satisfies Config;

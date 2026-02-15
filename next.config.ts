import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloud Run向け: standalone出力で実行に必要なファイルのみを生成
  output: "standalone",

  // 開発モードのインジケーター（左下のNマーク）を非表示
  devIndicators: false,

  // gzip圧縮を有効化（デフォルトtrue、明示的に設定）
  compress: true,

  // パッケージインポートの最適化（バンドルサイズ削減）
  experimental: {
    optimizePackageImports: [
      '@tanstack/react-query',
      '@supabase/supabase-js',
      'date-fns',
    ],
  },

  // Phase 5: 旧URLからのリダイレクト
  async redirects() {
    return [
      {
        source: '/tasks',
        destination: '/memo',
        permanent: true,
      },
      {
        source: '/tasks/:path*',
        destination: '/memo',
        permanent: true,
      },
      {
        source: '/knowledge',
        destination: '/memo',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

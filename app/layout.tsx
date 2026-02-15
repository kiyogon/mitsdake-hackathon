import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TabNavigation } from "@/components/layout/TabNavigation";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";
import { Providers } from "@/components/providers/Providers";

export const metadata: Metadata = {
  title: "MITSDAKE - 今日やる3つだけ",
  description: "GTDベースのタスク管理アプリ。毎日3つのタスクに集中。",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MITSDAKE",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-72x72.png", sizes: "72x72", type: "image/png" },
      { url: "/icons/icon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-128x128.png", sizes: "128x128", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/icons/icon-152x152.png", sizes: "152x152", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#c4785c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="MITSDAKE" />
        <link rel="apple-touch-icon" href="/icons/icon-152x152.png" />
      </head>
      <body className="antialiased bg-cream">
        <Providers>
          <ServiceWorkerRegistration />
          <div className="max-w-[430px] mx-auto relative">
            <TabNavigation />
            <main className="min-h-screen">{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}

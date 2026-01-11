"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithGoogle } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, loading } = useAuth();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 既にログイン済みならリダイレクト
  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, loading, router]);

  // URLパラメータからエラーを検出
  useEffect(() => {
    const errorParam = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    if (errorParam === "access_denied") {
      if (errorDescription?.includes("disallowed_useragent")) {
        setError("in_app_browser");
      } else {
        setError("access_denied");
      }
    }
  }, [searchParams]);

  // アプリ内ブラウザ検出
  const isInAppBrowser = () => {
    if (typeof window === "undefined") return false;
    const ua = navigator.userAgent || "";
    return /FBAN|FBAV|Line|Twitter|Instagram|KAKAOTALK|NAVER|Snapchat/i.test(ua);
  };

  const handleLogin = async () => {
    // アプリ内ブラウザの場合は事前に警告
    if (isInAppBrowser()) {
      setError("in_app_browser");
      return;
    }

    setIsLoggingIn(true);
    setError(null);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        console.error("Login error:", error);
        setError("login_failed");
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("login_failed");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(window.location.origin);
    alert("URLをコピーしました。Safari/Chromeで開いてください。");
  };

  if (loading) {
    return (
      <div className="card p-8 w-full max-w-sm text-center">
        <div className="animate-pulse">
          <div className="h-16 bg-surface rounded mb-4" />
          <div className="h-8 bg-surface rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      {/* アプリ紹介セクション */}
      <div className="card p-8 mb-4">
        <div className="text-center mb-6">
          <img
            src="/icons/mitsdakelogo.png"
            alt="MITSDAKE"
            className="h-20 mx-auto mb-2"
          />
          <h1 className="text-xl font-bold text-text-primary mb-1">MITSDAKE</h1>
          <p className="text-text-secondary text-sm">今日やる3つだけ</p>
        </div>

        {/* アプリの説明 */}
        <div className="mb-6">
          <p className="text-text-primary text-sm text-center mb-4">
            GTDベースのタスク管理アプリ。
            <br />
            毎日3つのタスクに集中して、生産性を高めます。
          </p>

          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <span className="text-terracotta text-lg">1</span>
              <div>
                <p className="font-medium text-text-primary">AIが今日の3タスクを選定</p>
                <p className="text-text-secondary text-xs">緊急度・重要度・工数から最適なタスクを自動選択</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-terracotta text-lg">2</span>
              <div>
                <p className="font-medium text-text-primary">メモから自動でタスク化</p>
                <p className="text-text-secondary text-xs">思いついたことをメモ→AIがタスクとナレッジに分類</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-terracotta text-lg">3</span>
              <div>
                <p className="font-medium text-text-primary">Googleカレンダー連携</p>
                <p className="text-text-secondary text-xs">予定を考慮してタスクをスケジューリング</p>
              </div>
            </div>
          </div>
        </div>

      {/* エラーメッセージ */}
      {error === "in_app_browser" && (
        <div className="bg-dusty/10 border border-dusty rounded-lg p-4 mb-6">
          <p className="text-dusty text-sm font-medium mb-2">
            アプリ内ブラウザではGoogleログインができません
          </p>
          <p className="text-text-secondary text-xs mb-3">
            Safari または Chrome で開いてください。
          </p>
          <button
            onClick={handleCopyUrl}
            className="w-full py-2 px-4 bg-surface text-text-primary text-sm rounded-lg hover:bg-gray-200 transition-colors"
          >
            URLをコピー
          </button>
        </div>
      )}

      {error === "access_denied" && (
        <div className="bg-dusty/10 border border-dusty rounded-lg p-4 mb-6">
          <p className="text-dusty text-sm">
            ログインがキャンセルされました。もう一度お試しください。
          </p>
        </div>
      )}

      {error === "login_failed" && (
        <div className="bg-dusty/10 border border-dusty rounded-lg p-4 mb-6">
          <p className="text-dusty text-sm">
            ログインに失敗しました。もう一度お試しください。
          </p>
        </div>
      )}

      {/* Googleログインボタン */}
      <button
        onClick={handleLogin}
        disabled={isLoggingIn}
        className="w-full flex items-center justify-center gap-3 py-3 px-4 bg-white border border-divider rounded-lg hover:bg-surface transition-colors disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span className="text-text-primary font-medium">
          {isLoggingIn ? "ログイン中..." : "Googleでログイン"}
        </span>
      </button>

      {/* 説明 */}
      <p className="text-text-secondary text-xs text-center mt-6">
        ログインすると、タスク・メモ・ナレッジが保存され、
        <br />
        Googleカレンダーとの連携が可能になります。
      </p>

      {/* フッターリンク */}
      <div className="flex justify-center gap-4 mt-6 pt-4 border-t border-divider">
        <a
          href="/privacy"
          className="text-text-secondary text-xs hover:text-text-primary transition-colors"
        >
          プライバシーポリシー
        </a>
        <a
          href="/terms"
          className="text-text-secondary text-xs hover:text-text-primary transition-colors"
        >
          利用規約
        </a>
      </div>
      </div>
    </div>
  );
}

function LoginFallback() {
  return (
    <div className="card p-8 w-full max-w-sm text-center">
      <div className="animate-pulse">
        <div className="h-16 bg-surface rounded mb-4" />
        <div className="h-8 bg-surface rounded" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginContent />
    </Suspense>
  );
}

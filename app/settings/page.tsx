"use client";

import { useState } from "react";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";

export default function SettingsPage() {
  const { user, isAuthenticated, loading: authLoading, login, logout } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<"memo" | "summary">("memo");
  const [profileMemo, setProfileMemo] = useState("");
  const [summary, setSummary] = useState("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summarizeDone, setSummarizeDone] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);

  const handleSummarize = async () => {
    if (!profileMemo.trim()) {
      showToast("プロファイル情報を入力してください", "warning");
      return;
    }

    setIsSummarizing(true);
    setSummarizeDone(false);
    try {
      const res = await fetch("/api/internal/summarize-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileMemo }),
      });

      if (!res.ok) {
        throw new Error("整理に失敗しました");
      }

      const data = await res.json();

      // Toast通知を表示
      showToast("プロファイルを整理しました", "success");

      // ボタンの状態を更新
      setSummarizeDone(true);

      const summaryText = data.profile?.summary || "整理を生成できませんでした";
      const interests = data.profile?.interests?.join("、") || "";
      const workStyle = data.profile?.workStyle || "";
      setSummary([summaryText, interests ? `興味: ${interests}` : "", workStyle ? `仕事スタイル: ${workStyle}` : ""].filter(Boolean).join("\n\n"));
      setTab("summary");

      // 3秒後にボタンを元に戻す
      setTimeout(() => setSummarizeDone(false), 3000);
    } catch (error) {
      console.error("Failed to summarize:", error);
      showToast("整理に失敗しました", "warning");
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("すべてのデータを削除しますか？この操作は取り消せません。")) {
      return;
    }

    setIsResetting(true);
    try {
      const res = await fetch("/api/internal/clear-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error("削除に失敗しました");
      }

      showToast("すべてのデータを削除しました", "success");

      // 少し待ってからページをリロード
      setTimeout(() => {
        window.location.href = "/";
      }, 1500);
    } catch (error) {
      console.error("Failed to reset:", error);
      showToast("データ削除に失敗しました", "warning");
    } finally {
      setIsResetting(false);
    }
  };

  const handleLoadDemo = async () => {
    if (!confirm("既存データを削除してデモデータを挿入しますか？")) {
      return;
    }

    setIsLoadingDemo(true);
    try {
      const res = await fetch("/api/internal/reset-demo-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error("デモデータ挿入に失敗しました");
      }

      const data = await res.json();
      showToast(
        `デモデータを挿入しました（タスク: ${data.counts?.tasks || 0}件、ナレッジ: ${data.counts?.knowledge || 0}件）`,
        "success"
      );

      // 少し待ってからページをリロード
      setTimeout(() => {
        window.location.href = "/";
      }, 1500);
    } catch (error) {
      console.error("Failed to load demo:", error);
      showToast("デモデータ挿入に失敗しました", "warning");
    } finally {
      setIsLoadingDemo(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 h-[calc(100vh-56px)] flex flex-col">
      {/* ヘッダー（設定タイトル + Googleカレンダー連携） */}
      <div className="flex items-center justify-between mb-4 lg:mb-6">
        <h1 className="text-xl lg:text-[28px] font-bold text-text-primary">設定</h1>

        {/* Googleカレンダー連携 */}
        {authLoading ? (
          <span className="text-xs text-text-secondary">読込中...</span>
        ) : isAuthenticated ? (
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-green-500 rounded-full"></span>
            <span className="text-xs text-text-secondary">{user?.email}</span>
            <button
              onClick={async () => {
                try {
                  await logout();
                } catch (error) {
                  console.error("Logout error:", error);
                }
              }}
              className="text-xs text-text-secondary underline hover:text-text-primary"
            >
              解除
            </button>
          </div>
        ) : (
          <button
            onClick={async () => {
              setIsLoggingIn(true);
              try {
                await login();
              } catch (error) {
                console.error("Login error:", error);
                alert("ログインに失敗しました");
              } finally {
                setIsLoggingIn(false);
              }
            }}
            disabled={isLoggingIn}
            className="text-xs px-3 py-1.5 bg-surface text-text-primary rounded hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            {isLoggingIn ? "接続中..." : "📅 カレンダー連携"}
          </button>
        )}
      </div>

      {/* PC: 2カラムレイアウト / モバイル: タブ切り替え */}
      <div className="flex-1 flex flex-col lg:flex-row lg:gap-6">
        {/* モバイル用タブ（PCでは非表示） */}
        <div className="flex border-b border-gray-200 mb-4 lg:hidden">
          <button
            onClick={() => setTab("memo")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "memo"
                ? "border-terracotta text-terracotta"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            プロフィールメモ
          </button>
          <button
            onClick={() => setTab("summary")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "summary"
                ? "border-terracotta text-terracotta"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            プロフィール
          </button>
        </div>

        {/* 左カラム: プロフィールメモ */}
        <div className={`flex-1 flex flex-col ${tab === "memo" ? "block" : "hidden"} lg:block`}>
          <div className="flex items-center justify-between mb-3 h-8">
            <h2 className="text-sm font-medium text-text-primary hidden lg:block">プロフィールメモ</h2>
            <AIButton
              onClick={handleSummarize}
              disabled={isSummarizing || summarizeDone || !profileMemo.trim()}
              size="sm"
            >
              {isSummarizing ? "整理中..." : summarizeDone ? "整理完了" : "整理する"}
            </AIButton>
          </div>
          <p className="text-xs text-text-secondary mb-2 h-8 lg:h-10">
            職種、会社、経験プロジェクト、役割、得意な領域、趣味などを入力してください。AIがタスク評価の参考にします。
          </p>
          <textarea
            value={profileMemo}
            onChange={(e) => setProfileMemo(e.target.value)}
            placeholder="例: Webエンジニア、スタートアップ勤務、新規プロダクト開発担当..."
            className="flex-1 resize-none p-3 rounded border border-gray-200 focus:border-terracotta focus:outline-none min-h-[200px]"
          />
        </div>

        {/* 右カラム: AI整理済みプロフィール */}
        <div className={`flex-1 flex flex-col ${tab === "summary" ? "block" : "hidden"} lg:block`}>
          <div className="flex items-center justify-between mb-3 h-8">
            <h2 className="text-sm font-medium text-text-primary hidden lg:block">AI整理済みプロフィール</h2>
          </div>
          <p className="text-xs text-text-secondary mb-2 h-8 lg:h-10">
            AIが整理したプロフィールの要約です。
          </p>
          <div className="flex-1 overflow-auto rounded-lg p-4 min-h-[200px]" style={{ backgroundColor: '#e5e7eb' }}>
            {summary ? (
              <p className="text-sm whitespace-pre-wrap" style={{ color: '#6b7280' }}>{summary}</p>
            ) : (
              <p className="text-sm" style={{ color: '#9ca3af' }}>
                プロフィールはまだありません。メモを入力し「整理する」を実行してください。
              </p>
            )}
          </div>
        </div>
      </div>

      {/* データ管理 */}
      <div className="mt-auto pt-8 flex flex-col lg:flex-row gap-3">
        <button
          onClick={handleLoadDemo}
          disabled={isLoadingDemo || isResetting}
          className="btn btn-secondary flex-1 disabled:opacity-50"
        >
          {isLoadingDemo ? "挿入中..." : "デモデータを挿入"}
        </button>
        <button
          onClick={handleReset}
          disabled={isResetting || isLoadingDemo}
          className="btn btn-danger flex-1 disabled:opacity-50"
        >
          {isResetting ? "削除中..." : "データを全削除"}
        </button>
      </div>
    </div>
  );
}

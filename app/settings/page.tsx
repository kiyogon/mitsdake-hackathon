"use client";

import { useState } from "react";
import { useAuth } from "@/lib/hooks/useAuth";

export default function SettingsPage() {
  const { user, isAuthenticated, loading: authLoading, login, logout } = useAuth();
  const [tab, setTab] = useState<"memo" | "summary" | "connect">("memo");
  const [profileMemo, setProfileMemo] = useState("");
  const [summary, setSummary] = useState("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleSummarize = async () => {
    if (!profileMemo.trim()) {
      alert("プロファイル情報を入力してください");
      return;
    }

    setIsSummarizing(true);
    try {
      const res = await fetch("/api/internal/summarize-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileMemo }),
      });

      if (!res.ok) {
        throw new Error("要約に失敗しました");
      }

      const data = await res.json();
      const summaryText = data.profile?.summary || "要約を生成できませんでした";
      const interests = data.profile?.interests?.join("、") || "";
      const workStyle = data.profile?.workStyle || "";
      setSummary([summaryText, interests ? `興味: ${interests}` : "", workStyle ? `仕事スタイル: ${workStyle}` : ""].filter(Boolean).join("\n\n"));
      setTab("summary");
    } catch (error) {
      console.error("Failed to summarize:", error);
      alert("要約に失敗しました");
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleReset = () => {
    if (confirm("すべてのデータをリセットしますか？この操作は取り消せません。")) {
      alert("データリセット機能は実装予定です");
    }
  };

  return (
    <div className="p-4 h-[calc(100vh-48px)] flex flex-col">
      {/* ヘッダー */}
      <h1 className="text-xl font-bold text-text-primary mb-4">設定</h1>

      {/* タブ */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setTab("memo")}
          className={`chip ${tab === "memo" ? "chip-active" : "chip-default"}`}
        >
          メモ
        </button>
        <button
          onClick={() => setTab("summary")}
          className={`chip ${tab === "summary" ? "chip-active" : "chip-default"}`}
        >
          要約
        </button>
        <button
          onClick={() => setTab("connect")}
          className={`chip ${tab === "connect" ? "chip-active" : "chip-default"}`}
        >
          連携
        </button>
      </div>

      {/* コンテンツ */}
      {tab === "memo" ? (
        <div className="flex-1 flex flex-col">
          <p className="text-sm text-text-secondary mb-3">
            得意分野、会社タイプ、プロジェクト、役割などを入力してください。
            AIがタスク評価の参考にします。
          </p>
          <textarea
            value={profileMemo}
            onChange={(e) => setProfileMemo(e.target.value)}
            placeholder="例: Webエンジニア、スタートアップ勤務、新規プロダクト開発担当..."
            className="flex-1 resize-none mb-4"
          />
          <button
            onClick={handleSummarize}
            disabled={isSummarizing || !profileMemo.trim()}
            className="btn bg-gradient-to-r from-terracotta to-mustard text-white w-full disabled:opacity-50"
          >
            {isSummarizing ? "要約中..." : "AIで要約する"}
          </button>
        </div>
      ) : tab === "summary" ? (
        <div className="flex-1">
          <p className="text-sm text-text-secondary mb-3">
            AIが生成したあなたのプロファイル要約です。
          </p>
          <div className="card">
            {summary ? (
              <p className="text-text-primary text-sm whitespace-pre-wrap">{summary}</p>
            ) : (
              <p className="text-text-secondary text-sm">
                要約はまだありません。メモタブで情報を入力し、「AIで要約する」を実行してください。
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1">
          <p className="text-sm text-text-secondary mb-3">
            外部サービスと連携して、より便利にMITSUDAKEを使えます。
          </p>

          {/* Googleカレンダー連携 */}
          <div className="card mb-4">
            <h3 className="text-sm font-medium text-text-primary mb-2">
              Googleカレンダー
            </h3>
            {authLoading ? (
              <p className="text-sm text-text-secondary">読み込み中...</p>
            ) : isAuthenticated ? (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                  <span className="text-sm text-text-primary">連携済み</span>
                </div>
                <p className="text-xs text-text-secondary mb-3">
                  {user?.email}
                </p>
                <button
                  onClick={async () => {
                    try {
                      await logout();
                    } catch (error) {
                      console.error("Logout error:", error);
                    }
                  }}
                  className="btn btn-secondary text-sm w-full"
                >
                  連携を解除
                </button>
              </div>
            ) : (
              <div>
                <p className="text-xs text-text-secondary mb-3">
                  Googleアカウントと連携すると、今日の予定がメイン画面に表示されます。
                </p>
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
                  className="btn bg-gradient-to-r from-terracotta to-mustard text-white text-sm w-full disabled:opacity-50"
                >
                  {isLoggingIn ? "接続中..." : "Googleでログイン"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* データリセット */}
      <div className="mt-auto pt-8">
        <button
          onClick={handleReset}
          className="btn btn-danger w-full"
        >
          データリセット
        </button>
      </div>
    </div>
  );
}

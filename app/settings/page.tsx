"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { AIButton } from "@/components/ui/AIButton";
import { useProjectTags, useCreateProjectTag, useUpdateProjectTag, useDeleteProjectTag } from "@/lib/hooks/use-queries-v2";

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

  // 案件タグ管理
  const { data: projectTags, isLoading: isLoadingTags } = useProjectTags();
  const createProjectTag = useCreateProjectTag();
  const updateProjectTag = useUpdateProjectTag();
  const deleteProjectTag = useDeleteProjectTag();
  const [isTagFormOpen, setIsTagFormOpen] = useState(false);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#3B82F6");

  // 案件タグの追加/編集
  const handleSaveTag = async () => {
    if (!tagName.trim()) {
      showToast("タグ名を入力してください", "warning");
      return;
    }

    try {
      if (editingTagId) {
        await updateProjectTag.mutateAsync({
          id: editingTagId,
          data: { name: tagName.trim(), color: tagColor }
        });
        showToast("タグを更新しました", "success");
      } else {
        await createProjectTag.mutateAsync({
          name: tagName.trim(),
          color: tagColor
        });
        showToast("タグを追加しました", "success");
      }
      resetTagForm();
    } catch (error) {
      console.error("Failed to save tag:", error);
      showToast("タグの保存に失敗しました", "warning");
    }
  };

  // 案件タグの削除
  const handleDeleteTag = async (tagId: string) => {
    if (!confirm("このタグを削除しますか？関連するやるかもからもタグが外れます。")) return;

    try {
      await deleteProjectTag.mutateAsync(tagId);
      showToast("タグを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete tag:", error);
      showToast("タグの削除に失敗しました", "warning");
    }
  };

  // タグフォームリセット
  const resetTagForm = () => {
    setIsTagFormOpen(false);
    setEditingTagId(null);
    setTagName("");
    setTagColor("#3B82F6");
  };

  // 編集モード開始
  const startEditTag = (tag: { id: string; name: string; color: string }) => {
    setEditingTagId(tag.id);
    setTagName(tag.name);
    setTagColor(tag.color);
    setIsTagFormOpen(true);
  };

  // プリセットカラー
  const presetColors = [
    "#3B82F6", // Blue
    "#10B981", // Green
    "#F59E0B", // Amber
    "#EF4444", // Red
    "#8B5CF6", // Purple
    "#EC4899", // Pink
    "#6B7280", // Gray
    "#c4785c", // Terracotta
  ];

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

      {/* 案件タグ管理 */}
      <div className="mt-6 pt-6 border-t border-divider">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-medium text-text-primary">案件タグ</h2>
          <button
            onClick={() => {
              resetTagForm();
              setIsTagFormOpen(true);
            }}
            className="text-xs px-3 py-1 bg-terracotta text-white rounded-lg"
          >
            + 追加
          </button>
        </div>

        {/* タグフォーム */}
        {isTagFormOpen && (
          <div className="mb-4 p-4 bg-surface rounded-lg">
            <div className="flex items-center gap-3 mb-3">
              <input
                type="text"
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="タグ名 (例: A社)"
                className="flex-1 px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
              />
              <div className="flex gap-1">
                {presetColors.map((color) => (
                  <button
                    key={color}
                    onClick={() => setTagColor(color)}
                    className={`w-6 h-6 rounded-full ${tagColor === color ? "ring-2 ring-offset-2 ring-terracotta" : ""}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSaveTag}
                disabled={createProjectTag.isPending || updateProjectTag.isPending}
                className="text-xs px-4 py-2 bg-terracotta text-white rounded-lg disabled:opacity-50"
              >
                {editingTagId ? "更新" : "追加"}
              </button>
              <button
                onClick={resetTagForm}
                className="text-xs px-4 py-2 bg-gray-200 text-gray-700 rounded-lg"
              >
                キャンセル
              </button>
            </div>
          </div>
        )}

        {/* タグ一覧 */}
        {isLoadingTags ? (
          <p className="text-sm text-text-secondary">読み込み中...</p>
        ) : (projectTags || []).length === 0 ? (
          <p className="text-sm text-text-secondary">案件タグがありません</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {(projectTags || []).map((tag) => (
              <div
                key={tag.id}
                className="flex items-center gap-2 px-3 py-1 rounded-full cursor-pointer hover:opacity-80"
                style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                onClick={() => startEditTag(tag)}
              >
                <span className="text-sm font-medium">{tag.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteTag(tag.id);
                  }}
                  className="text-xs opacity-60 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* リンク */}
      <div className="mt-6 pt-6 border-t border-divider">
        <Link
          href="/archives"
          className="flex items-center justify-between p-3 bg-surface rounded-lg hover:bg-gray-100 transition-colors"
        >
          <span className="text-sm text-text-primary">アーカイブを見る</span>
          <span className="text-text-secondary">→</span>
        </Link>
      </div>

      {/* データ管理 */}
      <div className="mt-6 pt-6 border-t border-divider flex flex-col lg:flex-row gap-3">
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

"use client";

import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AIButton } from "@/components/ui/AIButton";
import { useDebounce } from "@/lib/hooks/useDebounce";
import {
  useProjectTags, useCreateProjectTag, useUpdateProjectTag, useDeleteProjectTag,
  useProfile, useUpdateProfile,
  useArchives,
  useGoogleCalendars, useCreateGoogleCalendar, useDeleteGoogleCalendar,
} from "@/lib/hooks/use-queries-v2";
import { syncedFetch } from "@/lib/sync/synced-fetch";
import { AILoadingOverlay } from "@/components/ui/AILoadingOverlay";
import { useQueryClient } from "@tanstack/react-query";
import { AUTO_RESET_DELAY_MS } from "@/lib/constants/timing";

type SettingsTab = "profile" | "scoring" | "archive";
type ArchiveFilter = "all" | "completed" | "forgotten";

export default function SettingsPage() {
  const { user, isAuthenticated, loading: authLoading, login, logout } = useAuth();
  const { showToast } = useToast();
  const { showConfirm, ConfirmDialogElement } = useConfirmDialog();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SettingsTab>("profile");

  // Profile state
  const [profileMemo, setProfileMemo] = useState("");
  const [summary, setSummary] = useState("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summarizeDone, setSummarizeDone] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [profileSubTab, setProfileSubTab] = useState<"memo" | "summary">("memo");

  // Scoring state
  const [scoringPrompt, setScoringPrompt] = useState("");
  const [scoringLoaded, setScoringLoaded] = useState(false);
  const debouncedScoringPrompt = useDebounce(scoringPrompt, 1000);

  // Profile hooks
  const { data: profileData } = useProfile();
  const updateProfile = useUpdateProfile();

  // プロフィールデータ初期化
  useEffect(() => {
    if (profileData && !scoringLoaded) {
      setProfileMemo(profileData.profile_memo || "");
      setSummary(profileData.ai_organized_profile || "");
      setScoringPrompt(profileData.scoring_prompt || "");
      setScoringLoaded(true);
    }
  }, [profileData, scoringLoaded]);

  // スコアリングプロンプト自動保存（デバウンス + syncedFetch）
  useEffect(() => {
    if (!scoringLoaded) return;
    if (debouncedScoringPrompt === (profileData?.scoring_prompt || "")) return;
    syncedFetch('/api/v2/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scoring_prompt: debouncedScoringPrompt }),
    }).then(({ ok }) => {
      if (ok) {
        queryClient.invalidateQueries({ queryKey: ['profile'] });
        showToast("スコアリング設定を保存しました", "success");
      }
    });
  }, [debouncedScoringPrompt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Archive state
  const { data: archives, isLoading: isLoadingArchives } = useArchives();
  const { data: projectTags, isLoading: isLoadingTags } = useProjectTags();
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("all");
  const [archiveSearch, setArchiveSearch] = useState("");

  // カレンダー管理
  const { data: googleCalendars, isLoading: isLoadingCalendars } = useGoogleCalendars();
  const createGoogleCalendar = useCreateGoogleCalendar();
  const deleteGoogleCalendar = useDeleteGoogleCalendar();
  const [isCalendarAdding, setIsCalendarAdding] = useState(false);
  const [availableCalendars, setAvailableCalendars] = useState<{ id: string; summary: string; backgroundColor: string }[]>([]);
  const [isLoadingAvailable, setIsLoadingAvailable] = useState(false);

  // 案件タグ管理
  const createProjectTag = useCreateProjectTag();
  const updateProjectTag = useUpdateProjectTag();
  const deleteProjectTag = useDeleteProjectTag();
  const [isTagFormOpen, setIsTagFormOpen] = useState(false);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#3B82F6");

  // プロジェクトタグマップ
  const projectTagMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    (projectTags || []).forEach((tag) => map.set(tag.id, { name: tag.name, color: tag.color }));
    return map;
  }, [projectTags]);

  // フィルタリング済みアーカイブ
  const filteredArchives = useMemo(() => {
    if (!archives) return [];
    return archives
      .filter((archive) => {
        if (archiveFilter !== "all") {
          if (archiveFilter === "completed" && archive.archive_reason !== "completed") return false;
          if (archiveFilter === "forgotten" && archive.archive_reason !== "forgotten") return false;
        }
        if (archiveSearch.trim()) {
          const query = archiveSearch.toLowerCase();
          const title = archive.title?.toLowerCase() || "";
          const nextStep = archive.next_step?.toLowerCase() || "";
          if (!title.includes(query) && !nextStep.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.archived_at).getTime() - new Date(a.archived_at).getTime());
  }, [archives, archiveFilter, archiveSearch]);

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

  const handleDeleteTag = async (tagId: string) => {
    const ok = await showConfirm({ message: "このタグを削除しますか？関連するやるかもからもタグが外れます。", variant: "danger" });
    if (!ok) return;
    try {
      await deleteProjectTag.mutateAsync(tagId);
      showToast("タグを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete tag:", error);
      showToast("タグの削除に失敗しました", "warning");
    }
  };

  const resetTagForm = () => {
    setIsTagFormOpen(false);
    setEditingTagId(null);
    setTagName("");
    setTagColor("#3B82F6");
  };

  const startEditTag = (tag: { id: string; name: string; color: string }) => {
    setEditingTagId(tag.id);
    setTagName(tag.name);
    setTagColor(tag.color);
    setIsTagFormOpen(true);
  };

  // カレンダー追加: Google Calendar一覧を取得
  const handleFetchAvailableCalendars = async () => {
    setIsLoadingAvailable(true);
    setIsCalendarAdding(true);
    try {
      const res = await fetch("/api/calendar/events", { method: "POST" });
      if (!res.ok) throw new Error("カレンダー一覧の取得に失敗しました");
      const data = await res.json();
      setAvailableCalendars(data.calendars || []);
    } catch (error) {
      console.error("Failed to fetch available calendars:", error);
      showToast("カレンダー一覧の取得に失敗しました。Google連携を確認してください。", "warning");
      setIsCalendarAdding(false);
    } finally {
      setIsLoadingAvailable(false);
    }
  };

  // カレンダー選択して登録
  const handleAddCalendar = async (cal: { id: string; summary: string; backgroundColor: string }) => {
    try {
      await createGoogleCalendar.mutateAsync({
        user_id: user?.id || "",
        calendar_id: cal.id,
        name: cal.summary,
        color: cal.backgroundColor || "#3B82F6",
        enabled: true,
      });
      showToast(`「${cal.summary}」を追加しました`, "success");
      // 追加後、一覧から除去
      setAvailableCalendars((prev) => prev.filter((c) => c.id !== cal.id));
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : "";
      if (errMsg.includes("DUPLICATE_CALENDAR") || errMsg.includes("既に登録")) {
        showToast("このカレンダーは既に登録されています", "warning");
      } else {
        showToast("カレンダーの追加に失敗しました", "warning");
      }
    }
  };

  // カレンダー削除
  const handleDeleteCalendar = async (calId: string, calName: string) => {
    const ok = await showConfirm({ message: `「${calName}」を削除しますか？`, variant: "danger" });
    if (!ok) return;
    try {
      await deleteGoogleCalendar.mutateAsync(calId);
      showToast("カレンダーを削除しました", "success");
    } catch (error) {
      console.error("Failed to delete calendar:", error);
      showToast("カレンダーの削除に失敗しました", "warning");
    }
  };

  // 「3つだけ」テーマに沿った暖色系・落ち着いたパレット
  const presetColors = [
    { color: "#3B82F6", name: "ブルー" },
    { color: "#10B981", name: "グリーン" },
    { color: "#C4785C", name: "テラコッタ" },
    { color: "#D4A84B", name: "マスタード" },
    { color: "#8B5CF6", name: "パープル" },
    { color: "#9B7653", name: "ブラウン" },
    { color: "#E06C75", name: "コーラル" },
    { color: "#6B7280", name: "グレー" },
  ];

  const handleSummarize = async () => {
    if (!profileMemo.trim()) {
      showToast("プロファイル情報を入力してください", "warning");
      return;
    }
    setIsSummarizing(true);
    setSummarizeDone(false);
    try {
      const res = await fetch("/api/v2/profile/organize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_memo: profileMemo }),
      });
      if (!res.ok) throw new Error("整理に失敗しました");
      const data = await res.json();
      showToast("プロファイルを整理しました", "success");
      setSummarizeDone(true);
      const organized = data?.data?.ai_organized_profile || "整理を生成できませんでした";
      setSummary(organized);
      setProfileSubTab("summary");
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      setTimeout(() => setSummarizeDone(false), AUTO_RESET_DELAY_MS);
    } catch (error) {
      console.error("Failed to summarize:", error);
      showToast("整理に失敗しました", "warning");
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleReset = async () => {
    const ok = await showConfirm({ title: "データ全削除", message: "すべてのデータを削除しますか？この操作は取り消せません。", variant: "danger", okLabel: "全削除" });
    if (!ok) return;
    setIsResetting(true);
    try {
      const res = await fetch("/api/internal/clear-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("削除に失敗しました");
      showToast("すべてのデータを削除しました", "success");
      setTimeout(() => { window.location.href = "/"; }, 1500);
    } catch (error) {
      console.error("Failed to reset:", error);
      showToast("データ削除に失敗しました", "warning");
    } finally {
      setIsResetting(false);
    }
  };

  const handleLoadDemo = async () => {
    const ok = await showConfirm({ message: "既存データを削除してデモデータを挿入しますか？", okLabel: "挿入する" });
    if (!ok) return;
    setIsLoadingDemo(true);
    try {
      const res = await fetch("/api/internal/reset-demo-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("デモデータ挿入に失敗しました");
      const data = await res.json();
      localStorage.removeItem('mitsudake_memo_cache');
      showToast(
        `デモデータを挿入しました（やるかも: ${data.counts?.todos || 0}件、ノート: ${data.counts?.notes || 0}件）`,
        "success"
      );
      setTimeout(() => { window.location.href = "/"; }, 1500);
    } catch (error) {
      console.error("Failed to load demo:", error);
      showToast("デモデータ挿入に失敗しました", "warning");
    } finally {
      setIsLoadingDemo(false);
    }
  };

  // アーカイブ復元
  const handleRestore = async (archiveId: string) => {
    try {
      const res = await fetch(`/api/v2/archives/${archiveId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });
      if (!res.ok) throw new Error("復元に失敗しました");
      showToast("復元しました", "success");
      queryClient.invalidateQueries({ queryKey: ["archives"] });
      queryClient.invalidateQueries({ queryKey: ["todos"] });
    } catch (error) {
      console.error("Failed to restore:", error);
      showToast("復元に失敗しました", "warning");
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("ja-JP", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  };

  return (
    <div className="p-4 lg:p-8 h-[calc(100vh-56px)] flex flex-col">
      {ConfirmDialogElement}
      <AILoadingOverlay visible={isSummarizing} message="プロフィールを整理しています..." />
      {/* ヘッダー */}
      <div className="flex items-center justify-between mb-4 lg:mb-6">
        <h1 className="text-xl lg:text-[28px] font-bold text-text-primary">設定</h1>
        {authLoading ? (
          <span className="text-xs text-text-secondary">読込中...</span>
        ) : isAuthenticated ? (
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-green-500 rounded-full"></span>
            <span className="text-xs text-text-secondary">{user?.email}</span>
            <button
              onClick={async () => {
                try { await logout(); } catch (error) { console.error("Logout error:", error); }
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
              try { await login(); } catch (error) { console.error("Login error:", error); alert("ログインに失敗しました"); } finally { setIsLoggingIn(false); }
            }}
            disabled={isLoggingIn}
            className="text-xs px-3 py-1.5 bg-surface text-text-primary rounded hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            {isLoggingIn ? "接続中..." : "カレンダー連携"}
          </button>
        )}
      </div>

      {/* 3タブナビゲーション */}
      <div className="flex border-b border-gray-200 mb-4">
        {([
          { key: "profile" as const, label: "プロフィール" },
          { key: "scoring" as const, label: "スコアリング" },
          { key: "archive" as const, label: "アーカイブ" },
        ]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t.key
                ? "border-terracotta text-terracotta"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* タブコンテンツ */}
      <div className="flex-1 overflow-auto">

        {/* ========== プロフィールタブ ========== */}
        {tab === "profile" && (
          <div className="flex flex-col gap-6">
            {/* プロフィールメモ / AI整理結果 */}
            <div className="flex flex-col">
              {/* サブタブ */}
              <div className="flex border-b border-gray-200 mb-4">
                <button
                  onClick={() => setProfileSubTab("memo")}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                    profileSubTab === "memo"
                      ? "border-terracotta text-terracotta"
                      : "border-transparent text-text-secondary hover:text-text-primary"
                  }`}
                >
                  プロフィールメモ
                </button>
                <button
                  onClick={() => setProfileSubTab("summary")}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                    profileSubTab === "summary"
                      ? "border-terracotta text-terracotta"
                      : "border-transparent text-text-secondary hover:text-text-primary"
                  }`}
                >
                  AIメモリ
                </button>
              </div>

              {/* プロフィールメモ */}
              <div className={`flex-1 flex flex-col ${profileSubTab === "memo" ? "block" : "hidden"}`}>
                <div className="flex items-center justify-between mb-3 h-8">
                  <h2 className="text-sm font-medium text-text-primary">プロフィールメモ</h2>
                  <AIButton
                    onClick={handleSummarize}
                    disabled={isSummarizing || summarizeDone || !profileMemo.trim()}
                    size="sm"
                  >
                    {isSummarizing ? "整理中..." : summarizeDone ? "整理完了" : "整理する"}
                  </AIButton>
                </div>
                <p className="text-xs text-text-secondary mb-2">
                  年齢、職種、案件名、案件ごとの役割などを入力してください。整理するを押すとAIが最小限の情報に構造化します。
                </p>
                <textarea
                  value={profileMemo}
                  onChange={(e) => setProfileMemo(e.target.value)}
                  placeholder={"例:\n40歳、フリーランスエンジニア、3社（A社、B社、C社）の案件を掛け持ち\nA社: AIコンサル\nB社: DXコンサル\nC社: プロトタイプ開発"}
                  className="flex-1 resize-none p-3 rounded border border-gray-200 focus:border-terracotta focus:outline-none min-h-[200px]"
                />
              </div>

              {/* AI整理済みプロフィール */}
              <div className={`flex-1 flex flex-col ${profileSubTab === "summary" ? "block" : "hidden"}`}>
                <div className="flex items-center justify-between mb-3 h-8">
                  <h2 className="text-sm font-medium text-text-primary">AIメモリ</h2>
                </div>
                <p className="text-xs text-text-secondary mb-2">
                  プロフィールメモからAIが抽出した、タスク判断に必要な最小構成のメモです。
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

            {/* カレンダー管理 */}
            <div className="pt-6 border-t border-divider">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-medium text-text-primary">Googleカレンダー</h2>
                {isAuthenticated && (
                  <button
                    onClick={handleFetchAvailableCalendars}
                    disabled={isLoadingAvailable}
                    className="text-xs px-3 py-1 bg-terracotta text-white rounded-lg disabled:opacity-50"
                  >
                    {isLoadingAvailable ? "取得中..." : "+ カレンダー追加"}
                  </button>
                )}
              </div>

              {!isAuthenticated ? (
                <p className="text-sm text-text-secondary">カレンダー連携するにはGoogle認証が必要です。</p>
              ) : isLoadingCalendars ? (
                <p className="text-sm text-text-secondary">読み込み中...</p>
              ) : (googleCalendars || []).length === 0 ? (
                <p className="text-sm text-text-secondary">登録済みカレンダーがありません</p>
              ) : (
                <div className="space-y-2 mb-4">
                  {(googleCalendars || []).map((cal) => (
                    <div key={cal.id} className="flex items-center justify-between p-3 bg-surface rounded-lg">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: cal.color }}
                        />
                        <span className="text-sm text-text-primary">{cal.name}</span>
                      </div>
                      <button
                        onClick={() => handleDeleteCalendar(cal.id, cal.name)}
                        className="text-xs text-text-secondary hover:text-red-500"
                      >
                        削除
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* カレンダー選択パネル */}
              {isCalendarAdding && (
                <div className="mt-3 p-4 bg-surface rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-medium text-text-primary">追加するカレンダーを選択</p>
                    <button
                      onClick={() => { setIsCalendarAdding(false); setAvailableCalendars([]); }}
                      className="text-xs text-text-secondary hover:text-text-primary"
                    >
                      閉じる
                    </button>
                  </div>
                  {isLoadingAvailable ? (
                    <p className="text-sm text-text-secondary">Google Calendarから取得中...</p>
                  ) : availableCalendars.length === 0 ? (
                    <p className="text-sm text-text-secondary">追加可能なカレンダーがありません</p>
                  ) : (
                    <div className="space-y-2">
                      {availableCalendars.map((cal) => {
                        const alreadyRegistered = (googleCalendars || []).some((gc) => gc.calendar_id === cal.id);
                        return (
                          <button
                            key={cal.id}
                            onClick={() => !alreadyRegistered && handleAddCalendar(cal)}
                            disabled={alreadyRegistered || createGoogleCalendar.isPending}
                            className={`w-full flex items-center gap-2 p-3 rounded-lg text-left transition-colors ${
                              alreadyRegistered
                                ? "opacity-50 cursor-not-allowed bg-gray-50"
                                : "hover:bg-gray-100 cursor-pointer"
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: cal.backgroundColor || "#3B82F6" }}
                            />
                            <span className="text-sm text-text-primary flex-1">{cal.summary}</span>
                            {alreadyRegistered && (
                              <span className="text-xs text-text-secondary">登録済み</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 案件タグ管理 */}
            <div className="pt-6 border-t border-divider">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-medium text-text-primary">案件タグ</h2>
                <button
                  onClick={() => { resetTagForm(); setIsTagFormOpen(true); }}
                  className="text-xs px-3 py-1 bg-terracotta text-white rounded-lg"
                >
                  + 追加
                </button>
              </div>

              {isTagFormOpen && (
                <div className="mb-4 p-4 bg-surface rounded-lg">
                  {/* タグ名入力 + プレビュー */}
                  <div className="flex items-center gap-3 mb-3">
                    <input
                      type="text"
                      value={tagName}
                      onChange={(e) => setTagName(e.target.value)}
                      placeholder="タグ名 (例: A社)"
                      className="flex-1 px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
                    />
                    {tagName.trim() && (
                      <span
                        className="text-xs px-3 py-1 rounded-full font-medium"
                        style={{ backgroundColor: `${tagColor}20`, color: tagColor }}
                      >
                        {tagName.trim()}
                      </span>
                    )}
                  </div>
                  {/* カラーパレット */}
                  <div className="mb-3">
                    <p className="text-xs text-text-secondary mb-2">カラー</p>
                    <div className="flex flex-wrap gap-2">
                      {presetColors.map((preset) => (
                        <button
                          key={preset.color}
                          onClick={() => setTagColor(preset.color)}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs transition-all ${
                            tagColor === preset.color
                              ? "ring-2 ring-offset-1 ring-terracotta font-bold"
                              : "hover:opacity-80"
                          }`}
                          style={{
                            backgroundColor: tagColor === preset.color ? `${preset.color}30` : `${preset.color}15`,
                            color: preset.color,
                          }}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: preset.color }}
                          />
                          {preset.name}
                        </button>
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
                    <button onClick={resetTagForm} className="text-xs px-4 py-2 bg-gray-200 text-gray-700 rounded-lg">
                      キャンセル
                    </button>
                  </div>
                </div>
              )}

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
                        onClick={(e) => { e.stopPropagation(); handleDeleteTag(tag.id); }}
                        className="text-xs opacity-60 hover:opacity-100"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* データ管理 */}
            <div className="pt-6 border-t border-divider flex flex-col gap-3">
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
        )}

        {/* ========== スコアリングタブ ========== */}
        {tab === "scoring" && (
          <div className="flex flex-col gap-4">
            <div>
              <h2 className="text-sm font-medium text-text-primary mb-2">スコアリングプロンプト</h2>
              <p className="text-xs text-text-secondary mb-3">
                やるかも登録時にAIがタスクの優先度を評価する際のプロンプトです。あなたの仕事の特性に合わせてカスタマイズできます。
              </p>
            </div>
            <textarea
              value={scoringPrompt}
              onChange={(e) => setScoringPrompt(e.target.value)}
              placeholder={`例:\n- 締め切りが近いタスクを優先\n- クライアント案件は社内タスクより高優先度\n- 30分以内で終わるタスクはスコアを少し上げる`}
              className="flex-1 resize-none p-3 rounded border border-gray-200 focus:border-terracotta focus:outline-none min-h-[300px]"
            />
            <p className="text-xs text-text-secondary">
              {updateProfile.isPending ? "保存中..." : "入力すると自動的に保存されます"}
            </p>
          </div>
        )}

        {/* ========== アーカイブタブ ========== */}
        {tab === "archive" && (
          <div className="flex flex-col gap-4">
            {/* フィルタ・検索 */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex gap-2">
                <button
                  onClick={() => setArchiveFilter("all")}
                  className={`chip ${archiveFilter === "all" ? "chip-active" : "chip-default"}`}
                >
                  All ({archives?.length || 0})
                </button>
                <button
                  onClick={() => setArchiveFilter("completed")}
                  className={`chip ${archiveFilter === "completed" ? "chip-active" : "chip-default"}`}
                >
                  完了
                </button>
                <button
                  onClick={() => setArchiveFilter("forgotten")}
                  className={`chip ${archiveFilter === "forgotten" ? "chip-active" : "chip-default"}`}
                >
                  忘れた
                </button>
              </div>
              <div className="flex-1">
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder="検索..."
                  className="w-full px-3 py-2 border border-divider rounded-lg focus:border-terracotta focus:outline-none text-sm"
                />
              </div>
            </div>

            {/* アーカイブ一覧 */}
            {isLoadingArchives ? (
              <div className="text-center py-12">
                <p className="text-text-secondary">読み込み中...</p>
              </div>
            ) : filteredArchives.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-text-secondary">アーカイブがありません</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredArchives.map((archive) => {
                  const tag = archive.project_tag_id ? projectTagMap.get(archive.project_tag_id) : null;
                  const isCompleted = archive.archive_reason === "completed";
                  return (
                    <div key={archive.id} className="card p-4">
                      <div className="flex items-start gap-3">
                        <span
                          className={`text-xs px-2 py-1 rounded-full flex-shrink-0 ${
                            isCompleted ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {isCompleted ? "完了" : "忘れた"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            {tag && (
                              <span
                                className="text-xs px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                              >
                                {tag.name}
                              </span>
                            )}
                            <p className="font-medium text-text-primary truncate">
                              {archive.title || "無題"}
                            </p>
                          </div>
                          {archive.next_step && (
                            <p className="text-sm text-terracotta mb-1">→ {archive.next_step}</p>
                          )}
                          <p className="text-xs text-text-secondary">
                            {formatDate(archive.archived_at)}
                            {archive.source_type && (
                              <span className="ml-2">
                                ({archive.source_type === "todo" ? "やるかも" : archive.source_type === "note" ? "ノート" : "仕分け候補"})
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRestore(archive.id)}
                          className="text-sm px-3 py-1 bg-terracotta/10 text-terracotta rounded-lg hover:bg-terracotta/20"
                        >
                          復元
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

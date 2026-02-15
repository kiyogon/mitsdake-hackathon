"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { useState } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { FocusProvider } from "@/components/focus/FocusContext";
import { FocusFloatBar } from "@/components/focus/FocusFloatBar";
import { SyncStatusBadge } from "@/components/ui/SyncStatusBadge";
import { useSyncEngine } from "@/lib/hooks/useSyncEngine";
import { useQueryPersistence } from "@/lib/hooks/useQueryPersistence";

/**
 * SyncEngineProvider - Sync Engine初期化 + キャッシュ永続化 + 同期ステータスバッジ
 * Phase 4: ローカルファースト同期強化
 */
function SyncEngineProvider({ children }: { children: React.ReactNode }) {
  const { syncStatus, pendingCount } = useSyncEngine();
  useQueryPersistence();

  return (
    <>
      {children}
      <SyncStatusBadge status={syncStatus} pendingCount={pendingCount} />
    </>
  );
}

/**
 * Providers - アプリ全体のプロバイダー
 *
 * Phase 40+: パフォーマンス改善
 * - AuthProviderを最上位に配置（認証状態を一元管理）
 * - getSession()は1回のみ、onAuthStateChange購読も1つのみ
 * Phase 4: SyncEngineProvider追加（ローカルファースト同期）
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000, // 1分
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <FocusProvider>
          <SyncEngineProvider>
            <ToastProvider>
              {children}
              <FocusFloatBar />
            </ToastProvider>
          </SyncEngineProvider>
        </FocusProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}

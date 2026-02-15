"use client";

/**
 * useAuth - 認証状態を取得するフック
 *
 * Phase 40+: パフォーマンス改善
 * - AuthProviderのContextから認証状態を取得
 * - 複数コンポーネントで呼んでも、実際のgetSession()は1回のみ
 *
 * 使用方法:
 *   const { user, loading, isAuthenticated, login, logout } = useAuth();
 */

import { useAuthContext } from "@/components/providers/AuthProvider";

export function useAuth() {
  return useAuthContext();
}

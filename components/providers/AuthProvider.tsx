"use client";

/**
 * AuthProvider - 認証状態を一元管理するContext Provider
 *
 * Phase 40+: パフォーマンス改善
 * - 複数コンポーネントでuseAuthを呼んでも、getSession()は1回のみ
 * - onAuthStateChange購読も1つのみ
 * - 認証状態はContext経由で全コンポーネントに共有
 */

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { User, Session } from "@supabase/supabase-js";
import {
  supabase,
  signInWithGoogle,
  signOut,
  isSupabaseClientConfigured,
} from "@/lib/supabase/client";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  getCalendarToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isConfigured = isSupabaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isConfigured);

  useEffect(() => {
    if (!isConfigured) {
      console.error(
        "Supabase env is missing. Set NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local and restart."
      );
      return;
    }

    // 初期セッション取得（1回のみ）
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Failed to get session:", error);
        setLoading(false); // エラー時もloading解除
      });

    // 認証状態の変更を監視（1つの購読のみ）
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, [isConfigured]);

  // 既存APIの移植
  const login = useCallback(async () => {
    if (!isSupabaseClientConfigured()) {
      throw new Error("Supabase env is not configured.");
    }
    const { error } = await signInWithGoogle();
    if (error) {
      console.error("Login error:", error);
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    if (!isSupabaseClientConfigured()) {
      setSession(null);
      setUser(null);
      return;
    }
    const { error } = await signOut();
    if (error) {
      console.error("Logout error:", error);
      throw error;
    }
  }, []);

  const getCalendarToken = useCallback(async () => {
    if (!isSupabaseClientConfigured()) {
      return null;
    }
    const { data } = await supabase.auth.getSession();
    return data.session?.provider_token || null;
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      session,
      loading,
      isAuthenticated: !!user,
      login,
      logout,
      getCalendarToken,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuthContext must be used within an AuthProvider");
  }
  return context;
}

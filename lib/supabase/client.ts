import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

const publicSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let browserClient: SupabaseClient<Database> | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(publicSupabaseUrl && publicSupabaseAnonKey);
}

function getBrowserSupabaseClient(): SupabaseClient<Database> {
  if (browserClient) return browserClient;

  if (!publicSupabaseUrl) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL is required. Set it in .env.local and restart dev server."
    );
  }
  if (!publicSupabaseAnonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY is required. Set it in .env.local and restart dev server."
    );
  }

  browserClient = createBrowserClient<Database>(
    publicSupabaseUrl,
    publicSupabaseAnonKey
  );
  return browserClient;
}

// ブラウザ用クライアント（認証対応）
export const supabase = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop, receiver) {
    const client = getBrowserSupabaseClient() as unknown as Record<PropertyKey, unknown>;
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? (value as Function).bind(client) : value;
  },
});

// Google Calendar APIスコープ
export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
];

// Googleログイン
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      scopes: GOOGLE_CALENDAR_SCOPES.join(" "),
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });
  return { data, error };
}

// ログアウト
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return { error };
}

// 現在のセッション取得
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  return { session: data.session, error };
}

// プロバイダートークン取得（Google Calendar API用）
export async function getProviderToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.provider_token || null;
}

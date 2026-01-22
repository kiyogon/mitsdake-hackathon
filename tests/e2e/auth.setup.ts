import { test as setup, expect } from "@playwright/test";
import { supabaseAdmin, ensureTestUserInUsersTable } from "./helpers/supabase-admin";

const TEST_USER_EMAIL = "e2e-test@mitsdake.test";
const TEST_USER_PASSWORD = "TestPassword123!";
const AUTH_FILE = "./tests/e2e/.auth/user.json";

// @supabase/ssr のCookieチャンキング実装を模倣
function chunkString(str: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < str.length; i += size) {
    chunks.push(str.slice(i, i + size));
  }
  return chunks;
}

setup("authenticate", async ({ page, context }) => {
  // 1. テストユーザーを作成または取得（パスワード付き）
  const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
  let testUser = existingUsers?.users?.find((u) => u.email === TEST_USER_EMAIL);

  if (!testUser) {
    // 新規ユーザー作成（パスワード付き）
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
      email_confirm: true,
      user_metadata: { name: "Test User" },
    });

    if (error) {
      throw new Error(`Failed to create test user: ${error.message}`);
    }
    testUser = data.user;
  } else {
    // 既存ユーザーのパスワードを更新
    await supabaseAdmin.auth.admin.updateUserById(testUser.id, {
      password: TEST_USER_PASSWORD,
    });
  }

  // 1.5. usersテーブルにも追加（外部キー制約対応）
  await ensureTestUserInUsersTable(testUser.id);

  console.log(`Test user ready: ${testUser.id}`);

  // 2. signInWithPasswordでセッションを作成
  const { data: signInData, error: signInError } =
    await supabaseAdmin.auth.signInWithPassword({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
    });

  if (signInError) {
    throw new Error(`Failed to sign in: ${signInError.message}`);
  }

  const session = signInData.session;
  if (!session) {
    throw new Error("No session returned from signIn");
  }

  // 3. Supabase SSRが使用するCookie形式でセッションを設定
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const projectRef = supabaseUrl.replace("https://", "").replace(".supabase.co", "");

  // @supabase/ssr が使用するCookie名
  const authCookieName = `sb-${projectRef}-auth-token`;

  // セッションデータをJSON文字列化
  const sessionData = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    expires_in: session.expires_in,
    token_type: session.token_type,
    user: session.user,
  };

  // Base64エンコード（@supabase/ssr形式）
  const jsonStr = JSON.stringify(sessionData);
  const base64Value = `base64-${Buffer.from(jsonStr).toString("base64")}`;

  // @supabase/ssr はCookieを3180バイトのチャンクに分割
  const CHUNK_SIZE = 3180;
  const chunks = chunkString(base64Value, CHUNK_SIZE);

  // Cookieを設定
  const cookies = chunks.map((chunk, index) => ({
    name: `${authCookieName}.${index}`,
    value: chunk,
    domain: "localhost",
    path: "/",
    httpOnly: false,
    secure: false,
    sameSite: "Lax" as const,
  }));

  await context.addCookies(cookies);

  console.log(`Set ${cookies.length} auth cookie chunk(s)`);

  // 4. ページにアクセス（タイムアウトを延長）
  await page.goto("http://localhost:3000/", { timeout: 60000, waitUntil: "domcontentloaded" });

  // 5. 認証状態を確認（ログインページにリダイレクトされないこと）
  await page.waitForTimeout(3000);
  await expect(page).not.toHaveURL(/\/login/, { timeout: 10000 });

  // 6. 認証済み状態を保存
  await page.context().storageState({ path: AUTH_FILE });
  console.log(`Auth state saved to ${AUTH_FILE}`);
});

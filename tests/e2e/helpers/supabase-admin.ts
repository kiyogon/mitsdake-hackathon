import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * Service Role Keyを使用したSupabase Adminクライアント
 * RLSをバイパスして全データにアクセス可能
 * テスト専用 - 本番環境では使用禁止
 */
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

/**
 * テスト用ユーザーを作成または取得
 */
export async function getOrCreateTestUser(email: string) {
  // 既存ユーザーを検索
  const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = existingUsers?.users?.find((u) => u.email === email);

  if (existingUser) {
    return existingUser;
  }

  // 新規ユーザー作成
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: "Test User" },
  });

  if (error) {
    throw new Error(`Failed to create test user: ${error.message}`);
  }

  return data.user;
}

/**
 * テスト用ユーザーのセッションを生成
 */
export async function generateTestSession(userId: string) {
  const { data, error } =
    await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: "test@example.com",
    });

  if (error) {
    throw new Error(`Failed to generate session: ${error.message}`);
  }

  return data;
}

/**
 * テスト用データのクリーンアップ
 */
export async function cleanupTestData(userId: string) {
  // タスクスコア削除（外部キー制約のため先に削除）
  await supabaseAdmin.from("task_scores").delete().eq("user_id", userId);
  // デイリーフォーカス削除
  await supabaseAdmin.from("daily_focus").delete().eq("user_id", userId);
  // タスク削除
  await supabaseAdmin.from("tasks").delete().eq("user_id", userId);
  // メモ削除
  await supabaseAdmin.from("memos").delete().eq("user_id", userId);
  // ナレッジ削除
  await supabaseAdmin.from("knowledge_items").delete().eq("user_id", userId);
}

/**
 * テストユーザーをusersテーブルに追加（外部キー制約対応）
 * google_account_idも設定してAPIが認識できるようにする
 */
export async function ensureTestUserInUsersTable(authUserId: string) {
  // google_account_idで検索（APIはこの方法でユーザーを検索する）
  const { data: existingByGoogle } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("google_account_id", authUserId)
    .single();

  if (existingByGoogle) {
    return existingByGoogle;
  }

  // 既存のidで検索
  const { data: existingById } = await supabaseAdmin
    .from("users")
    .select("id, google_account_id")
    .eq("id", authUserId)
    .single();

  if (existingById) {
    // google_account_idが未設定なら更新
    if (!existingById.google_account_id) {
      await supabaseAdmin
        .from("users")
        .update({ google_account_id: authUserId })
        .eq("id", authUserId);
    }
    return existingById;
  }

  // 存在しない場合は追加
  const { data, error } = await supabaseAdmin
    .from("users")
    .insert({
      id: authUserId,
      google_account_id: authUserId,
      name: "Test User",
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create user in users table: ${error.message}`);
  }
  return data;
}

/**
 * テストユーザーIDを取得（auth.users.id）
 */
export async function getTestUserId(email: string): Promise<string> {
  const { data: users } = await supabaseAdmin.auth.admin.listUsers();
  const user = users?.users?.find((u) => u.email === email);
  if (!user) {
    throw new Error(`Test user not found: ${email}`);
  }
  return user.id;
}

/**
 * テストユーザーのpublic.users.idを取得
 * APIはgoogle_account_idでusersテーブルを検索し、そのidでデータを参照する
 */
export async function getTestUserDbId(email: string): Promise<string> {
  const authUserId = await getTestUserId(email);

  // google_account_idで検索
  const { data: user, error } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("google_account_id", authUserId)
    .single();

  if (error || !user) {
    throw new Error(`User not found in users table for google_account_id: ${authUserId}`);
  }
  return user.id;
}

/**
 * やることリスト(todos)をDBから取得（テスト検証用）
 * 注: APIは "todos" テーブルを使用している
 */
export async function getTodosByUserId(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("todos")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to get todos: ${error.message}`);
  }
  return data;
}

// 後方互換性のためのエイリアス
export const getTasksByUserId = getTodosByUserId;

/**
 * メモをDBから取得（テスト検証用）
 */
export async function getMemoByUserId(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("memos")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (error && error.code !== "PGRST116") {
    throw new Error(`Failed to get memo: ${error.message}`);
  }
  return data;
}

/**
 * ナレッジをDBから取得（テスト検証用）
 */
export async function getKnowledgeByUserId(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("knowledge_items")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to get knowledge: ${error.message}`);
  }
  return data;
}

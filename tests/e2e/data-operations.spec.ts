import { test, expect } from "@playwright/test";
import {
  supabaseAdmin,
  getTestUserId,
  getTestUserDbId,
  getTodosByUserId,
} from "./helpers/supabase-admin";

const TEST_USER_EMAIL = "e2e-test@mitsdake.test";

// ワーカー数を1にして直列実行を保証
test.describe.configure({ mode: "serial" });

// auth.users.id（v1 APIが使用）
let authUserId: string;
// public.users.id（v2 APIが使用）
let dbUserId: string;

// テストユーザーIDの初期化
test.beforeAll(async () => {
  authUserId = await getTestUserId(TEST_USER_EMAIL);
  dbUserId = await getTestUserDbId(TEST_USER_EMAIL);
});

test.describe("データ書き込みテスト", () => {
  test.describe("雑メモ機能", () => {
    test.beforeEach(async () => {
      // 雑メモをクリーンアップ（v1 APIはmemosテーブルを使用、user_idはauth.users.id）
      await supabaseAdmin.from("memos").delete().eq("user_id", authUserId);
    });

    test("雑メモを入力して自動保存される", async ({ page }) => {
      await page.goto("/memo");

      // ページ読み込み完了を待つ
      await page.waitForLoadState("networkidle");

      // 雑メモのテキストエリアを探す（プレースホルダーで特定）
      const textarea = page.locator("textarea[placeholder*='思いついた']").first();

      // textareaが存在しない場合は通常のtextareaを使用
      const targetTextarea = (await textarea.isVisible())
        ? textarea
        : page.locator("textarea").first();

      await expect(targetTextarea).toBeVisible({ timeout: 10000 });

      // テキストを入力
      await targetTextarea.fill("テストメモ\n2行目のメモ");

      // スクリーンショットで入力後の状態を確認
      await page.screenshot({ path: "test-results/memo-page-debug.png" });

      // 自動保存のデバウンス（1秒）+ networkリクエスト完了を待つ
      await page.waitForTimeout(3000);
      await page.waitForLoadState("networkidle");

      // DBで保存を確認
      const { data: memo, error } = await supabaseAdmin
        .from("memos")
        .select("*")
        .eq("user_id", authUserId)
        .single();

      // デバッグ: DBの全memosを確認
      if (!memo) {
        const { data: allMemos } = await supabaseAdmin.from("memos").select("*");
        console.log("authUserId:", authUserId);
        console.log("All memos:", JSON.stringify(allMemos, null, 2));
        console.log("Query error:", error);
      }

      expect(memo).not.toBeNull();
      expect(memo?.unsorted).toContain("テストメモ");
    });
  });

  test.describe("やること機能（todos）", () => {
    test.beforeEach(async () => {
      // やることリスト(todos)をクリーンアップ
      // /api/tasks は実際には todosテーブルを使用し、user_idはauth.users.idを使用
      await supabaseAdmin.from("todos").delete().eq("user_id", authUserId);
    });

    test("やることがホーム画面のやることタブに表示される", async ({ page }) => {
      // 事前にtodosを作成（/api/tasks APIはtodosテーブル、user_id=auth.users.idを使用）
      const { data: insertedTodos, error: insertError } = await supabaseAdmin
        .from("todos")
        .insert([
          {
            user_id: authUserId,
            title: "テストやること1",
            status: "active",
          },
          {
            user_id: authUserId,
            title: "テストやること2",
            status: "active",
          },
        ])
        .select();

      if (insertError) {
        throw new Error(`Failed to insert todos: ${insertError.message}`);
      }

      // ホーム画面にアクセス
      await page.goto("/");

      // 読み込み完了を待つ
      await page
        .waitForSelector("text=読み込み中...", { state: "hidden", timeout: 15000 })
        .catch(() => {});
      await page.waitForLoadState("networkidle");

      // 「やること」タブをクリック（PC画面の雑メモエリアにある）
      const todoTab = page.locator("text=やること").first();
      if (await todoTab.isVisible()) {
        await todoTab.click();
        await page.waitForTimeout(500);
      }

      // スクリーンショットを撮る
      await page.screenshot({ path: "test-results/home-todos-debug.png" });

      // やることタブ内にやることが表示される
      const todo1 = page.locator("text=テストやること1");
      const todo2 = page.locator("text=テストやること2");

      // 少なくとも1つは表示される
      const visible1 = await todo1.isVisible().catch(() => false);
      const visible2 = await todo2.isVisible().catch(() => false);

      expect(visible1 || visible2).toBe(true);
    });

    test("やることカードをクリックすると詳細モーダルが開く", async ({ page }) => {
      // 事前にtodoを作成
      const { data: inserted, error } = await supabaseAdmin
        .from("todos")
        .insert({
          user_id: authUserId,
          title: "詳細モーダルテスト",
          status: "active",
          next_step: "テスト次の一手",
        })
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(`Failed to insert todo: ${error?.message}`);
      }

      await page.goto("/");
      await page.waitForLoadState("networkidle");

      // 「やること」タブをクリック
      const todoTab = page.locator("text=やること").first();
      if (await todoTab.isVisible()) {
        await todoTab.click();
        await page.waitForTimeout(500);
      }

      // やることカードが表示されるまで待つ
      await page.waitForSelector("text=詳細モーダルテスト", { timeout: 15000 });

      // カードをクリック
      await page.click("text=詳細モーダルテスト");

      // モーダルが開くことを確認
      await expect(page.locator("text=やること詳細")).toBeVisible({ timeout: 5000 });

      // モーダル内の要素を確認（labelタグで特定）
      await expect(page.locator("label:has-text('やること名')")).toBeVisible();
      await expect(page.locator("label:has-text('次の一手')")).toBeVisible();

      // スクリーンショット
      await page.screenshot({ path: "test-results/todo-detail-modal-debug.png" });
    });

    test("やることを完了できる", async ({ page }) => {
      // 事前にtodoを作成
      const { data: inserted, error } = await supabaseAdmin
        .from("todos")
        .insert({
          user_id: authUserId,
          title: "完了テストやること",
          status: "active",
        })
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(`Failed to insert todo: ${error?.message}`);
      }

      await page.goto("/");
      await page.waitForLoadState("networkidle");

      // 「やること」タブをクリック
      const todoTab = page.locator("text=やること").first();
      if (await todoTab.isVisible()) {
        await todoTab.click();
        await page.waitForTimeout(500);
      }

      // やることカードが表示されるまで待つ
      await page.waitForSelector("text=完了テストやること", { timeout: 15000 });

      // カードをクリックしてモーダルを開く
      await page.click("text=完了テストやること");

      // モーダルが開くことを確認
      await expect(page.locator("text=やること詳細")).toBeVisible({ timeout: 5000 });

      // 完了ボタンをクリック
      await page.click("button:has-text('完了')");

      // 完了後の確認（モーダルが閉じる、またはトーストが表示される）
      await page.waitForTimeout(1500);

      // DBで完了を確認（todosテーブルではstatusは"completed"）
      const { data: todo } = await supabaseAdmin
        .from("todos")
        .select("*")
        .eq("id", inserted.id)
        .single();

      // 注: todosテーブルのcheck constraintは'completed'を使用
      expect(todo?.status).toBe("completed");
    });

    test("やることを削除できる", async ({ page }) => {
      // 事前にtodoを作成
      const { data: inserted, error } = await supabaseAdmin
        .from("todos")
        .insert({
          user_id: authUserId,
          title: "削除テストやること",
          status: "active",
        })
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(`Failed to insert todo: ${error?.message}`);
      }

      await page.goto("/");
      await page.waitForLoadState("networkidle");

      // 「やること」タブをクリック
      const todoTab = page.locator("text=やること").first();
      if (await todoTab.isVisible()) {
        await todoTab.click();
        await page.waitForTimeout(500);
      }

      // やることカードが表示されるまで待つ
      await page.waitForSelector("text=削除テストやること", { timeout: 15000 });

      // カードをクリックしてモーダルを開く
      await page.click("text=削除テストやること");

      // モーダルが開くことを確認
      await expect(page.locator("text=やること詳細")).toBeVisible({ timeout: 5000 });

      // 削除ボタンをクリック
      await page.click("button:has-text('削除')");

      // 削除後の確認
      await page.waitForTimeout(1500);

      // DBで削除を確認（status=deletedまたはレコードが削除されている）
      const { data: todo } = await supabaseAdmin
        .from("todos")
        .select("*")
        .eq("id", inserted.id)
        .single();

      // deletedステータスまたはレコード削除を確認
      expect(todo === null || todo?.status === "deleted").toBe(true);
    });
  });

  test.describe("設定機能", () => {
    test("デモデータを挿入できる", async ({ page }) => {
      // 事前にデータをクリーンアップ
      await supabaseAdmin.from("daily_focus_v2").delete().eq("user_id", authUserId);
      await supabaseAdmin.from("archives").delete().eq("user_id", authUserId);
      await supabaseAdmin.from("todos").delete().eq("user_id", authUserId);
      await supabaseAdmin.from("project_tags").delete().eq("user_id", authUserId);

      await page.goto("/settings");
      await page.waitForLoadState("networkidle");

      // confirmダイアログを自動承認
      page.on("dialog", async (dialog) => {
        await dialog.accept();
      });

      // 「デモデータを挿入」ボタンをクリック
      const demoButton = page.locator("button:has-text('デモデータを挿入')");
      await expect(demoButton).toBeVisible({ timeout: 10000 });
      await demoButton.click();

      // ボタンが「挿入中...」→「デモデータを挿入」に戻るのを待つ
      await page.waitForTimeout(1000);
      await expect(demoButton).not.toHaveText("挿入中...", { timeout: 10000 });

      // 追加の待機
      await page.waitForTimeout(2000);
      await page.waitForLoadState("networkidle");

      // DBでデモデータを確認
      const { data: todos } = await supabaseAdmin
        .from("todos")
        .select("*")
        .eq("user_id", authUserId);

      const { data: tags } = await supabaseAdmin
        .from("project_tags")
        .select("*")
        .eq("user_id", authUserId);

      expect(todos?.length).toBeGreaterThan(0);
      expect(tags?.length).toBeGreaterThan(0);
    });

    test("案件タグを追加できる", async ({ page }) => {
      // 事前に案件タグをクリーンアップ
      await supabaseAdmin.from("project_tags").delete().eq("user_id", dbUserId);

      await page.goto("/settings");
      await page.waitForLoadState("networkidle");

      // 「+ 追加」ボタンをクリック
      await page.click("button:has-text('+ 追加')");

      // タグフォームが表示される
      const tagInput = page.locator("input[placeholder*='タグ名']");
      await expect(tagInput).toBeVisible({ timeout: 5000 });

      // タグ名を入力
      await tagInput.fill("テスト案件");

      // 「追加」ボタンをクリック
      await page.click("button:has-text('追加'):not(:has-text('+ 追加'))");

      // 追加完了を待つ
      await page.waitForTimeout(1500);

      // DBで確認
      const { data: tags } = await supabaseAdmin
        .from("project_tags")
        .select("*")
        .eq("user_id", dbUserId)
        .eq("name", "テスト案件");

      expect(tags?.length).toBe(1);
    });
  });
});

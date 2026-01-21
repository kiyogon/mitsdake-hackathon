import { test, expect } from "@playwright/test";
import {
  supabaseAdmin,
  cleanupTestData,
  getTestUserId,
  getTodosByUserId,
  getMemoByUserId,
  getKnowledgeByUserId,
} from "./helpers/supabase-admin";

const TEST_USER_EMAIL = "e2e-test@mitsdake.test";

// ワーカー数を1にして直列実行を保証
test.describe.configure({ mode: "serial" });

let testUserId: string;

// テストユーザーIDの初期化
test.beforeAll(async () => {
  testUserId = await getTestUserId(TEST_USER_EMAIL);
});

test.describe("データ書き込みテスト", () => {
  test.describe("メモ機能", () => {
    test.beforeEach(async () => {
      // メモをクリーンアップ
      await supabaseAdmin.from("memos").delete().eq("user_id", testUserId);
    });

    test("メモを入力して自動保存される", async ({ page }) => {
      await page.goto("/memo");
      await page.waitForLoadState("networkidle");

      const textarea = page.locator("textarea").first();
      await expect(textarea).toBeVisible();

      await textarea.fill("テストメモ\n2行目のメモ");

      // 自動保存のデバウンス（1秒）+ 余裕
      await page.waitForTimeout(2000);

      const memo = await getMemoByUserId(testUserId);
      expect(memo).not.toBeNull();
      expect(memo?.unsorted).toContain("テストメモ");
    });
  });

  test.describe("ナレッジ機能", () => {
    test.beforeEach(async () => {
      // ナレッジをクリーンアップ
      await supabaseAdmin.from("knowledge_items").delete().eq("user_id", testUserId);
    });

    test("新規ナレッジを作成できる", async ({ page }) => {
      await page.goto("/knowledge");
      await page.waitForLoadState("networkidle");

      // 新規ボタンをクリック
      await page.click('button:has-text("＋ 新規")');

      // フォームが表示されるのを待つ
      await page.waitForSelector('input[placeholder="タイトル"]');

      // フォームに入力
      await page.fill('input[placeholder="タイトル"]', "テストナレッジ");
      await page.fill('input[type="url"]', "https://example.com/test");

      // 追加ボタンをクリック
      await page.click('button:has-text("追加")');

      // 保存完了を待つ
      await page.waitForTimeout(1500);

      // DBで作成を確認
      const knowledge = await getKnowledgeByUserId(testUserId);
      expect(knowledge.length).toBeGreaterThan(0);
      expect(knowledge[0].title).toBe("テストナレッジ");
    });

    test("ナレッジを昇格できる（trial → proved）", async ({ page }) => {
      // 事前にtrialステージのナレッジを作成
      await supabaseAdmin.from("knowledge_items").insert({
        user_id: testUserId,
        title: "昇格テスト用",
        url: "https://example.com/promote",
        stage: "trial",
      });

      await page.goto("/knowledge");
      await page.waitForLoadState("networkidle");

      // ナレッジが表示されるまで待つ
      await page.waitForSelector("text=昇格テスト用");

      // 昇格ボタンをクリック
      await page.click('button:has-text("昇格")');

      await page.waitForTimeout(1500);

      // DBで昇格を確認
      const knowledge = await getKnowledgeByUserId(testUserId);
      const promoted = knowledge.find((k) => k.title === "昇格テスト用");
      expect(promoted?.stage).toBe("proved");
    });
  });

  test.describe("タスク機能（todos）", () => {
    test.beforeEach(async () => {
      // やることリスト(todos)をクリーンアップ
      // 注: daily_focus_v2はtodosを参照しているため、先に削除が必要
      await supabaseAdmin.from("daily_focus_v2").delete().eq("user_id", testUserId);
      await supabaseAdmin.from("archives").delete().eq("user_id", testUserId);
      await supabaseAdmin.from("todos").delete().eq("user_id", testUserId);
    });

    test("やることリストが表示される", async ({ page }) => {
      // 事前にtodosを作成
      const { data: insertedTodos, error: insertError } = await supabaseAdmin
        .from("todos")
        .insert([
          {
            user_id: testUserId,
            title: "テストやること1",
            status: "active",
            estimate_min: 30,
          },
          {
            user_id: testUserId,
            title: "テストやること2",
            status: "active",
            estimate_min: 60,
          },
        ])
        .select();

      if (insertError) {
        throw new Error(`Failed to insert todos: ${insertError.message}`);
      }

      console.log(`Inserted ${insertedTodos?.length} todos`);

      // todosがDBに存在することを確認
      const todos = await getTodosByUserId(testUserId);
      console.log(`DB has ${todos.length} todos:`, todos.map((t) => t.title));

      await page.goto("/tasks");
      await page.waitForLoadState("networkidle");

      // スクリーンショットを撮る
      await page.screenshot({ path: "test-results/todo-list-debug.png" });

      // やることが表示されることを確認（待機を追加）
      await page.waitForSelector("text=テストやること1", { timeout: 15000 });
      await expect(page.locator("text=テストやること1")).toBeVisible();
      await expect(page.locator("text=テストやること2")).toBeVisible();
    });

    test("やること詳細ページで編集できる", async ({ page }) => {
      // 事前にtodoを作成
      const { data: inserted, error } = await supabaseAdmin
        .from("todos")
        .insert({
          user_id: testUserId,
          title: "詳細編集テスト",
          status: "active",
          estimate_min: 30,
        })
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(`Failed to insert todo: ${error?.message}`);
      }

      await page.goto(`/tasks/${inserted.id}`);
      await page.waitForLoadState("networkidle");

      // ページ内容をデバッグ
      await page.screenshot({ path: "test-results/todo-detail-debug.png" });

      // タイトル入力フィールドを待つ
      const titleInput = page.locator('input[type="text"]').first();
      await expect(titleInput).toBeVisible({ timeout: 10000 });

      await titleInput.fill("詳細編集テスト（更新）");

      // 見積もりを編集
      const estimateInput = page.locator('input[type="number"]');
      await estimateInput.fill("45");

      // 保存ボタンをクリック
      await page.click("button.btn-primary");

      await page.waitForTimeout(1500);

      // DBで更新を確認
      const todos = await getTodosByUserId(testUserId);
      const updated = todos.find((t) => t.id === inserted.id);
      expect(updated?.title).toBe("詳細編集テスト（更新）");
      expect(updated?.estimate_min).toBe(45);
    });

    test("やることを削除できる", async ({ page }) => {
      // 事前にtodoを作成
      const { data: inserted, error } = await supabaseAdmin
        .from("todos")
        .insert({
          user_id: testUserId,
          title: "削除テストやること",
          status: "active",
          estimate_min: 30,
        })
        .select()
        .single();

      if (error || !inserted) {
        throw new Error(`Failed to insert todo: ${error?.message}`);
      }

      await page.goto(`/tasks/${inserted.id}`);
      await page.waitForLoadState("networkidle");

      // confirmダイアログを自動承認
      page.on("dialog", (dialog) => dialog.accept());

      // 削除ボタンを待つ
      const deleteButton = page.locator("button.btn-danger");
      await expect(deleteButton).toBeVisible({ timeout: 10000 });
      await deleteButton.click();

      // 削除後のリダイレクトを待つ
      await page.waitForURL("/tasks", { timeout: 10000 });

      // DBで削除を確認（status=deletedまたは物理削除を確認）
      const todos = await getTodosByUserId(testUserId);
      const deleted = todos.find((t) => t.id === inserted.id && t.status !== "deleted");
      expect(deleted).toBeUndefined();
    });
  });
});

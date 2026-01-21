import { test, expect } from "@playwright/test";

test.describe("認証済みユーザーの基本機能テスト", () => {
  test("ホーム画面が表示される", async ({ page }) => {
    await page.goto("/");

    // ログインページにリダイレクトされていないことを確認
    await expect(page).not.toHaveURL(/\/login/);

    // ページが読み込まれたことを確認
    await expect(page.locator("body")).toBeVisible();
  });

  test("タスク一覧ページにアクセスできる", async ({ page }) => {
    await page.goto("/tasks");

    // ページが読み込まれたことを確認
    await expect(page).toHaveURL(/\/tasks/);
  });

  test("メモページにアクセスできる", async ({ page }) => {
    await page.goto("/memo");

    // ページが読み込まれたことを確認
    await expect(page).toHaveURL(/\/memo/);
  });

  test("ナレッジページにアクセスできる", async ({ page }) => {
    await page.goto("/knowledge");

    // ページが読み込まれたことを確認
    await expect(page).toHaveURL(/\/knowledge/);
  });
});

test.describe("未認証ユーザーのリダイレクト", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("未認証でアクセスするとログインページにリダイレクトされる", async ({
    page,
  }) => {
    await page.goto("/");

    // ログインページにリダイレクトされることを確認
    await expect(page).toHaveURL(/\/login/);
  });
});

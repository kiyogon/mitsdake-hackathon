import { test, expect } from "@playwright/test";

test.describe("認証済みユーザーの基本機能テスト", () => {
  test("ホーム画面（3つだけ）が表示される", async ({ page }) => {
    await page.goto("/");

    // ログインページにリダイレクトされていないことを確認
    await expect(page).not.toHaveURL(/\/login/);

    // ページが読み込まれたことを確認
    await expect(page.locator("body")).toBeVisible();

    // 「今やる3つだけ」が表示されることを確認
    await expect(page.locator("text=今やる3つだけ")).toBeVisible({ timeout: 10000 });
  });

  test("雑メモページにアクセスできる", async ({ page }) => {
    await page.goto("/memo");

    // ページが読み込まれたことを確認
    await expect(page).toHaveURL(/\/memo/);

    // 雑メモ関連の要素が表示される（サイドバーの「雑メモ」ボタンまたはテキストエリア）
    const memoElement = page.locator("text=雑メモ").first();
    await expect(memoElement).toBeVisible({ timeout: 10000 });
  });

  test("設定ページにアクセスできる", async ({ page }) => {
    await page.goto("/settings");

    // ページが読み込まれたことを確認
    await expect(page).toHaveURL(/\/settings/);

    // 設定ページの要素が表示される（案件タグセクション）
    await expect(page.locator("text=案件タグ")).toBeVisible({ timeout: 10000 });
  });

  test("ナビゲーションが正しく機能する", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // ナビゲーションバーが表示される
    const nav = page.locator("nav");
    await expect(nav).toBeVisible();

    // 「3つだけ」リンクが存在
    await expect(nav.locator("text=3つだけ")).toBeVisible();

    // 「雑メモ」リンクが存在
    await expect(nav.locator("text=雑メモ")).toBeVisible();

    // 「設定」リンクが存在
    await expect(nav.locator("text=設定")).toBeVisible();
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

  test("未認証で設定ページにアクセスするとログインページにリダイレクトされる", async ({
    page,
  }) => {
    await page.goto("/settings");

    // ログインページにリダイレクトされることを確認
    await expect(page).toHaveURL(/\/login/);
  });
});

import { expect, test } from "@playwright/test";

// Smoke test: sign up → log out → log in → create a listing → post it to Facebook.
//
// Facebook is mocked at the browser boundary: /api/pages and /api/post are answered by
// page.route(), so no real token or Page is needed and nothing is published. Everything
// else (accounts, sessions, the listing wizard, the listing's status change) hits the real app.

const FAKE_PAGE = { id: "1234567890", name: "Smoke Test Page", access_token: "fake-page-token", category: "Real estate", tasks: ["CREATE_CONTENT"] };

test("login, create a listing and post it", async ({ page }) => {
  const email = `smoke+${Date.now()}@example.test`; // unique per run, data/ is not reset
  const password = "smoke-pass-123";

  // 1. Sign up (also logs in), then log out and log back in.
  await page.goto("/signup");
  await page.getByLabel("Нэр").fill("Smoke Agent");
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill(password);
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.getByRole("button", { name: "Гарах" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill(password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // 2. Create a listing through the 4-step wizard (no photos, no AI calls).
  await page.goto("/dashboard/listings/new");
  await page.getByRole("button", { name: "Дараах →" }).click(); // 1. photos → skip
  await page.getByPlaceholder("Жишээ: 350000000").fill("250000000");
  await page.getByRole("button", { name: "Дараах →" }).click(); // 2. basics
  await page.getByRole("button", { name: "Дараах →" }).click(); // 3. description
  // No title typed: the wizard saves with an auto title (e.g. "Орон сууц").
  await page.getByRole("button", { name: /Хадгалаад Facebook-т пост хийх/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/facebook\?listing=/);
  const listingId = new URL(page.url()).searchParams.get("listing")!;

  // 3. Post it, with Facebook mocked.
  let posted: string | null = null;
  await page.route("**/api/pages", (r) =>
    r.fulfill({ json: { me: { id: "1", name: "Smoke User" }, pages: [FAKE_PAGE], missing: [] } }),
  );
  await page.route("**/api/post", async (r) => {
    posted = r.request().postData();
    await r.fulfill({ json: { id: `${FAKE_PAGE.id}_42`, scheduled: false, permalink: "https://facebook.com/42" } });
  });
  await page.route("**/api/scheduled", (r) => r.fulfill({ json: { posts: [] } }));
  // A saved token makes the page load the (mocked) Page list on open.
  await page.evaluate(() => localStorage.setItem("fbpp.userToken", "fake-user-token"));
  await page.reload();

  await expect(page.getByText("1 хуудас олдлоо")).toBeVisible();
  await page.getByRole("button", { name: "Нийтлэх (1)" }).click();
  await expect(page.getByText("Нийтлэгдлээ")).toBeVisible();
  expect(posted).toContain(FAKE_PAGE.id);

  // 4. The app marked the listing as posted (real API, not mocked).
  const res = await page.request.get(`/api/listings/${listingId}`);
  expect(res.ok()).toBeTruthy();
  expect((await res.json()).listing.status).toBe("posted");
});

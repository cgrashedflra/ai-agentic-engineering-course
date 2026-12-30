import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "correct-horse-1";

function uniqueEmail(): string {
  return `sharer-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}@example.com`;
}

function derivedName(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function fillEmailAndPassword(page: Page, email: string, password: string): Promise<void> {
  const emailField = page.locator('form input[type="email"]:visible');
  await expect.poll(async () => emailField.count()).toBe(1);
  const passwordField = page.locator('form input[type="password"]:visible');
  await emailField.fill(email);
  await expect(emailField).toHaveValue(email);
  await passwordField.fill(password);
  await expect(passwordField).toHaveValue(password);
}

async function signUp(page: Page, email: string): Promise<void> {
  await page.goto("/sign-up");
  await fillEmailAndPassword(page, email, PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Account menu for / }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign In" }).first()).toBeVisible();
}

test("create account lands in the app and sign out returns to the signed out header", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "My projects" })).toBeVisible();
  await expect(page.getByText("Your first project is one paste away")).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Account menu for ${derivedName(email)}` }),
  ).toBeVisible();

  await signOut(page);
  await expect(page).toHaveURL(/\/$/);
});

test("wrong password and unknown email show one generic message", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/projects$/);
  await signOut(page);

  await page.goto("/sign-in");
  await fillEmailAndPassword(page, email, "wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email or password is not correct.")).toBeVisible();

  // covers: AC-2, AC-12
  const passwordField = page.getByLabel("Password");
  await expect(passwordField).toHaveAttribute("aria-invalid", "true");
  const describedBy = await passwordField.getAttribute("aria-describedby");
  expect(describedBy).toBeTruthy();
  const describedByIds = (describedBy ?? "").split(/\s+/).filter(Boolean);
  const linkedTexts = await Promise.all(
    describedByIds.map((id) => page.locator(`[id="${id}"]`).textContent()),
  );
  expect(linkedTexts.join(" ")).toContain("That email or password is not correct.");

  await fillEmailAndPassword(page, uniqueEmail(), "wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email or password is not correct.")).toBeVisible();
});

test("signed out visit to a protected page redirects and returns after sign in", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/projects$/);
  await signOut(page);

  await page.goto("/projects/new");
  await expect(page).toHaveURL(/\/sign-in\?/);
  await expect(page.getByText("Your session has ended. Sign in again to continue.")).toBeVisible();

  await fillEmailAndPassword(page, email, PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByRole("heading", { name: "Create a project" })).toBeVisible();
});

test("landing link is kept through sign up, then created and shown once in the list", async ({
  page,
}) => {
  const email = uniqueEmail();
  await page.goto("/");
  await page.getByLabel("Paste your website or review link").fill("example.com");
  await page.getByRole("button", { name: /Start Review/ }).click();
  await expect(page).toHaveURL(/\/sign-in\?redirectTo=/);

  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/sign-up\?redirectTo=/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await fillEmailAndPassword(page, email, PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByLabel("Live page address", { exact: true })).toHaveValue(
    "https://example.com/",
  );
  await expect(page.getByLabel("Project title", { exact: true })).toHaveValue("example.com");

  await page.getByRole("button", { name: "Publish project" }).click();
  await expect(page.getByRole("heading", { name: "example.com is ready to review" })).toBeVisible();
  await expect(page.getByText("Keep this public link now. You will not see it again.")).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Copy project link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See your projects" })).toHaveCount(0);
  const publicLink = page.getByText(/\/r\//);
  await expect(publicLink).toBeVisible();
  const shownUrl = (await publicLink.first().textContent()) ?? "";
  expect(shownUrl).toMatch(/\/r\/[A-Za-z0-9_-]{43}/);
  const livePreviewLink = page.getByRole("link", { name: "Live preview" });
  await expect(livePreviewLink).toHaveAttribute("href", shownUrl.trim());
  await expect(livePreviewLink).toHaveAttribute("target", "_blank");
  const livePreview = await page.request.get(shownUrl.trim());
  expect(livePreview.status()).toBe(200);

  await page.goto("/projects");
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByText("example.com", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("listitem").getByText("Live preview", { exact: true })).toBeVisible();
  await expect(page.getByText("https://example.com/")).toBeVisible();

  await page.reload();
  await expect(page.getByText(/\/r\//)).toHaveCount(0);
});

test("case variant emails reach one account on the server", async ({ page }) => {
  const email = uniqueEmail();
  const upperEmail = email.toUpperCase();

  const created = await page.request.post("/api/auth/sign-up/email", {
    data: { email: `  ${upperEmail}  `, password: PASSWORD, name: "Case Test" },
  });
  expect(created.status()).toBe(200);

  const duplicate = await page.request.post("/api/auth/sign-up/email", {
    data: { email, password: PASSWORD, name: "Case Test" },
  });
  expect(duplicate.status()).toBeGreaterThanOrEqual(400);
  expect(duplicate.status()).toBeLessThan(500);

  const signedIn = await page.request.post("/api/auth/sign-in/email", {
    data: { email: upperEmail, password: PASSWORD },
    headers: { Origin: "http://localhost:3000" },
  });
  expect(signedIn.status()).toBe(200);
});

// covers: AC-6
test("tampered return target lands on the links list and never off the app", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/projects$/);
  await signOut(page);

  await page.goto("/sign-in?redirectTo=https://evil.example/projects");
  await fillEmailAndPassword(page, email, PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/projects$/);
  expect(page.url()).toContain("localhost:3000");
});

test("server rejects a short password even when browser checks are bypassed", async ({ page }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    data: {
      email: uniqueEmail(),
      password: "short",
      name: "Bypass",
    },
  });
  expect(response.status()).toBe(400);
});

test("image link journey against test storage", async ({ page }) => {
  test.skip(
    process.env.STORAGE_DRIVER?.trim().toLowerCase() !== "local" &&
      (!process.env.R2_BUCKET_NAME || !process.env.R2_ACCOUNT_ID),
    "Image storage is not configured in this environment.",
  );
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/projects$/);

  await page.goto("/projects/new");
  await page.getByLabel(/Project title/).fill("Sample image project");
  await page.getByRole("button", { name: "Image" }).click();

  const onePixelPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  await page.getByLabel("Image file").setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await page.getByRole("button", { name: "Upload and publish project" }).click();
  await expect(
    page.getByRole("heading", { name: "Sample image project is ready to review" }),
  ).toBeVisible();

  await page.goto("/projects");
  await expect(page.getByText("Image", { exact: true })).toBeVisible();
  await expect(page.getByText("sample.png")).toBeVisible();
});

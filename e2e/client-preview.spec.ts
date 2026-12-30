import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "correct-horse-1";

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function loadDotEnvDatabaseUrl(): string | undefined {
  try {
    const text = readFileSync(".env", "utf8");
    for (const line of text.split("\n")) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*"?([^"\n]+)"?\s*$/);
      if (match?.[1]) {
        return match[1].trim();
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

process.env.DATABASE_URL ??= loadDotEnvDatabaseUrl();

let dbPool: pg.Pool | null = null;
function getDbPool(): pg.Pool {
  dbPool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL });
  return dbPool;
}

function uniqueEmail(): string {
  return `preview-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}@example.com`;
}

async function signUp(page: Page, email: string): Promise<void> {
  await page.goto("/sign-up");
  await page.waitForLoadState("networkidle");
  const emailField = page.locator('form input[type="email"]:visible');
  await expect.poll(async () => emailField.count()).toBe(1);
  await emailField.fill(email);
  await expect(emailField).toHaveValue(email);
  const passwordField = page.locator('form input[type="password"]:visible');
  await passwordField.fill(PASSWORD);
  await expect(passwordField).toHaveValue(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/projects$/);
}

async function createdPublicPath(page: Page, title: string): Promise<string> {
  await expect(page.getByRole("heading", { name: `${title} is ready to review` })).toBeVisible();
  const locator = page.getByText(/\/r\//).first();
  await expect(locator).toBeVisible();
  const shownUrl = ((await locator.textContent()) ?? "").trim();
  return new URL(shownUrl).pathname;
}

async function openAnonPage(browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

test("image preview opens with no account, with later parts disabled and mobile tabs", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await page.goto("/projects/new");
  await page.getByLabel(/Project title/).fill("Sample project");
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByLabel("Image file").setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: ONE_PIXEL_PNG,
  });
  await page.getByRole("button", { name: "Upload and publish project" }).click();
  const path = await createdPublicPath(page, "Sample project");

  const anon = await openAnonPage(browser, path);
  await expect(anon.getByRole("heading", { name: "Sample project" })).toBeVisible();
  await expect(anon.getByRole("img", { name: "Sample project preview image" })).toBeVisible();
  await expect(anon.getByRole("link", { name: "Login" })).toBeVisible();
  await expect(anon.getByText("No comments yet")).toBeVisible();
  await expect(anon.getByPlaceholder("Add a comment")).toBeDisabled();
  await expect(anon.getByRole("button", { name: "Send comment coming later" })).toBeDisabled();
  await expect(anon.getByRole("button", { name: "Invite people coming later" })).toBeDisabled();
  await expect(anon.getByRole("button", { name: "Activity coming later" })).toBeDisabled();
  await expect(anon.getByRole("button", { name: "Select and pin coming later" })).toBeDisabled();
  await expect(anon.getByRole("heading", { name: "People" })).toBeVisible();
  await expect(anon.getByText("(Owner)")).toBeVisible();

  await anon.setViewportSize({ width: 390, height: 844 });
  await anon.getByRole("button", { name: "Comments", exact: true }).click();
  await expect(anon.getByText("No comments yet")).toBeVisible();
  await expect(anon.getByRole("img", { name: "Sample project preview image" })).toBeHidden();
  await anon.getByRole("button", { name: "People", exact: true }).click();
  await expect(anon.getByText("(Owner)")).toBeVisible();
  await anon.getByRole("button", { name: "Surface", exact: true }).click();
  await expect(anon.getByRole("img", { name: "Sample project preview image" })).toBeVisible();
  await anon.context().close();
});

test("blocked live check states the reason and a manual tab switch publishes the carried link with an image", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await page.goto("/projects/new");
  await page.getByLabel(/Project title/).fill("Blocked project");
  await page.getByLabel("Live page address").fill("127.0.0.1:9999/blocked");
  await page.getByRole("button", { name: "Publish project" }).click();
  await expect(page.getByText("This address cannot be checked from our server.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to Image tab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This page needs an image" })).toHaveCount(0);

  await page.getByRole("button", { name: "Switch to Image tab" }).click();
  await expect(page.getByLabel("Website link (optional)", { exact: true })).toHaveValue(
    "https://127.0.0.1:9999/blocked",
  );
  await page.getByLabel("Image file").setInputFiles({
    name: "page.png",
    mimeType: "image/png",
    buffer: ONE_PIXEL_PNG,
  });
  await page.getByRole("button", { name: "Upload and publish project" }).click();
  const path = await createdPublicPath(page, "Blocked project");

  await page.goto(path);
  await expect(page.getByRole("img", { name: "Blocked project preview image" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add image", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Replace image", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open live page in a new tab/ })).toBeVisible();

  const anon = await openAnonPage(browser, path);
  await expect(anon.getByRole("img", { name: "Blocked project preview image" })).toBeVisible();
  await expect(anon.getByRole("button", { name: "Add image", exact: true })).toHaveCount(0);
  await anon.context().close();

  await page.goto("/projects");
  await expect(page.getByText("Blocked project")).toBeVisible();
  await expect(page.getByText("Image needed")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add image", exact: true })).toHaveCount(0);
});

test("a blocked live draft is not sharable, finishes from the list, and opens by project number for the owner", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await page.goto("/projects/new");
  await page.getByLabel(/Project title/).fill("Draft project");
  await page.getByLabel("Live page address").fill("127.0.0.1:9999/manual");
  await page.getByRole("button", { name: "Publish project" }).click();
  await expect(page.getByText("This address cannot be checked from our server.")).toBeVisible();

  await page.getByRole("button", { name: "Save as draft" }).last().click();
  await expect(page.getByText(/Draft saved/)).toBeVisible();

  await page.goto("/projects");
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add image", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Draft project" }).click();
  await expect(page).toHaveURL(/\/projects\/[^/]+\/finish$/);
  await expect(page.getByRole("heading", { name: "Finish your draft project" })).toBeVisible();
  await expect(page.getByText(/Cannot show live preview/)).toBeVisible();
  await expect(page.getByLabel("Project title", { exact: true })).toHaveValue("Draft project");

  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByLabel("Image file").setInputFiles({
    name: "page.png",
    mimeType: "image/png",
    buffer: ONE_PIXEL_PNG,
  });
  await page.getByRole("button", { name: "Upload and publish project" }).click();
  const path = await createdPublicPath(page, "Draft project");

  const anon = await openAnonPage(browser, path);
  await expect(anon.getByRole("img", { name: "Draft project preview image" })).toBeVisible();
  await anon.context().close();

  await page.goto("/projects");
  await page.getByRole("link", { name: "Draft project" }).click();
  await expect(page).toHaveURL(/\/projects\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Draft project" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share Link" })).toBeVisible();
  await expect(page.getByText("Public link shown once at publishing")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add image", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Replace image", exact: true })).toHaveCount(0);
});

let seededUserId: string | null = null;

test.afterAll(async () => {
  if (!dbPool) {
    return;
  }
  try {
    if (seededUserId) {
      await dbPool.query('DELETE FROM "user" WHERE id = $1', [seededUserId]);
    }
  } finally {
    await dbPool.end();
    dbPool = null;
  }
});

test("embed preview syncs pins and threads, expands people, and disables later parts", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);

  const pool = getDbPool();
  const ownerResult = await pool.query<{ id: string; name: string }>(
    'SELECT id, name FROM "user" WHERE email = $1',
    [email],
  );
  const owner = ownerResult.rows[0];
  expect(owner).toBeTruthy();
  seededUserId = owner?.id ?? null;

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const linkId = `e2e-project-${randomUUID()}`;
  const now = new Date();
  await pool.query(
    `INSERT INTO "Project"
       (id, "ownerId", status, "tokenHash", title, "targetUrl", "framingAllowed", "framingCheckedAt", "createdAt", "updatedAt")
     VALUES ($1, $2, 'PUBLISHED', $3, $4, $5, true, $6, $6, $6)`,
    [linkId, owner?.id, tokenHash, "Example site", "https://example.com/", now],
  );

  let minute = 0;
  async function addRoot(
    authorName: string,
    body: string,
    status: "OPEN" | "RESOLVED",
  ): Promise<string> {
    minute += 1;
    const commentId = `e2e-comment-${randomUUID()}`;
    const at = new Date(now.getTime() + minute * 60_000);
    await pool.query(
      `INSERT INTO "Comment"
         (id, "projectId", "parentId", "authorKind", "authorUserId", "authorName", body, "pinX", "pinY", status, "resolvedAt", "resolvedByKind", "resolvedByUserId", "resolvedByName", "createdAt", "updatedAt")
       VALUES ($1, $2, NULL, 'CLIENT', NULL, $3, $4, 0.3, 0.4, $5, $7, $8, NULL, $9, $6, $6)`,
      [
        commentId,
        linkId,
        authorName,
        body,
        status,
        at,
        status === "RESOLVED" ? at : null,
        status === "RESOLVED" ? "CLIENT" : null,
        status === "RESOLVED" ? authorName : null,
      ],
    );
    return commentId;
  }

  const adaRootId = await addRoot("Ada Viewer", "Ada hero note", "OPEN");
  minute += 1;
  await pool.query(
    `INSERT INTO "Comment"
       (id, "projectId", "parentId", "authorKind", "authorUserId", "authorName", body, "pinX", "pinY", status, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, 'SHARER', $4, $5, 'Thanks Ada', NULL, NULL, 'OPEN', $6, $6)`,
    [
      `e2e-comment-${randomUUID()}`,
      linkId,
      adaRootId,
      owner?.id,
      owner?.name ?? "Owner",
      new Date(now.getTime() + minute * 60_000),
    ],
  );
  await addRoot("Bob Viewer", "Bob suggests a darker tone", "RESOLVED");
  await addRoot("Cara Viewer", "Cara note", "OPEN");
  await addRoot("Dan Viewer", "Dan note", "OPEN");

  const adaPin = page.getByRole("button", {
    name: "Client Ada Viewer, 1 reply, Open",
  });
  await page.goto(`/r/${token}`);
  await expect(page.getByRole("heading", { name: "Example site" })).toBeVisible();
  const frame = page.locator('iframe[title="Example site live page preview"]');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");

  await expect(adaPin).toBeVisible();
  await adaPin.click();
  await expect(adaPin).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("div.shadow-float")).toContainText("Ada hero note");
  await adaPin.click();
  await expect(adaPin).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("button", { name: "Show pin from Bob Viewer" }).click();
  const bobPin = page.getByRole("button", {
    name: "Client Bob Viewer, 0 replies, Resolved",
  });
  await expect(bobPin).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("div.shadow-float")).toContainText("Bob suggests a darker tone");

  const peopleAside = page.locator("aside").first();
  await expect(peopleAside.getByText("Dan Viewer")).toHaveCount(0);
  await peopleAside.getByRole("button", { name: /more/ }).click();
  await expect(peopleAside.getByText("Dan Viewer")).toBeVisible();

  await expect(page.getByRole("button", { name: "Like coming later" }).first()).toBeDisabled();
  await expect(page.getByRole("button", { name: "Reply coming later" }).first()).toBeDisabled();
});

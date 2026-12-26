import { expect, test } from "./support";

test("opens the book, turns pages, and stops at the back cover", async ({ page }) => {
  await page.goto("/yearbook");
  const read = page.getByRole("button", { name: "Read yearbook" });
  await read.focus();
  await read.press("Enter");
  const reader = page.getByRole("dialog", { name: "Yearbook 2026" });
  const previous = reader.getByRole("button", { name: "Previous page" });
  const next = reader.getByRole("button", { name: "Next page" });
  await expect(previous).toBeDisabled();
  await next.click();
  const wide = await page.evaluate(() => matchMedia("(min-width: 768px) and (min-aspect-ratio: 1/1)").matches);
  await expect(reader.getByText(wide ? "2–3 / 20" : "2 / 20")).toBeVisible();
  await reader.press("ArrowRight");
  await expect(reader.getByText(wide ? "4–5 / 20" : "3 / 20")).toBeVisible();
  await previous.click();
  await expect(reader.getByAltText("Page 2").first()).toBeVisible();
  await reader.press("End");
  await expect(next).toBeDisabled();
  await expect(reader.getByAltText("Page 20")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(reader).toBeHidden();
  await expect(read).toBeFocused();
});

test("opens a thumbnail directly and serves the yearbook PDF", async ({ page, request }) => {
  await page.goto("/yearbook");
  const link = page.getByRole("link", { name: "Download PDF" });
  await expect(link).toHaveAttribute("download");
  const pdf = await request.head((await link.getAttribute("href"))!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");

  await page.getByRole("button", { name: "Open page 8", exact: true }).click();
  const reader = page.getByRole("dialog");
  await expect(reader.getByAltText("Page 8")).toBeVisible();
  await reader.getByRole("button", { name: "Zoom in" }).click();
  await expect(reader.getByRole("button", { name: "Zoom out" })).toBeVisible();
  await reader.getByRole("button", { name: "Close yearbook" }).click();
  await expect(reader).toBeHidden();
});

test("the cover follows a drag, snaps back, and opens to the first inside page", async ({ page }) => {
  await page.goto("/yearbook#page-1");
  const reader = page.getByRole("dialog");
  const cover = reader.getByAltText("Page 1");
  await expect(cover).toBeVisible();
  const box = (await cover.boundingBox())!;
  const x = box.x + box.width * .9;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 20, y, { steps: 3 });
  const turns = () => reader.locator('div[aria-hidden="true"] [style*="rotateY"]').count();
  await expect.poll(turns).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#page-1$/);
  await page.mouse.up();
  await expect.poll(turns).toBe(0);
  await expect(cover).toBeVisible();

  await page.mouse.down();
  await page.mouse.move(x - box.width * .6, y, { steps: 6 });
  await expect.poll(turns).toBeGreaterThan(0);
  await page.mouse.up();
  await expect(page).toHaveURL(/#page-2$/);
  await expect.poll(turns).toBe(0);
  await expect(reader.getByAltText("Page 2")).toBeVisible();
  await reader.press("ArrowLeft");
  await expect(page).toHaveURL(/#page-1$/);
  await expect.poll(turns).toBe(0);
  await expect(cover).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/yearbook$/);
});

test("reduced motion skips the animation and rapid navigation keeps the requested page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/yearbook#page-12");
  const reader = page.getByRole("dialog");
  await expect(reader.getByAltText("Page 12")).toBeVisible();
  await reader.press("Home");
  await reader.press("ArrowRight");
  await expect(reader.getByAltText("Page 2")).toBeVisible();
  await expect(page).toHaveURL(/#page-2$/);
  await expect(reader.locator("[aria-hidden=true] [style*='background-image']")).toHaveCount(0);
  await reader.press("End");
  await expect(reader.getByAltText("Page 20")).toBeVisible();
});

test("preloads the inside cover and reverses a turn on a second tap", async ({ page }) => {
  const fetched = new Set<string>();
  page.on("request", request => {
    const file = new URL(request.url()).pathname.match(/^\/yearbook\/(\d+)\.webp$/);
    if (file) fetched.add(file[1]);
  });
  await page.goto("/yearbook#page-1");
  const dialog = page.getByRole("dialog");
  await expect.poll(() => fetched.has("2")).toBe(true);
  expect(fetched.has("1")).toBe(false);
  expect(fetched.has("4")).toBe(false);
  await dialog.getByRole("button", { name: "Next page" }).click();
  await dialog.getByRole("button", { name: "Previous page" }).click();
  await expect(page).toHaveURL(/#page-1$/);
  await expect(dialog.getByAltText("Page 1")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Previous page" })).toBeDisabled();
  expect(fetched.has("1")).toBe(false);
  await dialog.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => fetched.has("1")).toBe(true);
});

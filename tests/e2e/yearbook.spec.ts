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

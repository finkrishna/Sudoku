import { mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { watchPage } from "./pageWatch";

const fixture = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const scratchShot = (name: string) => fileURLToPath(new URL(`../../.scratch/g6/${name}`, import.meta.url));

const truth = JSON.parse(readFileSync(fixture("./fixtures/synthetic-puzzle.json"), "utf8")) as {
  label: string;
  seed: number;
  grid: number[];
};

test.beforeAll(() => {
  if (truth.label !== "SYNTHETIC") {
    throw new Error("synthetic-puzzle.json must be labelled SYNTHETIC");
  }
  if (truth.grid.length !== 81) {
    throw new Error(`expected 81 truth cells, got ${truth.grid.length}`);
  }
  mkdirSync(fileURLToPath(new URL("../../.scratch/g6/", import.meta.url)), { recursive: true });
});

test("G3 fixture renders 81 review cells under the sub-path", async ({ page }) => {
  const watch = watchPage(page);
  await page.goto("/Sudoku/");
  await expect(page.getByText("Recognizer: digits-v2")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(
    fixture("../src/recognition/fixtures/synthetic-grid.png")
  );
  await expect(page.getByRole("group", { name: "Sudoku review" }).getByRole("button")).toHaveCount(81);
  watch.assertClean();
});

test("synthetic photo: correct misreads, then solve", async ({ page }, testInfo) => {
  const watch = watchPage(page);
  const cells = await openSynthetic(page);
  const project = testInfo.project.name;

  if (project === "iphone-13" || project === "pixel-7") {
    await page.getByRole("group", { name: "Sudoku review" }).screenshot({
      path: scratchShot(`${project}-review-grid.png`),
    });
  }

  await expectTapTargets(page, `${project} device`);
  const deviceViewport = page.viewportSize();
  await page.setViewportSize({ width: 375, height: 812 });
  await expectTapTargets(page, `${project} at 375`);
  if (project === "iphone-13" || project === "pixel-7") {
    await page.getByRole("group", { name: "Sudoku review" }).screenshot({
      path: scratchShot(`${project}-375-review-grid.png`),
    });
  }
  if (deviceViewport) await page.setViewportSize(deviceViewport);

  const read = await readGrid(cells);
  const mismatches = read.flatMap((digit, index) => (digit === truth.grid[index] ? [] : [index]));
  const correct = 81 - mismatches.length;
  // Report only. A low score is a finding, not a test failure.
  console.log(
    `SYNTHETIC seed ${truth.seed} ${project}: digits-v2 read ${correct}/81 cells correctly (${mismatches.length} edited in the UI${mismatches.length ? ` at ${mismatches.join(",")}` : ""})`
  );

  await correctToTruth(page, cells, mismatches);
  await page.getByRole("button", { name: "Solve" }).click();
  await expect(page.getByRole("status")).toContainText("Solved.");

  if (project === "iphone-13" || project === "pixel-7") {
    await page.screenshot({ path: scratchShot(`${project}-solved.png`), fullPage: true });
  }
  watch.assertClean();
});

test("edit path: conflict highlight, clear, then solve", async ({ page }) => {
  const watch = watchPage(page);
  const cells = await openSynthetic(page);
  const read = await readGrid(cells);
  const mismatches = read.flatMap((digit, index) => (digit === truth.grid[index] ? [] : [index]));
  await correctToTruth(page, cells, mismatches);

  // Truth row 1 is 7 . 2 . 1 6 . . 8. Forcing column 1 to 2 clashes with column 3.
  // Clearing that clue still leaves one solution (checked with app/src/sudoku/solve).
  const edited = cells.nth(0);
  const neighbour = cells.nth(2);
  await edited.click();
  await page.keyboard.press("2");
  await expect(edited).toHaveAttribute("data-conflict", "true");
  await expect(edited).toHaveClass(/is-conflict/);
  await expect(edited).toHaveAttribute("aria-invalid", "true");
  await expect(neighbour).toHaveAttribute("data-conflict", "true");
  const background = await edited.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background.replace(/\s/g, "")).toBe("rgb(255,217,214)");

  await page.getByRole("group", { name: "Digits" }).getByRole("button", { name: "Clear" }).click();
  await expect(edited).toHaveText("");
  await expect(edited).toHaveAttribute("data-conflict", "false");
  await expect(neighbour).toHaveAttribute("data-conflict", "false");

  await page.getByRole("button", { name: "Solve" }).click();
  await expect(page.getByRole("status")).toContainText("Solved.");
  await expect(edited).toHaveAttribute("data-digit-role", "solved");
  watch.assertClean();
});

async function openSynthetic(page: Page) {
  await page.goto("/Sudoku/");
  await expect(page.getByText("Recognizer: digits-v2")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(fixture("./fixtures/synthetic-puzzle.jpg"));
  const cells = page.getByRole("group", { name: "Sudoku review" }).getByRole("button");
  await expect(cells).toHaveCount(81);
  return cells;
}

async function readGrid(cells: Locator) {
  const read: number[] = [];
  for (let index = 0; index < 81; index++) {
    const text = (await cells.nth(index).innerText()).trim();
    read.push(text === "" ? 0 : Number(text));
  }
  return read;
}

async function correctToTruth(page: Page, cells: Locator, mismatches: number[]) {
  const pad = page.getByRole("group", { name: "Digits" });
  for (const index of mismatches) {
    await cells.nth(index).click();
    const digit = truth.grid[index];
    if (digit === 0) {
      await pad.getByRole("button", { name: "Clear" }).click();
    } else {
      await pad.getByRole("button", { name: String(digit), exact: true }).click();
    }
  }
}

async function expectTapTargets(page: Page, label: string) {
  const fit = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }));
  expect(fit.scrollWidth, `${label} horizontal scroll`).toBeLessThanOrEqual(fit.clientWidth + 1);

  const grid = page.getByRole("group", { name: "Sudoku review" });
  const gridBox = await grid.boundingBox();
  expect(gridBox, `${label} grid box`).not.toBeNull();
  expect(gridBox!.x + gridBox!.width, `${label} grid right edge`).toBeLessThanOrEqual(fit.clientWidth + 1);

  const cellBox = await grid.getByRole("button").first().boundingBox();
  expect(cellBox, `${label} cell box`).not.toBeNull();
  console.log(
    `${label}: viewport ${fit.clientWidth}px, cell ${cellBox!.width.toFixed(2)}×${cellBox!.height.toFixed(2)}px, grid ${gridBox!.width.toFixed(2)}px`
  );

  await page.getByRole("group", { name: "Sudoku review" }).getByRole("button").first().click();
  for (const name of ["1", "Clear", "Solve"]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    expect(box, `${label} ${name}`).not.toBeNull();
    expect(box!.width, `${label} ${name} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${label} ${name} height`).toBeGreaterThanOrEqual(44);
  }

  const fileBox = await page.locator('input[type="file"]').boundingBox();
  expect(fileBox, `${label} file input`).not.toBeNull();
  expect(fileBox!.width, `${label} file input width`).toBeGreaterThanOrEqual(44);
  expect(fileBox!.height, `${label} file input height`).toBeGreaterThanOrEqual(44);

  const linkBox = await page.getByRole("link", { name: "Live preview of results" }).boundingBox();
  expect(linkBox, `${label} live camera link`).not.toBeNull();
  expect(linkBox!.height, `${label} live camera link height`).toBeGreaterThanOrEqual(44);
  expect(linkBox!.width, `${label} live camera link width`).toBeGreaterThanOrEqual(44);
}

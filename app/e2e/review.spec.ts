import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { watchPage } from "./pageWatch";

const fixture = (name: string) => fileURLToPath(new URL(name, import.meta.url));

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

test("synthetic photo: correct misreads, then solve", async ({ page }) => {
  const watch = watchPage(page);
  await page.goto("/Sudoku/");
  await expect(page.getByText("Recognizer: digits-v2")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(fixture("./fixtures/synthetic-puzzle.jpg"));

  const cells = page.getByRole("group", { name: "Sudoku review" }).getByRole("button");
  await expect(cells).toHaveCount(81);

  const read: number[] = [];
  for (let index = 0; index < 81; index++) {
    const text = (await cells.nth(index).innerText()).trim();
    read.push(text === "" ? 0 : Number(text));
  }
  const mismatches = read.flatMap((digit, index) => (digit === truth.grid[index] ? [] : [index]));
  const correct = 81 - mismatches.length;
  // Report only. A low score is a finding, not a test failure.
  console.log(
    `SYNTHETIC seed ${truth.seed}: digits-v2 read ${correct}/81 cells correctly (${mismatches.length} edited in the UI)`
  );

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

  await page.getByRole("button", { name: "Solve" }).click();
  await expect(page.getByRole("status")).toContainText("Solved.");
  watch.assertClean();
});

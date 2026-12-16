import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { watchPage } from "./pageWatch";

const fixture = (name: string) => fileURLToPath(new URL(name, import.meta.url));

const sidecar = JSON.parse(readFileSync(fixture("./fixtures/real-images.json"), "utf8")) as {
  license: string;
  split: string;
  images: { file: string; kind: string }[];
};

test("real train images: screenshot and paper photo each show a grid", async ({ page }) => {
  if (sidecar.license !== "CC0-1.0" || sidecar.split !== "train") {
    throw new Error("real-images.json must record the CC0 train fixtures");
  }
  if (sidecar.images.map((image) => image.kind).join(",") !== "screenshot,photo") {
    throw new Error("expected one screenshot and one paper photo, in that order");
  }

  const watch = watchPage(page);
  await page.goto("/Sudoku/");
  await expect(page.getByText("Recognizer: digits-v2")).toBeVisible();
  await expect(page.getByRole("link", { name: "Credits" })).toHaveAttribute(
    "href",
    "https://github.com/finkrishna/Sudoku/blob/master/ACKNOWLEDGEMENTS.md"
  );

  for (const image of sidecar.images) {
    await page.locator('input[type="file"]').setInputFiles(fixture(`./fixtures/${image.file}`));
    await expect(page.getByRole("group", { name: "Sudoku review" }).getByRole("button")).toHaveCount(81, {
      timeout: 90_000,
    });
    await expect(page.getByText(/No Sudoku grid was found/)).toHaveCount(0);
  }
  watch.assertClean();
});

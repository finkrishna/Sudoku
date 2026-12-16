import { expect, type Page } from "@playwright/test";

export function watchPage(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedModelFetches: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error instanceof Error ? error.message : String(error));
  });
  page.on("requestfailed", (request) => {
    if (!isModelUrl(request.url())) return;
    failedModelFetches.push(`${request.url()} ${request.failure()?.errorText ?? "failed"}`);
  });
  page.on("response", (response) => {
    if (!isModelUrl(response.url()) || response.status() < 400) return;
    failedModelFetches.push(`${response.status()} ${response.url()}`);
  });

  return {
    consoleErrors,
    pageErrors,
    failedModelFetches,
    assertClean() {
      expect(failedModelFetches, "digits-v2 model fetches").toEqual([]);
      expect(pageErrors, "uncaught page errors").toEqual([]);
      expect(consoleErrors, "console errors").toEqual([]);
    },
  };
}

function isModelUrl(url: string) {
  return url.includes("/models/digits-v2/");
}

import { test, expect } from "@playwright/test";
import {
  fulfillOverviewSummary,
  mockOverviewAgents,
  overviewSummary,
} from "./helpers/mock-overview";
import { clickNavTab, expectActiveNavTab } from "./helpers/nav";

const summaryRoute = "**/api/v1/usage/summary?*";
const overviewUrl = "/overview?from=2026-02-01&to=2026-02-28";

test("opens Overview from the navigation and scopes consumption with session filters", async ({
  page,
}) => {
  await mockOverviewAgents(page);
  await page.route(summaryRoute, fulfillOverviewSummary);

  await page.goto("/");
  await clickNavTab(page, "Overview");
  await expect(page).toHaveURL(/\/overview$/);
  await expectActiveNavTab(page, "Overview");

  const fixedSummary = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith("/usage/summary") &&
      url.searchParams.get("from") === "2026-02-01" &&
      url.searchParams.get("to") === "2026-02-28"
    );
  });
  await page.goto(overviewUrl);
  await fixedSummary;
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.getByRole("figure", { name: "Cost over time" })).toBeVisible();

  const cards = page.getByRole("region", { name: "Agents", exact: true });
  await expect(cards.getByText(/^\d+ sessions$/)).toHaveCount(0);
  await expect(cards.getByText("381 sessions in archive", { exact: true })).toBeVisible();
  await expect(cards.getByText("43% of spend", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: /^Codex/ }).click();
  await expect(cards.getByText("269 sessions in archive", { exact: true })).toBeVisible();
  await expect(cards.getByText("100% of spend", { exact: true })).toBeVisible();
  await expect(cards.getByText("381 sessions in archive", { exact: true })).toHaveCount(0);
});

test("retries a failed Overview request and reports an empty period", async ({ page }) => {
  await page.route(summaryRoute, (route) =>
    route.fulfill({ json: overviewSummary("2026-02-01", "2026-02-28", "no-such-agent") }),
  );
  await page.route(
    summaryRoute,
    (route) => route.fulfill({ status: 500, json: { detail: "Test read failed" } }),
    { times: 1 },
  );

  await page.goto(overviewUrl);
  await expect(page.getByRole("alert")).toHaveText("Could not load the overview.");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("No recorded usage", { exact: true })).toBeVisible();
});

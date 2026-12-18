import { test, expect, type Page } from "@playwright/test";
import {
  fulfillOverviewSummary,
  mockOverviewAgents,
  overviewSummary,
} from "./helpers/mock-overview";
import { clickNavTab, expectActiveNavTab } from "./helpers/nav";

const summaryRoute = "**/api/v1/usage/summary?*";
const overviewUrl = "/overview?from=2026-02-01&to=2026-02-28";

async function mockReadOnlyRefresh(page: Page) {
  await page.route("**/api/v1/version", (route) =>
    route.fulfill({ json: { version: "test", commit: "test", read_only: true } }),
  );
  await page.route("**/api/v1/sync/status", (route) =>
    route.fulfill({ json: { last_sync: "2026-02-28T12:00:00Z" } }),
  );
}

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

test("refreshes mirrored usage even when the sync timestamp does not change", async ({ page }) => {
  await mockReadOnlyRefresh(page);
  let agent = "claude";
  await page.route(summaryRoute, (route) =>
    route.fulfill({ json: overviewSummary("2026-02-01", "2026-02-28", agent) }),
  );
  await page.goto(overviewUrl);

  const cards = page.getByRole("region", { name: "Agents", exact: true });
  await expect(cards.getByText("Claude", { exact: true })).toBeVisible();
  agent = "codex";
  await page.getByRole("button", { name: "Refresh data", exact: true }).click();
  await expect(cards.getByText("Codex", { exact: true })).toBeVisible();
  await expect(cards.getByText("Claude", { exact: true })).toHaveCount(0);
});

test("rolls the date window after midnight without navigating away", async ({ page }) => {
  await mockReadOnlyRefresh(page);
  await page.route(summaryRoute, fulfillOverviewSummary);
  await page.clock.setFixedTime(new Date("2026-07-09T23:59:00"));
  const initialRequest = page.waitForRequest(summaryRoute);
  await page.goto("/overview?window_days=30");
  expect(new URL((await initialRequest).url()).searchParams.get("to")).toBe("2026-07-09");
  await expect(page.getByRole("figure", { name: "Cost over time" })).toBeVisible();

  await page.clock.setFixedTime(new Date("2026-07-10T00:01:00"));
  const refreshedRequest = page.waitForRequest(summaryRoute);
  await page.getByRole("button", { name: "Refresh data", exact: true }).click();
  const { searchParams } = new URL((await refreshedRequest).url());
  expect(searchParams.get("from")).toBe("2026-06-11");
  expect(searchParams.get("to")).toBe("2026-07-10");
});

test("reveals the spend amount and date when a bar receives keyboard focus", async ({ page }) => {
  await page.route(summaryRoute, fulfillOverviewSummary);
  await page.goto(overviewUrl);

  const chart = page.getByRole("figure", { name: "Cost over time" });
  const bars = chart.getByRole("listitem");
  const detail = bars.nth(1).getByText("Feb 2, 2026: $9.16", { exact: true });
  await expect(detail).toHaveCSS("clip-path", "inset(50%)");
  await bars.first().focus();
  await page.keyboard.press("Tab");
  await expect(bars.nth(1)).toBeFocused();
  await expect(detail).toHaveCSS("clip-path", "none");
});

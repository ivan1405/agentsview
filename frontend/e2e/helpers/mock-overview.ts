import type { Page, Route } from "@playwright/test";
import type { UsageSummaryResponse } from "../../src/lib/api/generated/models/usageSummaryResponse";

const agents = [
  ["claude", 148, 381, 118_240_000, 5_100_000, 1_800_000, 2_800_000, 42_700_000],
  ["codex", 106, 269, 76_860_000, 5_300_000, 1_600_000, 0, 24_400_000],
  ["opencode", 53, 72, 32_450_000, 2_100_000, 590_000, 420_000, 7_990_000],
  ["gemini", 64, 104, 19_720_000, 3_300_000, 550_000, 0, 9_550_000],
  ["cursor", 42, 136, 14_180_000, 1_420_000, 280_000, 0, 4_100_000],
  ["copilot", 31, 45, 8_490_000, 1_050_000, 220_000, 0, 1_930_000],
  ["openhands", 13, 39, 4_810_000, 720_000, 90_000, 0, 590_000],
] as const;

export async function mockOverviewAgents(page: Page) {
  await page.route("**/api/v1/agents?*", (route) =>
    route.fulfill({
      json: { agents: agents.map(([name, , session_count]) => ({ name, session_count })) },
    }),
  );
}

export function overviewSummary(
  from: string,
  to: string,
  selectedAgent?: string,
): UsageSummaryResponse {
  const scoped = agents.filter(([name]) => !selectedAgent || name === selectedAgent);
  const agentTotals = scoped.map(
    ([
      agent,
      ,
      ,
      microdollars,
      inputTokens,
      outputTokens,
      cacheCreationTokens,
      cacheReadTokens,
    ]) => ({
      agent,
      cost: { microdollars },
      inputTokens,
      outputTokens,
      cacheCreationTokens,
      cacheReadTokens,
    }),
  );
  const totals = agentTotals.reduce(
    (total, row) => ({
      inputTokens: total.inputTokens + row.inputTokens,
      outputTokens: total.outputTokens + row.outputTokens,
      cacheCreationTokens: total.cacheCreationTokens + row.cacheCreationTokens,
      cacheReadTokens: total.cacheReadTokens + row.cacheReadTokens,
      totalCost: { microdollars: total.totalCost.microdollars + row.cost.microdollars },
      cacheSavings: { microdollars: 0 },
    }),
    {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
      totalCost: { microdollars: 0 },
      cacheSavings: { microdollars: 0 },
    },
  );
  const weights = [
    4, 7, 6, 10, 5, 0, 2, 10, 9, 15, 8, 12, 3, 0, 8, 13, 9, 11, 6, 4, 3, 8, 11, 10, 16, 12, 5, 3,
  ];
  const start = Date.parse(from + "T00:00:00Z");
  const weightedDays = weights
    .map((weight, i) => ({
      weight,
      date: new Date(start + i * 86_400_000).toISOString().slice(0, 10),
    }))
    .filter((day) => day.date <= to && day.weight > 0);
  const totalWeight = weightedDays.reduce((sum, day) => sum + day.weight, 0);
  const daily = scoped.length
    ? weightedDays.map(({ date, weight }) => ({
        date,
        inputTokens: 0,
        outputTokens: 0,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        totalCost: {
          microdollars: Math.round((totals.totalCost.microdollars * weight) / totalWeight),
        },
        modelsUsed: [],
        projectBreakdowns: [],
        modelBreakdowns: [],
        agentBreakdowns: [],
        machineBreakdowns: [],
      }))
    : [];
  return {
    from,
    to,
    totals,
    daily,
    agentTotals,
    sessionCounts: {
      total: scoped.reduce((sum, row) => sum + row[1], 0),
      byAgent: Object.fromEntries(scoped.map(([name, count]) => [name, count])),
      byProject: {},
    },
    cacheStats: {
      cacheCreationTokens: totals.cacheCreationTokens,
      cacheReadTokens: totals.cacheReadTokens,
      hitRate: totals.cacheReadTokens / (totals.inputTokens + totals.cacheReadTokens) || 0,
      outputTokens: totals.outputTokens,
      savingsVsUncached: { microdollars: 0 },
      uncachedInputTokens: totals.inputTokens,
    },
    modelTotals: [],
    projectTotals: [],
    projects: {},
  };
}

export async function fulfillOverviewSummary(route: Route) {
  const query = new URL(route.request().url()).searchParams;
  const from = query.get("from");
  const to = query.get("to");
  if (!from || !to) {
    await route.fulfill({ status: 400, json: { detail: "Missing overview date range" } });
    return;
  }
  await route.fulfill({ json: overviewSummary(from, to, query.get("agent") ?? undefined) });
}

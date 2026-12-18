import { describe, expect, it } from "vite-plus/test";
import type { DbDailyUsageEntry } from "../../api/generated/index.js";
import { overviewAgents, overviewSelection, spendBuckets } from "./overviewData.js";

const tokenCounts = {
  inputTokens: 12,
  outputTokens: 8,
  cacheCreationTokens: 3,
  cacheReadTokens: 77,
};
const cost = (microdollars: number) => ({ microdollars });

function daily(date: string, microdollars: number): DbDailyUsageEntry {
  return {
    date,
    ...tokenCounts,
    totalCost: cost(microdollars),
    agentBreakdowns: [],
    machineBreakdowns: [],
    modelBreakdowns: [],
    projectBreakdowns: [],
    modelsUsed: [],
  };
}

describe("Overview data", () => {
  it("shows archive counts only for agents with recorded usage, including unpriced usage", () => {
    const rows = overviewAgents(
      {
        agentTotals: [
          { agent: "codex", cost: cost(0), ...tokenCounts },
          { agent: "claude", cost: cost(12_000_000), ...tokenCounts },
        ],
        totals: { ...tokenCounts, totalCost: cost(16_000_000), cacheSavings: cost(0) },
        sessionCounts: { total: 53, byAgent: { codex: 2, claude: 50, gemini: 1 }, byProject: {} },
      },
      [
        { name: "claude", session_count: 43 },
        { name: "cursor", session_count: 321 },
      ],
    );

    expect(
      rows.map(({ name, archiveSessions, share, tokens }) => ({
        name,
        archiveSessions,
        share,
        tokens,
      })),
    ).toEqual([
      { name: "claude", archiveSessions: 43, share: 0.75, tokens: 100 },
      { name: "codex", archiveSessions: undefined, share: 0, tokens: 100 },
      { name: "gemini", archiveSessions: undefined, share: 0, tokens: 0 },
    ]);
  });

  it("keeps a date with no spend between two active days", () => {
    expect(
      spendBuckets({
        from: "2026-03-07",
        to: "2026-03-09",
        daily: [daily("2026-03-07", 2_000_000), daily("2026-03-09", 4_000_000)],
      }),
    ).toEqual([
      { from: "2026-03-07", to: "2026-03-07", microdollars: 2_000_000 },
      { from: "2026-03-08", to: "2026-03-08", microdollars: 0 },
      { from: "2026-03-09", to: "2026-03-09", microdollars: 4_000_000 },
    ]);
  });

  it("bounds long charts by grouping consecutive calendar days without losing cost", () => {
    const rows = spendBuckets({
      from: "2026-01-01",
      to: "2026-03-03",
      daily: [
        daily("2026-01-01", 2_000_000),
        daily("2026-01-02", 1_000_000),
        daily("2026-03-03", 4_000_000),
      ],
    });

    expect(rows).toHaveLength(31);
    expect(rows.at(0)).toEqual({ from: "2026-01-01", to: "2026-01-02", microdollars: 3_000_000 });
    expect(rows.at(-1)).toEqual({ from: "2026-03-02", to: "2026-03-03", microdollars: 4_000_000 });
  });

  it("prefers an exact URL range but ignores invalid calendar dates", () => {
    expect(overviewSelection({ from: "2026-02-01", to: "2026-02-28", window_days: "7" })).toEqual({
      mode: "calendar",
      unit: "month",
      anchor: "2026-02-01",
    });
    expect(overviewSelection({ from: "2026-02-29", to: "2026-03-10", window_days: "7" })).toEqual({
      mode: "relative",
      days: 7,
    });
  });
});

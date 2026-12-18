import type { DbAgentInfo, UsageSummaryResponse } from "../../api/generated/index.js";
import { compareMoney, ZERO_MONEY } from "../../money.js";
import { ALL_TOKEN_TYPES, sumSelectedTokens } from "../../stores/usageTokenTypes.js";
import { DEFAULT_WINDOW_DAYS, parseWindowDays } from "../../stores/usageUrl.js";
import { localDateStr, parseLocalDate } from "../../utils/dates.js";
import { selectionFromWindow, type RangeSelection } from "../shared/rangeSelection.js";

const DAY_MS = 86_400_000;
const utcDate = (day: string) => Date.parse(day + "T00:00:00Z");

export function rangeDays(from: string, to: string): number {
  return (utcDate(to) - utcDate(from)) / DAY_MS + 1;
}

export function overviewSelection(params: Record<string, string>): RangeSelection {
  const { from, to, window_days } = params;
  const start = from ? parseLocalDate(from) : null;
  const end = to ? parseLocalDate(to) : null;
  if (
    from &&
    to &&
    start &&
    end &&
    from <= to &&
    localDateStr(start) === from &&
    localDateStr(end) === to
  ) {
    const pinned = selectionFromWindow({
      isPinned: true,
      windowDays: DEFAULT_WINDOW_DAYS,
      from,
      to,
    });
    return pinned.mode === "relative" ? { mode: "custom", from, to } : pinned;
  }
  return {
    mode: "relative",
    days: window_days === "0" ? 0 : (parseWindowDays(window_days) ?? DEFAULT_WINDOW_DAYS),
  };
}

export const totalTokens = (
  value: UsageSummaryResponse["totals"] | UsageSummaryResponse["agentTotals"][number],
) => sumSelectedTokens(value, ALL_TOKEN_TYPES);

export function overviewAgents(
  summary: Pick<UsageSummaryResponse, "agentTotals" | "totals" | "sessionCounts">,
  archive: readonly DbAgentInfo[],
) {
  const usage = new Map(summary.agentTotals.map((row) => [row.agent, row]));
  const archiveCounts = new Map(archive.map((row) => [row.name, row.session_count]));
  const names = new Set([...usage.keys(), ...Object.keys(summary.sessionCounts.byAgent)]);
  return [...names]
    .map((name) => {
      const row = usage.get(name);
      const cost = row?.cost ?? ZERO_MONEY;
      return {
        name,
        cost,
        tokens: row ? totalTokens(row) : 0,
        sessions: summary.sessionCounts.byAgent[name] ?? 0,
        archiveSessions: archiveCounts.get(name),
        share:
          summary.totals.totalCost.microdollars > 0
            ? Math.max(0, cost.microdollars / summary.totals.totalCost.microdollars)
            : 0,
      };
    })
    .sort(
      (a, b) =>
        compareMoney(b.cost, a.cost) || b.sessions - a.sessions || a.name.localeCompare(b.name),
    );
}

export type OverviewAgent = ReturnType<typeof overviewAgents>[number];

export function spendBuckets({
  from,
  to,
  daily,
}: Pick<UsageSummaryResponse, "from" | "to" | "daily">) {
  const days = rangeDays(from, to);
  if (!Number.isFinite(days) || days < 1 || !daily.length) return [];
  const width = Math.ceil(days / 60);
  const start = utcDate(from);
  const asDate = (offset: number) => new Date(start + offset * DAY_MS).toISOString().slice(0, 10);
  const buckets = Array.from({ length: Math.ceil(days / width) }, (_, i) => ({
    from: asDate(i * width),
    to: asDate(Math.min((i + 1) * width, days) - 1),
    microdollars: 0,
  }));
  for (const day of daily) {
    const offset = (utcDate(day.date) - start) / DAY_MS;
    const bucket = offset >= 0 && offset < days ? buckets[Math.floor(offset / width)] : undefined;
    if (bucket) bucket.microdollars += day.totalCost.microdollars;
  }
  return buckets;
}

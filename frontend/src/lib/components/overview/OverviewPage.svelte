<script lang="ts">
  import { Button, Card, EmptyState, Spinner } from "@kenn-io/kit-ui";
  import type { UsageSummaryResponse } from "../../api/generated/index.js";
  import { getLocale, m } from "../../i18n/index.js";
  import { divideMoney, formatMoney } from "../../money.js";
  import { router } from "../../stores/router.svelte.js";
  import { sessions } from "../../stores/sessions.svelte.js";
  import { sync } from "../../stores/sync.svelte.js";
  import { usage } from "../../stores/usage.svelte.js";
  import { localDateStr } from "../../utils/dates.js";
  import { formatCount } from "../../utils/format.js";
  import StatCard from "../analytics/StatCard.svelte";
  import SessionFilterControl from "../filters/SessionFilterControl.svelte";
  import AgentPill from "../shared/AgentPill.svelte";
  import LibraryPageHeader from "../shared/LibraryPageHeader.svelte";
  import RangePicker from "../shared/RangePicker.svelte";
  import { resolveRange, type RangeSelection } from "../shared/rangeSelection.js";
  import OverviewAgentCard from "./OverviewAgentCard.svelte";
  import OverviewSpendChart from "./OverviewSpendChart.svelte";
  import { overviewAgents, overviewSelection, rangeDays, totalTokens } from "./overviewData.js";

  let summary = $state<UsageSummaryResponse | null>(null);
  let loading = $state(true);
  let failed = $state(false);
  let refresh = $state(0);

  const earliest = $derived(
    [sync.stats?.earliest_session, sync.stats?.earliest_account_usage]
      .filter((timestamp): timestamp is string => !!timestamp)
      .map((timestamp) => localDateStr(new Date(timestamp)))
      .sort()[0] ?? null,
  );
  const selection = $derived(overviewSelection(router.params));
  const range = $derived(resolveRange(selection, selection.mode === "relative" && selection.days === 0 ? earliest : null));
  const agents = $derived(summary ? overviewAgents(summary, sessions.agents) : []);
  const topSpender = $derived(agents.find((agent) => agent.cost.microdollars > 0));
  const percent = (value: number) =>
    new Intl.NumberFormat(getLocale(), { style: "percent", maximumFractionDigits: 1 }).format(value);

  $effect(() => {
    if (sessions.machineFilterPending) return;
    void refresh;
    void sync.lastSync;
    const controller = new AbortController();
    loading = true;
    failed = false;
    void usage.readOverviewSummary(range, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        summary = result;
        loading = false;
      },
      () => {
        if (controller.signal.aborted) return;
        loading = false;
        failed = true;
      },
    );
    return () => controller.abort();
  });

  function applyRange(next: RangeSelection) {
    const params = { ...router.params };
    delete params.from;
    delete params.to;
    delete params.window_days;
    if (next.mode === "relative") {
      params.window_days = String(next.days);
    } else {
      Object.assign(params, resolveRange(next, earliest));
    }
    router.replaceParams(params);
  }
</script>

<div class="overview-page">
  <LibraryPageHeader title={m.nav_overview()} description={m.overview_description()}>
    {#snippet actions()}
      <div class="overview-actions">
        <SessionFilterControl showDisplay={false} showStarred={false} showLabelFilters={false} />
        <RangePicker {selection} onSelect={applyRange} earliestSession={earliest} align="right" />
      </div>
    {/snippet}
  </LibraryPageHeader>

  {#if loading}
    <div class="overview-state" role="status"><Spinner /> {m.usage_loading()}</div>
  {:else if failed}
    <div class="overview-state">
      <p role="alert">{m.overview_load_failed()}</p>
      <Button onclick={() => refresh++}>{m.shared_retry()}</Button>
    </div>
  {:else if !summary || (!agents.length && !summary.daily.length)}
    <EmptyState align="top" title={m.usage_no_sessions_range()} />
  {:else}
    <div class="consumption">
      <div class="panel">
        <Card level="raised">
          <h2>{m.usage_summary_total_cost()}</h2>
          <strong class="total-cost">{formatMoney(summary.totals.totalCost)}</strong>
          <p class="muted">{m.overview_token_count({ tokens: formatCount(totalTokens(summary.totals)) })}</p>
          <dl class="summary-context">
            <div>
              <dt class="muted">{m.usage_summary_daily_burn()}</dt>
              <dd>{formatMoney(divideMoney(summary.totals.totalCost, rangeDays(summary.from, summary.to)))}</dd>
            </div>
            <div>
              <dt class="muted">{m.overview_agents_in_range()}</dt>
              <dd>{formatCount(agents.length)}</dd>
            </div>
          </dl>
        </Card>
      </div>
      <div class="panel"><OverviewSpendChart {summary} /></div>
      <div class="highlights">
        <Card padding="sm" level="raised">
          <h2>{m.overview_top_spender()}</h2>
          {#if topSpender}
            <div class="top-spender">
              <AgentPill agent={topSpender.name} showColor />
              <span class="muted">{m.overview_cost_share({ share: percent(topSpender.share) })}</span>
            </div>
          {:else}
            <p class="muted">—</p>
          {/if}
        </Card>
        <StatCard
          label={m.usage_summary_cache_hit()}
          value={percent(summary.cacheStats.hitRate)}
        />
      </div>
    </div>

    <section aria-labelledby="overview-agents">
      <div class="agents-heading">
        <h2 id="overview-agents">{m.analytics_agents()}</h2>
        <span class="muted">{m.sidebar_session_count({
          count: summary.sessionCounts.total,
          countLabel: formatCount(summary.sessionCounts.total),
        })}</span>
      </div>
      {#if agents.length}
        <div class="agent-grid">
          {#each agents as agent (agent.name)}
            <OverviewAgentCard {agent} />
          {/each}
        </div>
      {:else}
        <EmptyState align="top" title={m.usage_no_sessions_range()} />
      {/if}
    </section>
  {/if}
</div>

<style>
  .overview-page {
    --overview-gap: var(--space-5);
    width: min(100%, 1280px);
    margin-inline: auto;
    padding: var(--space-7) clamp(16px, 4vw, 40px);
  }

  .overview-actions,
  .overview-state,
  .agents-heading {
    display: flex;
    align-items: center;
    gap: var(--overview-gap);
    flex-wrap: wrap;
  }

  .overview-actions {
    justify-content: flex-end;
  }

  .overview-state {
    justify-content: center;
    padding: var(--space-7);
  }

  .consumption,
  .agent-grid {
    display: grid;
    gap: var(--overview-gap);
  }

  .consumption {
    grid-template-columns: minmax(180px, 1fr) minmax(0, 1.8fr) minmax(160px, 0.8fr);
    margin-bottom: var(--space-7);
  }

  .panel {
    display: grid;
    min-width: 0;
  }

  h2 {
    font-size: 14px;
    font-weight: 600;
  }

  .total-cost {
    display: block;
    margin-block: var(--space-2);
    font-size: clamp(32px, 4.6vw, 54px);
    font-weight: 650;
    letter-spacing: -0.05em;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--text-muted);
    font-size: 12px;
  }

  .summary-context {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-5);
    margin-top: var(--space-5);
    padding-top: var(--space-4);
    border-top: 1px solid var(--border-muted);
  }

  dd {
    font-size: 18px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .highlights {
    display: grid;
    grid-template-rows: 1fr auto;
    gap: var(--overview-gap);
    min-width: 0;
  }

  .top-spender {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .agents-heading {
    justify-content: space-between;
    margin-bottom: var(--space-4);
  }

  .agent-grid {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  }

  @media (max-width: 880px) {
    .consumption {
      grid-template-columns: minmax(180px, 1fr) minmax(0, 2fr);
    }

    .highlights {
      grid-column: 1 / -1;
      grid-template: auto / repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .consumption {
      grid-template-columns: 1fr;
    }
  }
</style>

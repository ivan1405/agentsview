<script lang="ts">
  import { Card } from "@kenn-io/kit-ui";
  import { scaleLinear } from "d3-scale";
  import type { UsageSummaryResponse } from "../../api/generated/index.js";
  import { formatDateTime, formatDayRange, m } from "../../i18n/index.js";
  import { formatMoney, moneyFromMicrodollars } from "../../money.js";
  import { spendBuckets } from "./overviewData.js";

  let { summary }: { summary: UsageSummaryResponse } = $props();
  const titleId = $props.id();
  const buckets = $derived(spendBuckets(summary));
  const dateLabels = $derived(buckets.filter((_, i) =>
    buckets.length <= 3 || [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1].includes(i),
  ));
  const max = $derived(Math.max(1_000_000, ...buckets.map((bucket) => bucket.microdollars)));
  const scale = $derived(scaleLinear().domain([0, max]).nice(4));
  const ceiling = $derived(scale.domain()[1] ?? max);
  const levels = $derived(scale.ticks(4));

  function dateLabel(date: string) {
    return formatDateTime(`${date}T00:00:00Z`, { month: "short", day: "numeric", timeZone: "UTC" });
  }
</script>

<Card level="raised">
  <h2 id={titleId}>{m.usage_cost_over_time_title()}</h2>
  {#if buckets.length}
    <figure class="chart" aria-labelledby={titleId}>
      <div class="plot">
        {#each levels as level (level)}
          <div class="axis-rule" style:bottom={`${level / ceiling * 100}%`} aria-hidden="true">
            <span>{formatMoney(moneyFromMicrodollars(level))}</span>
          </div>
        {/each}
        <ul class="bars" role="list" style:--bucket-count={buckets.length}>
          {#each buckets as bucket (bucket.from)}
            {@const label = `${formatDayRange(bucket.from, bucket.to)}: ${formatMoney(moneyFromMicrodollars(bucket.microdollars))}`}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex (Static chart data must be readable on keyboard focus.) -->
            <li class="bar" tabindex="0" style:height={`${Math.max(0, bucket.microdollars) / ceiling * 100}%`} title={label}>
              <span class="bar-label">{label}</span>
            </li>
          {/each}
        </ul>
      </div>
      <div class="dates" aria-hidden="true">
        {#each dateLabels as bucket (bucket.from)}
          <span>{dateLabel(bucket.from)}</span>
        {/each}
      </div>
    </figure>
  {:else}
    <p class="chart-empty">{m.usage_no_data_period()}</p>
  {/if}
</Card>

<style>
  h2 {
    font-size: 14px;
    font-weight: 600;
  }

  .chart {
    --overview-axis-width: 7ch;
    margin: var(--space-5) 0 0 var(--overview-axis-width);
  }

  .plot {
    position: relative;
    height: 120px;
  }

  .axis-rule {
    position: absolute;
    width: 100%;
    border-bottom: 1px solid var(--border-muted);
  }

  .axis-rule span {
    position: absolute;
    inset-inline-end: 100%;
    padding-inline-end: var(--space-3);
    transform: translateY(-50%);
  }

  .bars {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: repeat(var(--bucket-count), minmax(0, 1fr));
    gap: clamp(1px, 0.33vw, 5px);
    align-items: end;
    list-style: none;
  }

  .bar {
    background: var(--accent-blue);
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  }

  .bar:focus-visible {
    outline: 1px solid var(--accent-blue);
    outline-offset: 2px;
  }

  .dates {
    display: flex;
    justify-content: space-between;
    margin-top: var(--space-2);
  }

  .dates span,
  .axis-rule span,
  .chart-empty {
    color: var(--text-muted);
    font-size: 11px;
    white-space: nowrap;
  }

  .chart-empty {
    margin-top: var(--space-3);
    white-space: normal;
  }

  .bar-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .bar:focus-visible .bar-label {
    z-index: 1;
    inset-block-start: 0;
    inset-inline-start: 0;
    width: max-content;
    max-width: 100%;
    height: auto;
    clip-path: none;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--border-muted);
    border-radius: var(--radius-sm);
    background: var(--bg-surface);
    color: var(--text-primary);
    font-size: 11px;
    white-space: normal;
    pointer-events: none;
  }
</style>

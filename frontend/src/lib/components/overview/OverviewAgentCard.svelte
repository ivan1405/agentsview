<script lang="ts">
  import { Card } from "@kenn-io/kit-ui";
  import { getLocale, m } from "../../i18n/index.js";
  import { formatMoney } from "../../money.js";
  import { agentColor } from "../../utils/agents.js";
  import { formatCount } from "../../utils/format.js";
  import AgentPill from "../shared/AgentPill.svelte";
  import type { OverviewAgent } from "./overviewData.js";

  let { agent }: { agent: OverviewAgent } = $props();
  const share = $derived(new Intl.NumberFormat(getLocale(), {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(agent.share));
</script>

<Card>
  <div class="agent-top">
    <AgentPill agent={agent.name} showColor />
    <span>{m.sidebar_session_count({ count: agent.sessions, countLabel: formatCount(agent.sessions) })}</span>
  </div>
  <div class="agent-metrics">
    <strong>{formatMoney(agent.cost)}</strong>
    <span>{m.overview_token_count({ tokens: formatCount(agent.tokens) })}</span>
  </div>
  <div class="agent-share">
    <div class="share-track" aria-hidden="true">
      <div class="share-fill" style:width={`${Math.min(1, agent.share) * 100}%`} style:background={agentColor(agent.name)}></div>
    </div>
    <span>{m.overview_cost_share({ share })}</span>
  </div>
  {#if agent.archiveSessions !== undefined}
    <p class="archive-count">{m.overview_archive_sessions({ count: agent.archiveSessions, countLabel: formatCount(agent.archiveSessions) })}</p>
  {/if}
</Card>

<style>
  .agent-top,
  .agent-metrics,
  .agent-share {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
  }

  .agent-top {
    flex-wrap: wrap;
  }

  .agent-metrics {
    align-items: baseline;
    margin: var(--space-5) 0 var(--space-3);
  }

  .agent-metrics strong {
    font-size: 24px;
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }

  span,
  .archive-count {
    color: var(--text-muted);
    font-size: 11px;
  }

  .agent-metrics,
  .agent-share {
    font-variant-numeric: tabular-nums;
  }

  .agent-share span {
    min-width: 13ch;
    text-align: end;
  }

  .share-track {
    flex: 1;
    min-width: 24px;
    height: 5px;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--bg-surface-hover);
  }

  .share-fill {
    height: 100%;
    border-radius: inherit;
  }

  .archive-count {
    margin-top: var(--space-3);
  }
</style>

<script lang="ts">
  import { agentColor, agentLabel } from "../../utils/agents.js";
  import { formatAgentName } from "../../utils/format.js";

  let { agent, showColor = false }: { agent: string; showColor?: boolean } = $props();
</script>

<span class="agent-pill" class:colored={showColor}>
  {#if showColor}
    <span class="agent-dot" style:background={agentColor(agent)}></span>
  {/if}
  {showColor ? agentLabel(agent) : formatAgentName(agent)}
</span>

<style>
  .agent-pill {
    flex-shrink: 0;
    font-size: 11px;
    font-weight: 500;
    padding: 1px 5px;
    border-radius: 8px;
    background: var(--bg-inset);
    color: var(--text-muted);
  }

  .colored {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    padding: 2px var(--space-4);
    color: var(--text-secondary);
    font-size: 12px;
  }

  .agent-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }
</style>

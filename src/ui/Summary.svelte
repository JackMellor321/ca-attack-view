<script lang="ts">
  import { resultKinds, type ResultKind } from '../attacks/assess';
  import { resultIcons } from './icons';
  import { resultLabels } from './result-labels';

  /** The share of each result. Each part also filters the list below it. */
  interface Props {
    counts: Record<ResultKind, number>;
    filter: ResultKind | 'all';
    onfilter: (filter: ResultKind | 'all') => void;
  }
  let { counts, filter, onfilter }: Props = $props();
</script>

<div class="summary">
  <div class="bar" aria-hidden="true">
    {#each resultKinds as kind}
      {#each { length: counts[kind] }}<span class={[kind, { dim: filter !== 'all' && filter !== kind }]}></span>{/each}
    {/each}
  </div>
  <div class="tiles" role="group" aria-label="Filter by result">
    {#each resultKinds as kind}
      {let Icon = $derived(resultIcons[kind])}
      <button
        type="button"
        class={kind}
        aria-pressed={filter === kind}
        disabled={!counts[kind]}
        onclick={() => onfilter(filter === kind ? 'all' : kind)}
      >
        <span class="count">{counts[kind]}</span>
        <span class="label"><Icon size={16} aria-hidden="true" />{resultLabels[kind].name}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .bar { display: flex; gap: 3px; height: 0.625rem; border-radius: 5px; overflow: hidden; }
  .bar span { flex: 1; background: var(--tone); transition: opacity 160ms; }
  .bar .dim { opacity: 0.25; }
  .gets-through { --tone: var(--gets-through); --tint: var(--gets-through-tint); }
  .partial { --tone: var(--partial); --tint: var(--partial-tint); }
  .cant-tell { --tone: var(--cant-tell); --tint: var(--cant-tell-tint); }
  .blocked { --tone: var(--blocked); --tint: var(--blocked-tint); }

  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; margin-top: 1rem; }
  button { display: grid; gap: 0.1rem; padding: 0.75rem 0.9rem; border: 1px solid var(--line); border-radius: var(--radius-small); background: var(--surface); text-align: left; }
  button:hover:not(:disabled) { border-color: var(--tone); }
  button[aria-pressed='true'] { border-color: var(--tone); background: var(--tint); box-shadow: inset 0 0 0 1px var(--tone); }
  button:disabled { cursor: default; background: transparent; }
  .count { font-size: 1.75rem; font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; }
  .label { display: flex; align-items: center; gap: 0.375rem; color: var(--tone); font-weight: 600; font-size: 0.9375rem; }
  button:disabled .count, button:disabled .label { color: var(--muted); }

  @media screen and (max-width: 40rem) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } button { padding-inline: 0.7rem; } .label { gap: 0.3rem; font-size: 0.875rem; } }
</style>

<script lang="ts">
  import type { Assessment } from '../attacks/assess';
  import type { AttackResult } from '../model/result';
  import AttackDetail from './AttackDetail.svelte';
  import Path from './Path.svelte';
  import { resultName } from './result-labels';

  let { row, result }: { row: Assessment; result: AttackResult } = $props();
  let open = $state(false);
  const detailId = $derived(`detail-${row.attack.id}`);
</script>

<li>
  <button type="button" aria-expanded={open} aria-controls={detailId} onclick={() => (open = !open)}>
    <span class="text">
      <span class="name">{row.attack.name}</span>
      <span class="reason">{result.reason}</span>
    </span>
    <span class="path"><Path kind={result.result} /></span>
    <span class="outcome">
      <span class="result {result.result}">{resultName(result)}</span>
      {#if row.status === 'example'}<span class="example">Example result</span>{/if}
    </span>
    <svg class={["chevron", { open }]} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
  </button>
  <div id={detailId} hidden={!open}>
    {#if open}<AttackDetail attack={row.attack} {result} />{/if}
  </div>
</li>

<style>
  li:not(:first-child) { border-top: 1px solid var(--line); }
  button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 11rem 13rem 1rem;
    column-gap: 1.25rem;
    align-items: center;
    width: 100%;
    padding: 0 1.5rem;
    border: 0;
    background: none;
    text-align: left;
  }
  button:hover { background: var(--sunken); }
  button:focus-visible { outline-offset: -3px; }
  .text { padding: 1.1rem 0; }
  .name { display: block; font-size: 1.1875rem; font-weight: 650; line-height: 1.3; }
  .reason { display: block; color: var(--muted); max-width: 60ch; }
  .path { align-self: stretch; display: grid; }
  .result { display: block; font-weight: 700; line-height: 1.3; }
  .example { color: var(--muted); font-size: 0.875rem; }
  .gets-through { color: var(--gets-through); }
  .partial { color: var(--partial); }
  .cant-tell { color: var(--cant-tell); }
  .blocked { color: var(--blocked); }
  .chevron { color: var(--muted); transition: transform 160ms; }
  .chevron.open { transform: rotate(180deg); }

  @media (max-width: 52rem) {
    button { grid-template-columns: 4rem minmax(0, 1fr) 1rem; column-gap: 0.9rem; padding: 0 1rem; }
    .path { grid-area: 1 / 1 / 3 / 2; }
    .text { grid-area: 1 / 2; padding: 1rem 0 0.35rem; }
    .outcome { grid-area: 2 / 2; padding-bottom: 1rem; }
    .chevron { grid-area: 1 / 3 / 3 / 4; }
  }
  @media (prefers-reduced-motion: reduce) { .chevron { transition: none; } }
</style>

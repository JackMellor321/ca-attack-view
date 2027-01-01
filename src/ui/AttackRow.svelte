<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Assessment } from '../attacks/assess';
  import type { AttackResult } from '../model/result';
  import AttackDetail, { type TrialFor } from './AttackDetail.svelte';
  import { attackIcon } from './icons';
  import Path from './Path.svelte';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  interface Props {
    row: Assessment;
    result: AttackResult;
    /** The real result, when a trial has changed it. */
    previous?: AttackResult;
    /** The result without the extra files, when they changed it. */
    beforeExtras?: AttackResult;
    trialFor?: TrialFor;
    /** Opens the panel for adding named locations. Left out where there isn't one. */
    onaddlocations?: () => void;
  }
  let { row, result, previous, beforeExtras, trialFor, onaddlocations }: Props = $props();
  let open = $state(false);
  let button: HTMLButtonElement;

  /** Opens the attack and moves to it, for links from elsewhere in the report. */
  export function reveal() {
    open = true;
    button.focus({ preventScroll: true });
    button.scrollIntoView();
  }

  const detailId = $derived(`detail-${row.attack.id}`);
  const Icon = $derived(attackIcon(row.attack.id));
</script>

<li>
  <button type="button" class="row" bind:this={button} aria-expanded={open} aria-controls={detailId} onclick={() => (open = !open)}>
    <span class="icon"><Icon size={20} aria-hidden="true" /></span>
    <span class="text">
      <span class="name">{row.attack.name}</span>
      <span class="reason">{result.reason}</span>
    </span>
    <span class="path"><Path kind={result.result} /></span>
    <span class="outcome">
      <ResultBadge kind={result.result} label={resultName(result)} />
      {#if previous}<span class="was">Really: {resultName(previous)}</span>
      {:else if beforeExtras}<span class="was">Before your extra files: {resultName(beforeExtras)}</span>{/if}
    </span>
    <span class={['chevron', { open }]}><ChevronDown size={20} aria-hidden="true" /></span>
  </button>
  <div id={detailId} hidden={!open}>
    {#if open}<AttackDetail attack={row.attack} {result} {trialFor} {onaddlocations} />{/if}
  </div>
</li>

<style>
  li { border-top: 1px solid var(--line); }
  .row {
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr) var(--path-column) var(--result-column) 1.25rem;
    column-gap: 1rem;
    align-items: center;
    width: 100%;
    padding: 0 1.5rem;
    border: 0;
    background: none;
    text-align: left;
  }
  .row:hover { background: var(--sunken); }
  .row:focus-visible { outline-offset: -3px; }
  .icon { display: grid; place-content: center; width: 2.25rem; height: 2.25rem; border-radius: var(--radius-small); background: var(--sunken); color: var(--muted); }
  .row:hover .icon { background: var(--line); }
  .text { padding: 1.05rem 0; }
  .name { display: block; font-size: 1.0625rem; font-weight: 650; line-height: 1.35; }
  .reason { display: block; color: var(--muted); max-width: 60ch; line-height: 1.45; }
  .was { display: block; margin-top: 0.3rem; color: var(--muted); font-size: 0.875rem; }
  .path { align-self: stretch; display: grid; }
  .chevron { display: grid; color: var(--muted); transition: transform 160ms; }
  .chevron.open { transform: rotate(180deg); }

  @media screen and (max-width: 64rem) {
    .row { grid-template-columns: 4rem minmax(0, 1fr) 1.25rem; column-gap: 0.9rem; padding: 0 1rem; }
    .icon { display: none; }
    .path { grid-area: 1 / 1 / 3 / 2; }
    .text { grid-area: 1 / 2; padding: 1rem 0 0.5rem; }
    .outcome { grid-area: 2 / 2; padding-bottom: 1rem; }
    .chevron { grid-area: 1 / 3 / 3 / 4; }
  }
  @media (prefers-reduced-motion: reduce) { .chevron { transition: none; } }
</style>

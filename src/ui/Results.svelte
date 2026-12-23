<script lang="ts">
  import { onMount } from 'svelte';
  import { assess, countResults, headline, resultKinds, type ResultKind } from '../attacks/assess';
  import { attacks } from '../attacks/catalogue';
  import type { Policy } from '../model/policy';
  import type { AttackResult } from '../model/result';
  import AttackRow from './AttackRow.svelte';
  import PolicyTable from './PolicyTable.svelte';
  import { resultLabels } from './result-labels';

  interface Props {
    name: string;
    policies: Policy[];
    warnings: string[];
    /** Set only for the fictional sample. */
    examples: Record<string, AttackResult> | null;
    onclose: () => void;
  }
  let { name, policies, warnings, examples, onclose }: Props = $props();

  let filter = $state<ResultKind | 'all'>('all');
  let title: HTMLHeadingElement;
  onMount(() => title.focus());

  const rows = $derived(assess(attacks, policies, examples));
  const counts = $derived(countResults(rows));
  const answered = $derived(rows.flatMap((row) => (row.result ? [{ row, result: row.result }] : [])));
  const shown = $derived(answered.filter(({ result }) => filter === 'all' || result.result === filter));
  const failed = $derived(rows.filter((row) => row.status === 'failed'));
  const notBuilt = $derived(rows.filter((row) => row.status === 'not-built'));
  const usesExamples = $derived(rows.some((row) => row.status === 'example'));

  const inState = (state: Policy['state']) => policies.filter((policy) => policy.state === state).length;
  const enabled = $derived(inState('enabled'));
</script>

<div class="intro">
  <p class="source">{name}</p>
  <h1 tabindex="-1" bind:this={title}>{headline(rows)}</h1>
  <p>
    {policies.length} {policies.length === 1 ? 'policy' : 'policies'}:
    {enabled} on, {inState('enabledForReportingButNotEnforced')} report-only and {inState('disabled')} off.
    Only policies that are on count as protection.
  </p>
  {#if usesExamples}
    <p class="notice">This is a fictional tenant. Results marked as examples were written by hand and show what the finished check will look like.</p>
  {/if}
  <button type="button" class="button" onclick={onclose}>Check another export</button>
</div>

{#if warnings.length || failed.length}
  <section class="warnings" aria-labelledby="warnings-title">
    <h2 id="warnings-title">Check these first</h2>
    <ul>
      {#each warnings as warning}<li>{warning}</li>{/each}
      {#each failed as row}<li>The check for {row.attack.name} stopped with an error, so it has no result.</li>{/each}
    </ul>
  </section>
{/if}

<section aria-labelledby="attacks-title">
  <h2 id="attacks-title">Attacks against your policies</h2>
  {#if answered.length}
    <div class="filters" role="group" aria-label="Filter by result">
      <button type="button" aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All {answered.length}</button>
      {#each resultKinds as kind}
        <button type="button" class={kind} aria-pressed={filter === kind} disabled={!counts[kind]} onclick={() => (filter = kind)}>
          {resultLabels[kind].name} {counts[kind]}
        </button>
      {/each}
    </div>
    <p class="wall-label" aria-hidden="true">Your policies</p>
    <ul class="board">
      {#each shown as { row, result } (row.attack.id)}<AttackRow {row} {result} />{/each}
    </ul>
  {/if}
  {#if notBuilt.length}
    <p class="notice">
      {answered.length ? 'Not checked yet' : 'The attack checks aren’t finished, so there are no results for your export yet. Still to come'}:
      {notBuilt.map((row) => row.attack.name).join(', ')}.
    </p>
  {/if}
</section>

<section aria-labelledby="policies-title">
  <h2 id="policies-title">Policies in this export</h2>
  {#if policies.length}<PolicyTable {policies} />{:else}<p>The export contains no policies.</p>{/if}
</section>

<section class="limits" aria-labelledby="limits-title">
  <h2 id="limits-title">What an export can’t show</h2>
  <ul>
    <li><strong>Who is covered.</strong> It lists group and role IDs, not the people in them.</li>
    <li>
      <strong>Security defaults.</strong>
      {enabled
        ? 'They aren’t in the export, but they can’t run alongside a policy that’s on.'
        : 'They aren’t in the export. With no policy turned on, they may be protecting this tenant.'}
    </li>
    <li><strong>Per-user MFA.</strong> This older setting isn’t in the export and may add protection.</li>
  </ul>
</section>

<style>
  .intro { display: grid; gap: 0.9rem; justify-items: start; }
  .source { font-weight: 600; overflow-wrap: anywhere; }
  section { margin-top: 3.25rem; }
  h2 { margin-bottom: 1rem; }
  .notice { color: var(--muted); }
  .board { padding: 0; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
  /* Sits over the wall: the row's padding, chevron, result column and gaps, then half the path. */
  .wall-label { width: 11rem; max-width: none; margin: 0 calc(1.5rem + 1rem + 13rem + 2.5rem + 1px) 0.25rem auto; color: var(--muted); font-size: 0.9375rem; text-align: center; }
  /* Beside the filters when there's room, so it doesn't add a line. */
  @media (min-width: 72rem) { .wall-label { margin-top: -1.6rem; } }
  @media (max-width: 52rem) { .wall-label { display: none; } }
  .board + .notice { margin-top: 1rem; }

  .filters { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
  .filters button { min-height: 2.75rem; padding: 0.35rem 0.9rem; border: 1.5px solid var(--line); border-radius: 2rem; background: var(--surface); font-weight: 600; }
  .filters button:hover:not(:disabled) { border-color: currentColor; }
  .filters button[aria-pressed='true'] { background: var(--action); border-color: var(--action); color: var(--action-text); }
  .filters button:disabled { color: var(--muted); background: transparent; border-style: dashed; cursor: default; }
  .gets-through { color: var(--gets-through); }
  .partial { color: var(--partial); }
  .cant-tell { color: var(--cant-tell); }
  .blocked { color: var(--blocked); }

  .warnings { padding: 1.25rem 1.5rem; background: var(--surface); border: 2px solid var(--partial); border-radius: var(--radius); }
  .warnings h2 { font-size: 1.1875rem; margin-bottom: 0.5rem; }
  .warnings ul, .limits ul { padding-left: 1.2rem; display: grid; gap: 0.5rem; }
  li { overflow-wrap: anywhere; }
  .limits li { max-width: 68ch; }
</style>

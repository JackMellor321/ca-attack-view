<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Info from '@lucide/svelte/icons/info';
  import Printer from '@lucide/svelte/icons/printer';
  import ShieldOff from '@lucide/svelte/icons/shield-off';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import UsersRound from '@lucide/svelte/icons/users-round';
  import { flushSync, onMount } from 'svelte';
  import { assess, countResults, headline, type ResultKind } from '../attacks/assess';
  import { attacks } from '../attacks/catalogue';
  import type { Policy } from '../model/policy';
  import { samples, type Sample } from '../samples/samples';
  import AttackRow from './AttackRow.svelte';
  import PolicyTable from './PolicyTable.svelte';
  import { resultLabels } from './result-labels';
  import SamplePicker from './SamplePicker.svelte';
  import Summary from './Summary.svelte';
  import { theme } from './theme.svelte';

  interface Props {
    name: string;
    policies: Policy[];
    warnings: string[];
    /** Set only for the fictional sample. */
    sample: Sample | null;
    onsample: (id: Sample['id']) => void;
    onclose: () => void;
  }
  let { name, policies, warnings, sample, onsample, onclose }: Props = $props();

  let filter = $state<ResultKind | 'all'>('all');
  let printing = $state(false);
  let title: HTMLHeadingElement;
  onMount(() => title.focus());

  const rows = $derived(assess(attacks, policies, sample?.examples ?? null));
  const counts = $derived(countResults(rows));
  const answered = $derived(rows.flatMap((row) => (row.result ? [{ row, result: row.result }] : [])));
  const shown = $derived(answered.filter(({ result }) => printing || filter === 'all' || result.result === filter));
  const failed = $derived(rows.filter((row) => row.status === 'failed'));
  const notBuilt = $derived(rows.filter((row) => row.status === 'not-built'));
  const usesExamples = $derived(rows.some((row) => row.status === 'example'));

  const inState = (state: Policy['state']) => policies.filter((policy) => policy.state === state).length;
  const enabled = $derived(inState('enabled'));

  /** A printed report is always light, with every attack opened. */
  function setPrinting(value: boolean) {
    flushSync(() => (printing = value));
    document.documentElement.dataset.theme = value ? 'light' : theme.current;
  }
</script>

<svelte:window onbeforeprint={() => setPrinting(true)} onafterprint={() => setPrinting(false)} />

<div class="wrap page">
  <div class="actions screen-only">
    <button type="button" class="button" onclick={onclose}><ArrowLeft size={18} aria-hidden="true" />{sample ? 'Check your own export' : 'Check another export'}</button>
    {#if sample}<SamplePicker {samples} current={sample.id} onpick={onsample} />{/if}
    {#if answered.length}
      <button type="button" class="button" onclick={() => window.print()}><Printer size={18} aria-hidden="true" />Print or save as PDF</button>
    {/if}
  </div>

  <section class="panel report">
    <div class="verdict">
      <p class="source">{name}</p>
      <h1 tabindex="-1" bind:this={title}>{headline(rows)}</h1>
      {#if sample}<p>{sample.about}</p>{/if}
      <p class="muted">
        {policies.length} {policies.length === 1 ? 'policy' : 'policies'}:
        {enabled} on, {inState('enabledForReportingButNotEnforced')} report-only and {inState('disabled')} off.
        Only policies that are on count as protection.
      </p>
    </div>
    {#if answered.length}
      <Summary {counts} {filter} onfilter={(next) => (filter = next)} />
    {/if}
    {#if usesExamples}
      <p class="note">
        <FlaskConical size={18} aria-hidden="true" />
        <span>This tenant is fictional. Results marked as examples were written by hand to show what the finished check will look like.</span>
      </p>
    {/if}
    {#if notBuilt.length}
      <p class="note">
        <Info size={18} aria-hidden="true" />
        <span>
          {answered.length ? 'Not checked yet' : 'The attack checks are still being built, so there are no results for your export yet. Still to come'}:
          {notBuilt.map((row) => row.attack.name).join(', ')}.
        </span>
      </p>
    {/if}
  </section>

  {#if warnings.length || failed.length}
    <section class="warnings" aria-labelledby="warnings-title">
      <h2 id="warnings-title">Check these first</h2>
      <ul>
        {#each warnings as warning}<li>{warning}</li>{/each}
        {#each failed as row}<li>The check for {row.attack.name} stopped with an error, so it has no result.</li>{/each}
      </ul>
    </section>
  {/if}

  {#if answered.length}
    <section id="attacks" aria-labelledby="attacks-title">
      <div class="heading">
        <h2 id="attacks-title">Attacks</h2>
        {#if filter !== 'all'}
          <p class="muted">
            Showing {shown.length} of {answered.length}: {resultLabels[filter].name.toLowerCase()}.
            <button type="button" class="link" onclick={() => (filter = 'all')}>Show all</button>
          </p>
        {/if}
      </div>
      <div class="panel board">
        <div class="columns" aria-hidden="true"><span>Attack</span><span>Your policies</span><span>Result</span></div>
        <ul>
          {#each shown as { row, result } (row.attack.id)}<AttackRow {row} {result} expanded={printing} />{/each}
        </ul>
      </div>
    </section>
  {/if}

  <section id="policies" aria-labelledby="policies-title">
    <div class="heading"><h2 id="policies-title">Policies in this export</h2></div>
    {#if policies.length}<PolicyTable {policies} />{:else}<p>The export contains no policies.</p>{/if}
  </section>

  <section id="limits" aria-labelledby="limits-title">
    <div class="heading"><h2 id="limits-title">What an export can’t show</h2></div>
    <ul class="limits">
      <li>
        <UsersRound size={22} aria-hidden="true" />
        <div><h3>Who is covered</h3><p class="muted">It lists group and role IDs, not the people in them.</p></div>
      </li>
      <li>
        <ShieldOff size={22} aria-hidden="true" />
        <div>
          <h3>Security defaults</h3>
          <p class="muted">
            {enabled
              ? 'They aren’t in the export, but they can’t run alongside a policy that’s on.'
              : 'They aren’t in the export. With no policy turned on, they may be protecting this tenant.'}
          </p>
        </div>
      </li>
      <li>
        <Smartphone size={22} aria-hidden="true" />
        <div><h3>Per-user MFA</h3><p class="muted">This older setting isn’t in the export and may add protection.</p></div>
      </li>
    </ul>
  </section>
</div>

<style>
  .page { padding-block: 1.5rem 5rem; }
  .actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; margin-bottom: 1.25rem; }

  .report { display: grid; gap: 1.5rem; padding: 2rem; }
  .verdict { display: grid; gap: 0.6rem; }
  .source { font-weight: 600; color: var(--muted); overflow-wrap: anywhere; }
  h1 { font-size: clamp(2rem, 1.5rem + 2vw, 3rem); }
  .note { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.6rem; max-width: none; padding-top: 1.25rem; border-top: 1px solid var(--line); color: var(--muted); }
  .note > :global(svg) { margin-top: 0.2rem; }

  section + section { margin-top: 3.5rem; }
  .heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.25rem 1.5rem; margin-bottom: 1rem; }
  .link { padding: 0; border: 0; background: none; color: var(--action); font-weight: 600; text-decoration: underline; text-underline-offset: 0.2em; }

  .board { --path-column: 11rem; --result-column: 14rem; overflow: hidden; }
  .board ul { padding: 0; list-style: none; }
  .columns { display: grid; grid-template-columns: minmax(0, 1fr) var(--path-column) var(--result-column) 1.25rem; column-gap: 1rem; padding: 0.65rem 1.5rem; background: var(--sunken); color: var(--muted); font-size: 0.875rem; font-weight: 600; }
  @media print { .page { padding-bottom: 1rem; } .board { --path-column: 8rem; } section + section { margin-top: 2rem; } }
  .columns span:nth-child(2) { text-align: center; }

  .warnings { margin-top: 1.5rem; padding: 1.25rem 1.5rem; background: var(--partial-tint); border: 1px solid var(--partial); border-radius: var(--radius); }
  .warnings h2 { font-size: 1.125rem; margin-bottom: 0.5rem; }
  .warnings ul { padding-left: 1.2rem; display: grid; gap: 0.5rem; }
  .warnings li { overflow-wrap: anywhere; }

  .limits { padding: 0; list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.5rem 2.5rem; }
  .limits li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.85rem; }
  .limits li > :global(svg) { color: var(--action); }

  @media screen and (max-width: 64rem) { .columns { display: none; } .board ul > :global(li:first-child) { border-top: 0; } }
  @media screen and (max-width: 52rem) {
    .page { padding-block-start: 1rem; }
    .report { padding: 1.25rem 1rem; }
    .limits { grid-template-columns: minmax(0, 1fr); }
    .actions .button { flex: 1 1 auto; }
  }
</style>

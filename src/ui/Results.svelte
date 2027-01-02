<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Layers from '@lucide/svelte/icons/layers';
  import Printer from '@lucide/svelte/icons/printer';
  import ShieldOff from '@lucide/svelte/icons/shield-off';
  import Bot from '@lucide/svelte/icons/bot';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import UsersRound from '@lucide/svelte/icons/users-round';
  import { onMount, tick } from 'svelte';
  import { assess, countResults, headline, type ResultKind } from '../attacks/assess';
  import { attacks } from '../attacks/catalogue';
  import { planNewPolicies } from '../attacks/new-policies';
  import { buildGrid } from '../attacks/policy-grid';
  import { suggestChange } from '../attacks/next-change';
  import { changedResults, listChanges, withTrial, type Trial } from '../attacks/trial';
  import { addExtras, noExtraFiles, type ExtraFiles } from '../model/extra-files';
  import { stateLabels } from '../model/describe-policy';
  import type { Policy, PolicyState } from '../model/policy';
  import { samples, type Sample } from '../samples/samples';
  import AddedFiles from './AddedFiles.svelte';
  import AttackRow from './AttackRow.svelte';
  import CompanyInvite from './CompanyInvite.svelte';
  import { confirmation, describeAdded, extrasNeeded, extraWarnings } from './extra-content';
  import DetectionQuery from './DetectionQuery.svelte';
  import ExtraFilesPanel from './ExtraFiles.svelte';
  import { exportLimits } from './limits';
  import NewPolicies from './NewPolicies.svelte';
  import NextChange from './NextChange.svelte';
  import PolicyGrid from './PolicyGrid.svelte';
  import PolicyTable from './PolicyTable.svelte';
  import Report from './Report.svelte';
  import { resultLabels } from './result-labels';
  import SamplePicker from './SamplePicker.svelte';
  import { plainSummary } from './plain-summary';
  import ShareSummary from './ShareSummary.svelte';
  import Summary from './Summary.svelte';
  import TrialBar from './TrialBar.svelte';

  interface Props {
    name: string;
    policies: Policy[];
    warnings: string[];
    /** Set only for the fictional sample. */
    sample: Sample | null;
    /** The id of an attack to open the report at, when a link named one. */
    openAt?: string;
    onsample: (id: Sample['id']) => void;
    onclose: () => void;
    oncompare: () => void;
    extras?: ExtraFiles;
    extraError?: string | null;
    onextratext?: (text: string) => void;
    onextrafile?: (file: File) => void;
    onremoveextra?: (kind: keyof ExtraFiles) => void;
  }
  let {
    name, policies: exported, warnings: exportWarnings, sample, openAt, onsample, onclose, oncompare,
    extras = noExtraFiles, extraError = null, onextratext, onextrafile, onremoveextra,
  }: Props = $props();

  /** The export, with anything the extra files add. */
  const policies = $derived(addExtras(exported, extras));
  const warnings = $derived([...exportWarnings, ...extraWarnings(extras)]);

  const limitIcons = { members: UsersRound, plans: Layers, defaults: ShieldOff, 'per-user-mfa': Smartphone, 'service-accounts': Bot };

  let filter = $state<ResultKind | 'all'>('all');
  let title: HTMLHeadingElement;
  onMount(() => {
    title.focus();
    if (openAt) attackRows[openAt]?.reveal();
  });

  let trial = $state.raw<Trial>({});
  let trialBar = $state<TrialBar>();
  const changes = $derived(listChanges(policies, trial));
  const tried = $derived(withTrial(policies, trial));

  // A trial keeps the list in its real order, so nothing moves while someone is reading it.
  const real = $derived(assess(attacks, policies));
  const rows = $derived.by(() => {
    if (!changes.length) return real;
    const after = new Map(assess(attacks, tried).map((row) => [row.attack.id, row]));
    return real.map((row) => after.get(row.attack.id) ?? row);
  });
  const extraMoves = $derived.by(() => {
    if (policies === exported) return [];
    const before = changedResults(assess(attacks, exported), real);
    return real.flatMap(({ attack, result: to }) => {
      const from = before.get(attack.id);
      return from && to ? [{ attack, from, to }] : [];
    });
  });
  const takesExtras = $derived(!sample && exported.length > 0 && onextratext !== undefined);
  /** Goes near the top when a file could change a result. It's based on the export, so adding one doesn't move the panel. */
  const extrasFirst = $derived(extrasNeeded(exported).length > 0);
  let extrasPanel = $state<ExtraFilesPanel>();
  const added = $derived(describeAdded(extras, exported));
  /** What each result was without the extra files. */
  const beforeExtras = $derived(new Map(extraMoves.map(({ attack, from }) => [attack.id, from])));
  const grid = $derived(buildGrid(rows, tried));
  const previous = $derived(changedResults(real, rows));
  /** Both are based on the real policies, so they're hidden during a trial, when they wouldn't match the results shown. */
  const suggested = $derived(suggestChange(attacks, policies));
  const suggestion = $derived(changes.length ? null : suggested);
  const planned = $derived(planNewPolicies(attacks, policies));
  const plan = $derived(changes.length || !planned.add.length ? null : planned);

  async function tryState(index: number, state: PolicyState) {
    trial = { ...trial, [index]: state };
    filter = 'all';
    await tick();
    // The button that was pressed can disappear along with the evidence around it.
    if (document.activeElement === document.body) trialBar?.focus();
  }

  const attackRows: Record<string, AttackRow | null> = {};

  async function openAttack(id: string) {
    filter = 'all';
    await tick();
    attackRows[id]?.reveal();
  }

  function undoTrial() {
    trial = {};
    title.focus();
  }

  /** What the button beside a policy in an attack's evidence should do. A shared name could mean either policy. */
  function trialFor(name: string) {
    const matches = policies.flatMap((policy, index) => (policy.displayName === name ? [index] : []));
    const index = matches[0];
    if (index === undefined || matches.length > 1) return null;
    const from = policies[index]!.state;
    if (from === 'enabled') return null;
    const on = tried[index]!.state === 'enabled';
    return { on, toggle: () => tryState(index, on ? from : 'enabled') };
  }
  const counts = $derived(countResults(rows));
  const answered = $derived(rows.flatMap((row) => (row.result ? [{ row, result: row.result }] : [])));
  /** Left out during a trial, so results that aren't real can't be passed on as if they were. */
  const summary = $derived(changes.length || !answered.length ? null : plainSummary({
    name, policies, rows, suggestion, plan, fictional: sample !== null,
    date: new Date().toLocaleDateString('en-GB', { dateStyle: 'long' }),
  }));
  const shown = $derived(answered.filter(({ result }) => filter === 'all' || result.result === filter));
  const failed = $derived(rows.filter((row) => row.status === 'failed'));

  const inState = (state: Policy['state']) => tried.filter((policy) => policy.state === state).length;
  const enabled = $derived(inState('enabled'));
</script>

{#snippet extraFiles()}
  {#if takesExtras && onextratext && onextrafile && onremoveextra}
    <ExtraFilesPanel
      bind:this={extrasPanel}
      {extras}
      policies={exported}
      results={real.flatMap(({ result }) => result ?? [])}
      moves={extraMoves}
      error={extraError}
      ontext={onextratext}
      onfile={onextrafile}
      onremove={onremoveextra}
    />
  {/if}
{/snippet}

<div class="print-only"><Report {name} {extras} policies={tried} {rows} {warnings} {sample} {changes} {suggestion} {plan} {grid} /></div>

<div class="wrap page screen-only">
  <div class="actions">
    <button type="button" class="button" onclick={onclose}><ArrowLeft size={18} aria-hidden="true" />{sample ? 'Check your own export' : 'Check another export'}</button>
    {#if sample}<SamplePicker {samples} current={sample.id} onpick={onsample} />{/if}
    {#if !sample}<button type="button" class="button" onclick={oncompare}><ArrowLeftRight size={18} aria-hidden="true" />Compare with an older export</button>{/if}
    {#if answered.length}
      <button type="button" class="button" onclick={() => window.print()}><Printer size={18} aria-hidden="true" />Print or save as PDF</button>
    {/if}
  </div>

  <section class="panel report">
    <div class="verdict">
      <p class="source">{name}{#if changes.length}, with changes you’re trying{/if}</p>
      <h1 tabindex="-1" bind:this={title}>{headline(rows)}</h1>
      {#if sample}<p>{sample.about}</p>{/if}
      <p class="muted">
        {policies.length} {policies.length === 1 ? 'policy' : 'policies'}:
        {enabled} on, {inState('enabledForReportingButNotEnforced')} report-only and {inState('disabled')} off.
        Only policies that are on count as protection.
      </p>
    </div>
    {#if added.length}
      <AddedFiles {...confirmation(added, extraMoves.length)} changed={extraMoves.length > 0} onshow={() => extrasPanel?.reveal()} />
    {/if}
    {#if answered.length}
      <Summary {counts} {filter} onfilter={(next) => (filter = next)} />
    {/if}
    {#if changes.length}
      <div class="trial">
        <h2>These aren’t the real results</h2>
        <p>They show what would happen with these changes. Nothing in the tenant has changed.</p>
        <ul>
          {#each changes as { name, from, to }}<li>{name}: {stateLabels[from]}, tried as {stateLabels[to]}</li>{/each}
        </ul>
        <p>Before you change a real policy, use report-only mode and the sign-in logs to see who it would affect.</p>
      </div>
    {/if}
    {#if sample}
      <p class="note">
        <FlaskConical size={18} aria-hidden="true" />
        <span>This tenant is fictional. Its results come from the same checks your own export would get.</span>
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

  {#if extrasFirst}{@render extraFiles()}{/if}

  {#if suggestion}
    <NextChange {suggestion} {policies} hasNewPolicies={plan !== null} ontry={(index) => tryState(index, 'enabled')} />
  {/if}

  {#if !extrasFirst}{@render extraFiles()}{/if}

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
          {#each shown as { row, result } (row.attack.id)}<AttackRow bind:this={attackRows[row.attack.id]} {row} {result} previous={previous.get(row.attack.id)} beforeExtras={beforeExtras.get(row.attack.id)} {trialFor} onaddlocations={takesExtras ? () => extrasPanel?.reveal() : undefined} />{/each}
        </ul>
      </div>
    </section>
  {/if}

  {#if !sample}<CompanyInvite />{/if}

  {#if policies.length && answered.length}
    <section id="grid" aria-labelledby="grid-title">
      <div class="heading"><h2 id="grid-title">Which policies do the work</h2></div>
      <PolicyGrid {grid} onopen={openAttack} />
    </section>
  {/if}

  {#if plan}<NewPolicies {plan} {policies} />{/if}

  {#if summary}<ShareSummary text={summary} />{/if}

  <section id="policies" aria-labelledby="policies-title">
    <div class="heading"><h2 id="policies-title">Policies in this export</h2></div>
    {#if policies.length}
      <p class="hint muted">Change a state to see how the results would change. This doesn’t touch your tenant.</p>
      <PolicyTable policies={tried} real={policies} ontry={tryState} />
    {:else}<p>The export contains no policies.</p>{/if}
  </section>

  <section id="limits" aria-labelledby="limits-title">
    <div class="heading"><h2 id="limits-title">What an export can’t show</h2></div>
    <ul class="limits">
      {#each exportLimits(enabled > 0) as { id, title, text, source, search }}
        {let Icon = $derived(limitIcons[id])}
        <li class={{ wide: search }}>
          <Icon size={22} aria-hidden="true" />
          <div>
            <h3>{title}</h3>
            <p class="muted">{text}{#if source}{' '}<a href={source.url} target="_blank" rel="noopener noreferrer">About plans</a>{/if}</p>
            {#if search}
              <details>
                <summary>Find them in the sign-in logs</summary>
                <DetectionQuery detection={search} name={title.toLowerCase()} />
              </details>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>

  {#if changes.length}
    <TrialBar bind:this={trialBar} changes={changes.length} moved={previous.size} headline={headline(rows)} onundo={undoTrial} />
  {/if}
</div>

<style>
  .page { padding-block: 1.5rem 5rem; }
  .actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; margin-bottom: 1.25rem; }

  .report { display: grid; gap: 1.5rem; padding: 2rem; }
  .verdict { display: grid; gap: 0.6rem; }
  .source { font-weight: 600; color: var(--muted); overflow-wrap: anywhere; }
  h1 { font-size: clamp(1.75rem, 1.3rem + 1.8vw, 2.75rem); }
  .note { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.6rem; max-width: none; padding-top: 1.25rem; border-top: 1px solid var(--line); color: var(--muted); }
  .note > :global(svg) { margin-top: 0.2rem; }

  .trial { display: grid; gap: 0.5rem; padding: 1rem 1.1rem; background: var(--action-tint); border-radius: var(--radius-small); }
  .trial h2 { font-size: 1.0625rem; }
  .trial ul { padding-left: 1.2rem; }
  .trial li { overflow-wrap: anywhere; }
  .hint { margin: -0.5rem 0 1rem; }

  section + section, #attacks, #grid, #policies { margin-top: 3.5rem; }
  .heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.25rem 1.5rem; margin-bottom: 1rem; }
  .link { padding: 0; border: 0; background: none; color: var(--action); font-weight: 600; text-decoration: underline; text-underline-offset: 0.2em; }

  .board { --path-column: 11rem; --result-column: 14rem; overflow: hidden; }
  .board ul { padding: 0; list-style: none; }
  .columns { display: grid; grid-template-columns: minmax(0, 1fr) var(--path-column) var(--result-column) 1.25rem; column-gap: 1rem; padding: 0.65rem 1.5rem; background: var(--sunken); color: var(--muted); font-size: 0.875rem; font-weight: 600; }
  .columns span:nth-child(2) { text-align: center; }

  .warnings { margin-top: 1.5rem; padding: 1.25rem 1.5rem; background: var(--partial-tint); border: 1px solid var(--partial); border-radius: var(--radius); }
  .warnings h2 { font-size: 1.125rem; margin-bottom: 0.5rem; }
  .warnings ul { padding-left: 1.2rem; display: grid; gap: 0.5rem; }
  .warnings li { overflow-wrap: anywhere; }

  .limits { padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem 2.5rem; }
  .limits li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.85rem; }
  .limits .wide { grid-column: 1 / -1; }
  .limits summary { width: fit-content; margin-block: 0.5rem; color: var(--action); font-weight: 600; cursor: pointer; }
  .limits li > :global(svg) { color: var(--action); }

  @media screen and (max-width: 64rem) { .columns { display: none; } .board ul > :global(li:first-child) { border-top: 0; } }
  @media screen and (max-width: 52rem) {
    .page { padding-block-start: 1rem; }
    .report { padding: 1.25rem 1rem; }
    .limits { grid-template-columns: minmax(0, 1fr); }
    .actions .button { flex: 1 1 auto; }
  }
</style>

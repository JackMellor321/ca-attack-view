<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import { onMount } from 'svelte';
  import { attacks } from '../attacks/catalogue';
  import { comparePolicies, isChanged, type AttackComparison, type PolicyPair } from '../attacks/compare';
  import { describeChange, describeWhole } from '../model/describe-change';
  import { causeTitle, compareHeadline, compareWarnings, groupTitles, type Side } from './compare-content';
  import { attackIcon } from './icons';
  import { exclusionLabels, groupExclusions, resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  interface Props {
    older: Side;
    newer: Side;
    fictional: boolean;
    onswap: () => void;
    onback: () => void;
  }
  let { older, newer, fictional, onswap, onback }: Props = $props();

  let title: HTMLHeadingElement;
  onMount(() => title.focus());

  const comparison = $derived(comparePolicies(attacks, older.policies, newer.policies));
  const rows = $derived(comparison.attacks);
  const warnings = $derived(compareWarnings(comparison, older, newer));
  const directions = ['worse', 'better', 'unclear'] as const;
  const groups = $derived(directions.flatMap((direction) => {
    const items = rows.filter((row) => row.direction === direction);
    return items.length ? [{ ...groupTitles[direction], items }] : [];
  }));
  const detail = $derived(rows.filter(({ detailChanged }) => detailChanged));
  const same = $derived(rows.filter(({ direction, detailChanged }) => direction === 'same' && !detailChanged));
  const changed = $derived(comparison.pairs.flatMap((pair, index) => (isChanged(pair) ? [{ pair, index }] : [])));
  /** The attacks each policy change had a part in, by moving the result or by changing who is left out. */
  const effects = (index: number) => rows.filter(({ cause, exclusions }) =>
    cause?.pairs.includes(index) || exclusions.some(({ pair }) => pair === index)).map(({ attack }) => attack.name);

  const nameOf = ({ before, after }: PolicyPair) => (after ?? before)!.displayName;
  const kindOf = ({ before, after }: PolicyPair) => (!before ? 'Added' : !after ? 'Removed' : 'Changed');
  const isNew = ({ exclusions }: AttackComparison, value: string) =>
    exclusions.some(({ change, exclusion }) => change === 'added' && exclusion.value === value);
  const leftOut = ({ after }: AttackComparison) => {
    const helping = after.policies.filter(({ effect }) => effect === 'blocks' || effect === 'requires-control').map(({ name }) => name);
    return groupExclusions(after.exclusions.filter(({ policyName }) => helping.includes(policyName)));
  };
</script>

{#snippet changeTo(pair: PolicyPair)}
  <p class="policy"><strong>{nameOf(pair)}</strong> <span class="kind">{kindOf(pair)}</span></p>
  {#if pair.before && pair.after}
    <ul class="settings">{#each describeChange(pair.before, pair.after) as { label, text }}<li>{label}: {text}</li>{/each}</ul>
  {:else}
    <p class="settings">{describeWhole((pair.after ?? pair.before)!)}</p>
  {/if}
{/snippet}

{#snippet attackItem(row: AttackComparison)}
  {let Icon = $derived(attackIcon(row.attack.id))}
  <li class="attack">
    <div class="top">
      <span class="icon"><Icon size={20} aria-hidden="true" /></span>
      <h4>{row.attack.name}</h4>
      <p class="move">
        {#if row.direction === 'same'}
          <ResultBadge kind={row.after.result} label={resultName(row.after)} />
        {:else}
          <span class="visually-hidden">Was</span><ResultBadge kind={row.before.result} label={resultName(row.before)} />
          <ArrowRight size={18} aria-hidden="true" /><span class="visually-hidden">, now</span>
          <ResultBadge kind={row.after.result} label={resultName(row.after)} />
        {/if}
      </p>
    </div>
    <dl>
      {#if row.before.reason !== row.after.reason}<div><dt>Before</dt><dd>{row.before.reason}</dd></div>{/if}
      <div><dt>Now</dt><dd>{row.after.reason}</dd></div>
      {#if row.cause}
        <div>
          <dt>{causeTitle(row)}</dt>
          <dd class="stack">{#each row.cause.pairs as index}<div>{@render changeTo(comparison.pairs[index]!)}</div>{/each}</dd>
        </div>
      {/if}
      {#if leftOut(row).length}
        <div>
          <dt>Left out now</dt>
          <dd>
            <ul>
              {#each leftOut(row) as { kind, value, policies }}
                <li>{exclusionLabels[kind]} {#if kind === 'guest'}{value}{:else}<span class="code">{value}</span>{/if} <span class="muted">by {policies.join(', ')}{#if isNew(row, value)}, <strong>newly left out</strong>{/if}</span></li>
              {/each}
            </ul>
          </dd>
        </div>
      {/if}
      {#if row.direction === 'unclear'}
        <div><dt>Not in the export</dt><dd><ul>{#each new Set([...row.before.cannotVerify, ...row.after.cannotVerify]) as item}<li>{item}</li>{/each}</ul></dd></div>
      {/if}
    </dl>
  </li>
{/snippet}

<div class="wrap page">
  <div class="actions screen-only">
    <button type="button" class="button" onclick={onback}><ArrowLeft size={18} aria-hidden="true" />{fictional ? 'Back to the start' : 'Change the exports'}</button>
    {#if !fictional}<button type="button" class="button" onclick={onswap}><ArrowLeftRight size={18} aria-hidden="true" />Swap older and newer</button>{/if}
  </div>

  <section class="panel report">
    <p class="source">{older.name}, then {newer.name}</p>
    <h1 tabindex="-1" bind:this={title}>{compareHeadline(rows)}</h1>
    <p class="muted">
      {changed.length === 0 ? 'No policy is different' : `${changed.length} ${changed.length === 1 ? 'policy is' : 'policies are'} different`}.
      Only policies that are on count as protection.
    </p>
    {#if fictional}
      <p class="note"><FlaskConical size={18} aria-hidden="true" /><span>This tenant is fictional. Its results come from the same checks your own exports would get.</span></p>
    {/if}
  </section>

  {#if warnings.length}
    <section class="warnings" aria-labelledby="warnings-title">
      <h2 id="warnings-title">Check these first</h2>
      <ul>{#each warnings as warning}<li>{warning}</li>{/each}</ul>
    </section>
  {/if}

  <section id="attacks" aria-labelledby="attacks-title">
    <h2 id="attacks-title">Attacks</h2>
    {#each groups as { title, about, items }}
      <h3>{title}</h3>
      <p class="muted">{about}</p>
      <ul class="panel board">{#each items as row (row.attack.id)}{@render attackItem(row)}{/each}</ul>
    {/each}
    {#if detail.length}
      <h3>Same result, but something behind it changed</h3>
      <p class="muted">The result hasn’t moved, but the reason for it or who is left out has.</p>
      <ul class="panel board">{#each detail as row (row.attack.id)}{@render attackItem(row)}{/each}</ul>
    {/if}
    {#if same.length}
      <h3>No change</h3>
      <ul class="panel board">
        {#each same as { attack, after } (attack.id)}
          {let Icon = $derived(attackIcon(attack.id))}
          <li class="attack">
            <div class="top">
              <span class="icon"><Icon size={20} aria-hidden="true" /></span>
              <h4>{attack.name}</h4>
              <p class="move"><ResultBadge kind={after.result} label={resultName(after)} /></p>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section id="policies" aria-labelledby="policies-title">
    <h2 id="policies-title">What each policy change did</h2>
    {#if changed.length}
      <p class="muted">A policy counts as removed if the newer export doesn’t list it.</p>
      <ul class="panel board">
        {#each changed as { pair, index }}
          <li class="attack change">
            <div>{@render changeTo(pair)}</div>
            <p><span class="muted">Attacks affected:</span> {effects(index).join(', ') || 'none'}</p>
          </li>
        {/each}
      </ul>
    {:else}<p>Every policy is the same in both exports.</p>{/if}
  </section>

  <section id="limits" aria-labelledby="limits-title">
    <h2 id="limits-title">What two exports can’t show</h2>
    <ul class="limits">
      <li><h3>Changes to groups and locations</h3><p class="muted">Someone can join an excluded group, or a named location can grow, without either export changing.</p></li>
      <li><h3>Security defaults</h3><p class="muted">They aren’t in either export, so turning them on or off doesn’t show here.</p></li>
      <li><h3>Per-user MFA</h3><p class="muted">This older setting isn’t in either export and may add protection.</p></li>
    </ul>
  </section>
</div>

<style>
  .page { padding-block: 1.5rem 5rem; }
  .actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; margin-bottom: 1.25rem; }
  .report { display: grid; gap: 0.6rem; padding: 2rem; }
  .source { font-weight: 600; color: var(--muted); overflow-wrap: anywhere; }
  h1 { font-size: clamp(2rem, 1.5rem + 2vw, 3rem); }
  .note { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.6rem; max-width: none; margin-top: 0.75rem; padding-top: 1.25rem; border-top: 1px solid var(--line); color: var(--muted); }
  .note > :global(svg) { margin-top: 0.2rem; }

  .warnings { margin-top: 1.5rem; padding: 1.25rem 1.5rem; background: var(--partial-tint); border: 1px solid var(--partial); border-radius: var(--radius); }
  .warnings h2 { font-size: 1.125rem; margin-bottom: 0.5rem; }
  .warnings ul { display: grid; gap: 0.5rem; padding-left: 1.2rem; }
  .warnings li { overflow-wrap: anywhere; }

  #attacks, #policies, #limits { margin-top: 3.5rem; }
  #attacks > h3 { margin-top: 1.75rem; font-size: 1.1875rem; }
  .board { margin-top: 0.75rem; padding: 0; list-style: none; }
  .attack { padding: 1.1rem 1.5rem; }
  .attack + .attack { border-top: 1px solid var(--line); }
  .top { display: grid; grid-template-columns: 2.25rem minmax(0, 1fr) auto; align-items: center; gap: 0.5rem 1rem; }
  .icon { display: grid; place-content: center; width: 2.25rem; height: 2.25rem; border-radius: var(--radius-small); background: var(--sunken); color: var(--muted); }
  h4 { margin: 0; font-size: 1.0625rem; font-weight: 650; line-height: 1.35; }
  .move { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .move > :global(svg) { color: var(--muted); }

  dl { display: grid; gap: 0.75rem; margin: 0.9rem 0 0 3.25rem; }
  dl > div { display: grid; grid-template-columns: 11rem minmax(0, 1fr); gap: 0.25rem 1.5rem; }
  dt { color: var(--muted); }
  dd, .change { overflow-wrap: anywhere; }
  dd ul { padding-left: 1.2rem; }
  .stack { display: grid; gap: 0.75rem; }
  .settings { color: var(--muted); }
  ul.settings { padding-left: 1.2rem; }
  strong { font-weight: 600; }
  .kind { margin-left: 0.35rem; padding: 0.1rem 0.5rem; border-radius: 6px; background: var(--sunken); color: var(--muted); font-size: 0.875rem; font-weight: 600; }
  .change { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 0.5rem 2rem; }

  .limits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.5rem 2.5rem; margin-top: 1rem; padding: 0; list-style: none; }

  @media screen and (max-width: 52rem) {
    .page { padding-block-start: 1rem; }
    .report { padding: 1.25rem 1rem; }
    .actions .button { flex: 1 1 auto; }
    .attack { padding: 1rem; }
    .top { grid-template-columns: 2.25rem minmax(0, 1fr); }
    .move { grid-column: 1 / -1; }
    dl { margin-left: 0; }
    dl > div, .change, .limits { grid-template-columns: minmax(0, 1fr); }
  }
  @media print {
    .attack { break-inside: avoid; }
    h2, h3, #attacks > p, #policies > p { break-after: avoid; }
    .panel { box-shadow: none; }
  }
</style>

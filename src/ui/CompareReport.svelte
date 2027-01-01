<script lang="ts">
  import { version } from '../../package.json';
  import type { AttackComparison, Comparison, Direction } from '../attacks/compare';
  import { describeChange, describeWhole } from '../model/describe-change';
  import {
    causeTitle, compareHeadline, compareLimits, compareWarnings, isNewlyLeftOut, listLeftOut, listPolicyChanges, shortenNames,
    type PolicyChange, type Side,
  } from './compare-content';
  import { describeExclusions, listExclusions, listSources, shortUrl } from './report-content';
  import { resultName } from './result-labels';
  import ExclusionName from './ExclusionName.svelte';
  import PolicyName from './PolicyName.svelte';
  import ResultBadge from './ResultBadge.svelte';
  import './paper.css';

  /** The comparison laid out for paper, like the main report. Hidden on screen. */
  interface Props {
    comparison: Comparison;
    older: Side;
    newer: Side;
    fictional: boolean;
  }
  let { comparison, older, newer, fictional }: Props = $props();

  /** With more causes than this, an attack points to the table of changes, so it still fits on a page. */
  const MOST_CAUSES = 3;

  const today = new Date().toLocaleDateString('en-GB', { dateStyle: 'long' });
  const directions: Direction[] = ['worse', 'better', 'unclear', 'same'];
  const tiles: Record<Direction, [name: string, meaning: string]> = {
    worse: ['Worse', 'The policies that are on do less.'],
    better: ['Better', 'The policies that are on do more.'],
    unclear: ['Can’t say', 'An export leaves out something it depends on.'],
    same: ['Same result', 'What’s behind it may still have changed.'],
  };
  const rows = $derived(directions.flatMap((direction) =>
    comparison.attacks.filter((row) => row.direction === direction).sort((a, b) => Number(b.detailChanged) - Number(a.detailChanged))));
  const detailed = $derived(rows.filter(({ direction, detailChanged }) => direction !== 'same' || detailChanged));
  const warnings = $derived(compareWarnings(comparison, older, newer));
  const changes = $derived(listPolicyChanges(comparison));
  const exclusions = $derived(listExclusions(newer.policies));
  const sources = $derived(listSources(detailed.map(({ attack, after }) => ({ attack, status: 'assessed', result: after }))));

  const verdictOn = ({ direction, detailChanged }: AttackComparison) =>
    direction === 'same' ? (detailChanged ? 'Same result, details changed' : 'No change') : tiles[direction][0];
  const causesOf = ({ cause }: AttackComparison) => changes.filter(({ index }) => cause?.pairs.includes(index));
  const count = ({ policies }: Side) =>
    `${policies.length} ${policies.length === 1 ? 'policy' : 'policies'}, ${policies.filter(({ state }) => state === 'enabled').length} on`;
  const newRefs = (row: AttackComparison) => exclusions.filter(({ value }) => isNewlyLeftOut(row, value)).map(({ ref }) => ref);
</script>

{#snippet settings({ pair }: PolicyChange)}
  {#if pair.before && pair.after}
    {#each describeChange(pair.before, pair.after) as { label, text }}<p>{label}: {text}</p>{/each}
  {:else}
    <p>{describeWhole((pair.after ?? pair.before)!)}</p>
  {/if}
{/snippet}

<article class="paper comparison">
  <section class="first">
    <header>
      <img src="/favicon.svg" alt="" />
      <p>CA Attack View</p>
    </header>
    <h1>Conditional Access comparison</h1>
    <dl class="about">
      <div><dt>Older export{#if fictional}{' '}(fictional){/if}</dt><dd>{older.name}</dd><dd>{count(older)}</dd></div>
      <div><dt>Newer export{#if fictional}{' '}(fictional){/if}</dt><dd>{newer.name}</dd><dd>{count(newer)}</dd></div>
      <div><dt>Report date</dt><dd>{today}</dd></div>
    </dl>

    <div class="verdict">
      <h2>{compareHeadline(rows)}</h2>
      <p>
        {changes.length === 0 ? 'No policy is different' : `${changes.length} ${changes.length === 1 ? 'policy is' : 'policies are'} different`}.
        Only policies that are on count as protection.
      </p>
      <div class="bar">{#each rows as { direction }}<span class={direction}></span>{/each}</div>
      <dl class="counts">
        {#each directions as direction}
          <div class={direction}>
            <dt>{tiles[direction][0]}</dt><dd>{rows.filter((row) => row.direction === direction).length}</dd><dd class="meaning">{tiles[direction][1]}</dd>
          </div>
        {/each}
      </dl>
    </div>

    {#if warnings.length}
      <div class="notice"><h3>Check these first</h3><ul>{#each warnings as warning}<li>{warning}</li>{/each}</ul></div>
    {/if}

    <section class="flows">
      <h2>Results at a glance</h2>
      <table class="glance">
        <thead><tr><th scope="col">Attack</th><th scope="col">Before</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead>
        <tbody>
          {#each rows as row}
            <tr>
              <th scope="row">{row.attack.name}</th>
              <td><ResultBadge kind={row.before.result} label={resultName(row.before)} /></td>
              <td><ResultBadge kind={row.after.result} label={resultName(row.after)} /></td>
              <td class={{ toned: row.direction !== 'same', [row.direction]: true }}>{verdictOn(row)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  </section>

  {#if detailed.length}
    <section>
      {#each detailed as row, index}
        <!-- The heading sits with the first attack, so neither can be left behind on a page. -->
        <div class="whole">
          {#if index === 0}<h2>What changed for each attack</h2>{/if}
          <section class="attack {row.direction}">
            <div class="title"><h3>{row.attack.name}</h3><span class="toned">{verdictOn(row)}</span></div>
            <dl>
              <div><dt>Before</dt><dd><p><ResultBadge kind={row.before.result} label={resultName(row.before)} /></p><p>{row.before.reason}</p></dd></div>
              <div><dt>Now</dt><dd><p><ResultBadge kind={row.after.result} label={resultName(row.after)} /></p><p>{row.after.reason}</p></dd></div>
              {#if row.cause}
                {let causes = $derived(causesOf(row))}
                <div>
                  <dt>{causeTitle(row)}</dt>
                  <dd>
                    {#if causes.length > MOST_CAUSES}
                      {causes.map(({ ref }) => ref).join(', ')}
                    {:else}
                      {#each causes as change}<p><strong>{change.name}</strong> ({change.ref}, {change.kind.toLowerCase()})</p>{@render settings(change)}{/each}
                    {/if}
                  </dd>
                </div>
              {/if}
              {#each listLeftOut(row) as { title, on, exclusions: found }}
                <div>
                  <dt>{title}</dt>
                  <dd>
                    {describeExclusions({ ...row.after, exclusions: found }, exclusions)}{#if on && newRefs(row).length}. <strong>Newly left out: {newRefs(row).join(', ')}</strong>{/if}
                  </dd>
                </div>
              {:else}
                <div><dt>Left out now</dt><dd>None in the policies involved</dd></div>
              {/each}
              <div><dt>What to do</dt><dd>{row.after.fix}</dd></div>
              {#if row.direction === 'unclear'}
                <div><dt>Not in the export</dt><dd><ul>{#each new Set([...row.before.cannotVerify, ...row.after.cannotVerify]) as item}<li>{item}</li>{/each}</ul></dd></div>
              {/if}
            </dl>
          </section>
        </div>
      {/each}
    </section>
  {/if}

  <section>
    <section class="flows">
      <h2>What each policy change did</h2>
      {#if changes.length}
        <p class="lead">A policy counts as removed if the newer export doesn’t list it.</p>
        <table class="changes">
          <thead><tr><th scope="col">Ref</th><th scope="col">Policy</th><th scope="col">What’s different</th><th scope="col">Attacks affected</th></tr></thead>
          <tbody>
            {#each changes as change}
              <tr><td>{change.ref}</td><th scope="row"><PolicyName name={change.name} /></th><td><p>{change.kind}</p>{@render settings(change)}</td><td>{change.affects.join(', ') || 'None'}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>Every policy is the same in both exports.</p>{/if}
    </section>

    <section class="flows">
      <h2>Exclusions in the newer export</h2>
      {#if exclusions.length}
        <p class="lead">Everyone and everything its policies leave out, including any emergency access accounts.</p>
        <table class="exclusions">
          <thead><tr><th scope="col">Ref</th><th scope="col">Left out</th><th scope="col">Policies</th></tr></thead>
          <tbody>
            {#each exclusions as { ref, kind, value, name, policies }}
              <tr><th scope="row">{ref}</th><td><ExclusionName exclusion={{ kind, value, name }} /></td><td>{shortenNames(policies)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>None of its policies leaves anyone or anything out.</p>{/if}
    </section>

    <section class="whole">
      <h2>What two exports can’t show</h2>
      <dl class="plain">{#each compareLimits as [title, text]}<div><dt>{title}</dt><dd>{text}</dd></div>{/each}</dl>
    </section>

    <section class="whole">
      {#if sources.length}
        <h2>Sources</h2>
        <ul class="sources">{#each sources as { title, url }}<li><strong>{title}</strong> <a href={url}>{shortUrl(url)}</a></li>{/each}</ul>
      {/if}
      <p class="end">Made with CA Attack View {version}. Not affiliated with Microsoft or MITRE.</p>
    </section>
  </section>
</article>

<script lang="ts">
  import { version } from '../../package.json';
  import { countResults, headline, resultKinds, type Assessment } from '../attacks/assess';
  import type { NewPolicyPlan } from '../attacks/new-policies';
  import { suggestionSources, type Suggestion } from '../attacks/next-change';
  import type { TrialChange } from '../attacks/trial';
  import { describeApps, describeDemand, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy } from '../model/policy';
  import type { AttackResult } from '../model/result';
  import { securityDefaults } from '../rules/attack-rule';
  import type { Sample } from '../samples/samples';
  import {
    describeExclusions, describePlan, describeSuggestion, groupPolicies, listExclusions, listSettings, listSources, namePolicies, rolloutAdvice,
  } from './report-content';
  import { effectLabels, exclusionLabels, resultLabels, resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  /**
   * The report people print or save as a PDF. It's laid out for paper and hidden on screen.
   * It relies on CSS alone, because browsers don't always say when they're about to print.
   */
  interface Props {
    name: string;
    policies: Policy[];
    rows: Assessment[];
    warnings: string[];
    sample: Sample | null;
    changes: TrialChange[];
    suggestion: Suggestion | null;
    plan: NewPolicyPlan | null;
  }
  let { name, policies, rows, warnings, sample, changes, suggestion, plan }: Props = $props();

  const today = new Date().toLocaleDateString('en-GB', { dateStyle: 'long' });
  const counts = $derived(countResults(rows));
  // Worst first. On screen, a trial keeps the real order.
  const answered = $derived(resultKinds.flatMap((kind) =>
    rows.flatMap(({ attack, result }) => (result?.result === kind ? [{ attack, result }] : []))));
  const failed = $derived(rows.filter(({ status }) => status === 'failed'));
  const exclusions = $derived(listExclusions(policies));
  const sources = $derived(listSources(rows, [
    ...(suggestion ? suggestionSources : []),
    ...(plan?.add.map(({ suggestion: { source } }) => source) ?? []),
  ]));
  const inState = (state: Policy['state']) => policies.filter((policy) => policy.state === state).length;
  /** The first page already covers security defaults, so each attack needn't repeat it. */
  const notShown = (result: AttackResult) => result.cannotVerify.filter((item) => item !== securityDefaults);
  const checkedOn = $derived(answered.map(({ result }) => result.lastChecked).sort()[0]);
  const longDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
</script>

{#snippet policiesIn(result: AttackResult)}
  {#each groupPolicies(result) as { effect, names }}
    <p><strong>{effectLabels[effect]}:</strong> {namePolicies(names, policies)}</p>
  {:else}
    <p>No policy in the export deals with this attack.</p>
  {/each}
{/snippet}

<article class="report">
  <section class="first">
    <header>
      <img src="/favicon.svg" alt="" />
      <p>CA Attack View</p>
    </header>
    <h1>Conditional Access attack report</h1>
    <dl class="about">
      <div><dt>Export</dt><dd>{name}{#if sample}{' '}(fictional){/if}</dd></div>
      <div><dt>Report date</dt><dd>{today}</dd></div>
      <div>
        <dt>Policies</dt>
        <dd>{policies.length} in total: {inState('enabled')} on, {inState('enabledForReportingButNotEnforced')} report-only, {inState('disabled')} off</dd>
      </div>
    </dl>

    <div class="verdict">
      <h2>{headline(rows)}</h2>
      <p>
        Only policies that are on count as protection.
        {#if !inState('enabled')}None is, so security defaults may be protecting this tenant instead. The export doesn’t show them.{/if}
      </p>
      <div class="bar">{#each answered as { result }}<span class={result.result}></span>{/each}</div>
      <dl class="counts">
        {#each resultKinds as kind}
          <div class={kind}><dt>{resultLabels[kind].name}</dt><dd>{counts[kind]}</dd><dd class="meaning">{resultLabels[kind].meaning}</dd></div>
        {/each}
      </dl>
    </div>

    {#if changes.length}
      <div class="notice">
        <h3>These aren’t the real results</h3>
        <p>They show what would happen with these changes. Nothing in the tenant has changed.</p>
        <ul>{#each changes as { name, from, to }}<li>{name}: {stateLabels[from]}, tried as {stateLabels[to]}</li>{/each}</ul>
      </div>
    {/if}
    {#if warnings.length || failed.length}
      <div class="notice">
        <h3>Check these first</h3>
        <ul>
          {#each warnings as warning}<li>{warning}</li>{/each}
          {#each failed as row}<li>The check for {row.attack.name} stopped with an error, so it has no result.</li>{/each}
        </ul>
      </div>
    {/if}

    {#if suggestion}
      <section class="whole next">
        <h2>Best next change</h2>
        <p class="lead">{describeSuggestion(suggestion, policies, plan !== null)}</p>
        {#if suggestion.kind === 'turn-on'}
          <table>
            <thead><tr><th scope="col">Attack</th><th scope="col">Real result</th><th scope="col">If it were on</th></tr></thead>
            <tbody>
              {#each [...suggestion.stopped, ...suggestion.partly] as { attack, from, to }}
                <tr><th scope="row">{attack.name}</th><td><ResultBadge kind={from.result} label={resultName(from)} /></td><td><ResultBadge kind={to.result} label={resultName(to)} /></td></tr>
              {/each}
            </tbody>
          </table>
          <h3>Before turning it on</h3>
          <ul>{#each suggestion.checks as check}<li>{check}</li>{/each}</ul>
        {/if}
      </section>
    {/if}

    <section class="whole">
      <h2>Results at a glance</h2>
      <table>
        <thead><tr><th scope="col">Attack</th><th scope="col">Why</th><th scope="col" class="result">Result</th></tr></thead>
        <tbody>
          {#each answered as { attack, result }}
            <tr><th scope="row">{attack.name}</th><td>{result.reason}</td><td><ResultBadge kind={result.result} label={resultName(result)} /></td></tr>
          {/each}
        </tbody>
      </table>
    </section>
  </section>

  <section class="new-page">
    {#each answered as { attack, result }, index}
      <!-- The heading sits with the first attack, so neither can be left behind on a page. -->
      <div class="whole">
        {#if index === 0}<h2>Each attack in detail</h2>{/if}
        <section class="attack {result.result}">
          <div class="title"><h3>{attack.name}</h3><ResultBadge kind={result.result} label={resultName(result)} /></div>
          <p class="reason">{result.reason}</p>
          <dl>
            <div><dt>How it works</dt><dd>{attack.how}</dd></div>
            <div><dt>What to do</dt><dd>{result.fix}</dd></div>
            <div><dt>Policies involved</dt><dd>{@render policiesIn(result)}</dd></div>
            <div><dt>Exclusions</dt><dd>{describeExclusions(result, exclusions)}</dd></div>
            {#if notShown(result).length}
              <div><dt>Not in the export</dt><dd><ul>{#each notShown(result) as item}<li>{item}</li>{/each}</ul></dd></div>
            {/if}
            <div>
              <dt>Sources</dt>
              <dd>{[...result.sources.map(({ title }) => title), ...attack.techniques.map(({ id, name }) => `${id} ${name}`)].join(', ')}</dd>
            </div>
          </dl>
        </section>
      </div>
    {/each}
  </section>

  {#if plan}
    <section class="new-page plan">
      {#each plan.add as { suggestion: added, moves }, index}
        <div class="whole">
          {#if index === 0}
            <h2>New policies to consider</h2>
            {#each describePlan(plan, policies) as line}<p>{line}</p>{/each}
            <p>{rolloutAdvice}</p>
          {/if}
          <section class="attack">
            <h3>{index + 1}. {added.name}</h3>
            <dl>
              <div>
                <dt>What it adds</dt>
                <dd>{#each moves as { attack, from, to }}<p>{attack.name}: {resultName(from)}, then <strong>{resultName(to)}</strong></p>{/each}</dd>
              </div>
              {#each listSettings(added) as [term, values]}<div><dt>{term}</dt><dd>{#each values as value}<p>{value}</p>{/each}</dd></div>{/each}
            </dl>
          </section>
        </div>
      {/each}
    </section>
  {/if}

  <section class="new-page">
    <section class="whole">
      <h2>Policies in this export</h2>
      {#if policies.length}
        <table class="policies">
          <thead><tr><th scope="col">Ref</th><th scope="col">Policy</th><th scope="col">State</th><th scope="col">Applies to</th><th scope="col">Apps or actions</th><th scope="col">What it does</th></tr></thead>
          <tbody>
            {#each policies as policy, index}
              <tr><td>P{index + 1}</td><th scope="row">{policy.displayName}</th><td>{stateLabels[policy.state]}</td><td>{describeWho(policy)}</td><td>{describeApps(policy)}</td><td>{describeDemand(policy)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>The export contains no policies.</p>{/if}
    </section>

    <section class="whole">
      <h2>Exclusions</h2>
      {#if exclusions.length}
        <p class="lead">Everyone and everything these policies leave out, including any emergency access accounts.</p>
        <table class="exclusions">
          <thead><tr><th scope="col">Ref</th><th scope="col">Left out</th><th scope="col">Policies</th></tr></thead>
          <tbody>
            {#each exclusions as { ref, kind, value, policies: left }}
              <tr><th scope="row">{ref}</th><td>{exclusionLabels[kind]} {#if kind === 'guest'}{value}{:else}<span class="code">{value}</span>{/if}</td><td>{namePolicies(left, policies)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>None of the policies leaves anyone or anything out.</p>{/if}
    </section>

    <section class="whole">
      <h2>What an export can’t show</h2>
      <dl class="plain">
        <div><dt>Who is covered</dt><dd>It lists group and role IDs, not the people in them.</dd></div>
        <div>
          <dt>Security defaults</dt>
          <dd>
            {inState('enabled')
              ? 'They aren’t in the export, but they can’t run alongside a policy that’s on.'
              : 'They aren’t in the export. With no policy turned on, they may be protecting this tenant.'}
          </dd>
        </div>
        <div><dt>Per-user MFA</dt><dd>This older setting isn’t in the export and may add protection.</dd></div>
      </dl>
    </section>

    <section class="whole">
      <h2>Sources</h2>
      {#if checkedOn}<p class="lead">Microsoft sources last checked on {longDate(checkedOn)}.</p>{/if}
      <ul class="sources">
        {#each sources as { title, url }}<li><strong>{title}</strong> <a href={url}>{url.replace('https://', '')}</a></li>{/each}
      </ul>
      <p class="end">Made with CA Attack View {version}. Not affiliated with Microsoft or MITRE.</p>
    </section>
  </section>
</article>

<style>
  .report { font-size: 9pt; line-height: 1.4; color: var(--text); }
  .whole, .notice, .verdict { break-inside: avoid; }
  .new-page { break-before: page; }
  p { max-width: none; }

  header { display: flex; align-items: center; gap: 2mm; margin-bottom: 5mm; font-weight: 650; }
  header img { width: 6mm; height: 6mm; }
  h1 { font-size: 23pt; }
  h2 { font-size: 14pt; margin-bottom: 3mm; }
  h3 { font-size: 11.5pt; line-height: 1.3; }
  .lead { margin: -1.5mm 0 3mm; color: var(--muted); }

  .about { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: 0 10mm; margin: 4mm 0 6mm; }
  .about dt, .plain dt { font-weight: 650; }
  .about dt { color: var(--muted); font-weight: 400; }
  .about dd { overflow-wrap: anywhere; }

  .verdict { padding: 5mm; background: var(--sunken); border-radius: 2mm; }
  .verdict h2 { font-size: 17pt; margin-bottom: 1mm; }
  .bar { display: flex; gap: 0.7mm; margin: 4mm 0; }
  .bar span { flex: 1; height: 2mm; background: var(--tone); }
  .counts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5mm; }
  .counts div { display: flex; flex-direction: column; }
  .counts dt { order: 1; color: var(--tone); font-weight: 650; }
  .counts dd { font-size: 17pt; font-weight: 700; line-height: 1.2; }
  .counts .meaning { order: 2; font-size: 8pt; font-weight: 400; line-height: 1.4; color: var(--muted); }

  .gets-through { --tone: var(--gets-through); }
  .cant-tell { --tone: var(--cant-tell); }
  .partial { --tone: var(--partial); }
  .blocked { --tone: var(--blocked); }

  .notice { margin-top: 4mm; padding: 3mm 4mm; background: var(--partial-tint); border-radius: 2mm; overflow-wrap: anywhere; }
  .notice h3 { font-size: 10pt; }
  .whole { margin-top: 8mm; }
  .new-page > .whole:first-child { margin-top: 0; }

  table { width: 100%; border-collapse: collapse; }
  tr { break-inside: avoid; }
  th, td { padding: 1.5mm 3mm 1.5mm 0; text-align: left; vertical-align: top; border-bottom: 0.25mm solid var(--line); overflow-wrap: anywhere; }
  th:last-child, td:last-child { padding-right: 0; }
  thead th { color: var(--muted); font-weight: 400; border-bottom-color: var(--line-strong); }
  tbody th { font-weight: 650; }
  .report :global(.badge) { font-size: 8.5pt; line-height: 1.3; white-space: nowrap; }
  .report :global(.badge svg) { width: 3.2mm; height: 3.2mm; }
  .first :is(th, td) { padding-block: 1.2mm; }
  .first tbody th { width: 53mm; }
  .first .result { width: 39mm; }
  .plan { --tone: var(--action); }
  .plan .whole > p { margin-bottom: 1.5mm; color: var(--muted); }
  .plan .whole > p + .attack { margin-top: 5mm; }
  .next h3 { margin-top: 3mm; }
  .next th, .next td { width: 33%; }
  .policies { table-layout: fixed; }
  .policies thead th:first-child { width: 11mm; }
  .policies thead th:nth-child(2) { width: 30%; }
  .policies thead th:nth-child(3) { width: 21mm; }
  .exclusions { table-layout: fixed; }
  .exclusions th:first-child { width: 12mm; }
  .exclusions thead th:nth-child(2) { width: 48%; }

  .attack { padding-top: 3mm; border-top: 0.8mm solid var(--tone); }
  .title { display: flex; justify-content: space-between; align-items: center; gap: 5mm; }
  .reason { margin-bottom: 1.5mm; }
  .attack dl div, .plain div { display: grid; grid-template-columns: 34mm minmax(0, 1fr); gap: 4mm; padding: 1.1mm 0; border-top: 0.25mm solid var(--line); break-inside: avoid; }
  .attack dt { color: var(--muted); }
  dd { overflow-wrap: anywhere; }
  strong { font-weight: 600; }
  ul { padding-left: 4mm; }

  .sources { padding: 0; list-style: none; columns: 2; column-gap: 8mm; }
  .sources li { margin-bottom: 1.8mm; break-inside: avoid; font-size: 8pt; overflow-wrap: anywhere; }
  .sources strong { display: block; }
  .sources a { color: var(--muted); text-decoration: none; }
  .end { margin-top: 6mm; color: var(--muted); }
</style>

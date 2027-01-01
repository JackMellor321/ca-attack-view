<script lang="ts">
  import { version } from '../../package.json';
  import { countResults, headline, resultKinds, type Assessment } from '../attacks/assess';
  import type { NewPolicyPlan } from '../attacks/new-policies';
  import type { PolicyGrid } from '../attacks/policy-grid';
  import { suggestionSources, type Suggestion } from '../attacks/next-change';
  import type { TrialChange } from '../attacks/trial';
  import type { ExtraFiles } from '../model/extra-files';
  import { describeApps, describeDemand, describeWhere, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy } from '../model/policy';
  import type { AttackResult } from '../model/result';
  import { securityDefaults } from '../rules/attack-rule';
  import type { Sample } from '../samples/samples';
  import { describeAdded } from './extra-content';
  import { exportLimits, policyPlans } from './limits';
  import {
    describeExclusions, describePlan, describeSuggestion, groupPolicies, listExclusions, listSettings, listSources, namePolicies, rolloutAdvice, shortUrl,
  } from './report-content';
  import { effectLabels, resultLabels, resultName } from './result-labels';
  import { describeWork, gridIntro, keyMarks, markLabels } from './grid-content';
  import GridMark from './GridMark.svelte';
  import ExclusionName from './ExclusionName.svelte';
  import PolicyName from './PolicyName.svelte';
  import ResultBadge from './ResultBadge.svelte';
  import './paper.css';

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
    grid: PolicyGrid;
    extras: ExtraFiles;
  }
  let { extras, name, policies, rows, warnings, sample, changes, suggestion, plan, grid }: Props = $props();

  const today = new Date().toLocaleDateString('en-GB', { dateStyle: 'long' });
  const added = $derived(describeAdded(extras, policies));
  const counts = $derived(countResults(rows));
  // Worst first. On screen, a trial keeps the real order.
  const answered = $derived(resultKinds.flatMap((kind) =>
    rows.flatMap(({ attack, result }) => (result?.result === kind ? [{ attack, result }] : []))));
  const failed = $derived(rows.filter(({ status }) => status === 'failed'));
  const exclusions = $derived(listExclusions(policies));
  const sources = $derived(listSources(rows, [
    ...(suggestion ? suggestionSources : []),
    ...(plan?.add.map(({ suggestion: { source } }) => source) ?? []),
    policyPlans.source,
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

<article class={{ paper: true, trial: changes.length }}>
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
      {#if added.length}<div><dt>Extra files</dt><dd>{added.map(({ title }) => title).join(' and ')}</dd></div>{/if}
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

    <section class="flows">
      <h2>Results at a glance</h2>
      <table class="results">
        <thead><tr><th scope="col">Attack</th><th scope="col">Why</th><th scope="col" class="result">Result</th></tr></thead>
        <tbody>
          {#each answered as { attack, result }}
            <tr><th scope="row">{attack.name}</th><td>{result.reason}</td><td><ResultBadge kind={result.result} label={resultName(result)} /></td></tr>
          {/each}
        </tbody>
      </table>
    </section>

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
  </section>

  <section>
    {#each answered as { attack, result }, index}
      <!-- The heading sits with the first attack, so neither can be left behind on a page. -->
      <div class="whole">
        {#if index === 0}<h2>Each attack in detail</h2>{/if}
        <section class="attack {result.result}">
          <div class="title"><h3>{attack.name}</h3><ResultBadge kind={result.result} label={resultName(result)} /></div>
          <p class="reason">{result.reason}</p>
          <dl>
            <div><dt>How it works</dt><dd>{attack.how}</dd></div>
            <div><dt>What it could cost</dt><dd>{attack.impact}</dd></div>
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
    <section class="plan">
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

  <section>
    {#if grid.rows.length && grid.attacks.length}
      <section class="whole">
        <h2>Which policies do the work</h2>
        <p class="lead">{describeWork(grid)} {gridIntro}</p>
        <table class="grid">
          <thead>
            <tr><th scope="col">Policy</th>{#each grid.attacks as { attack }}<th scope="col"><span>{attack.shortName}</span></th>{/each}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">Every policy that’s on</th>{#each grid.attacks as { result }}<td class={result.result}><ResultBadge kind={result.result} label="" /><span class="visually-hidden">{resultLabels[result.result].name}</span></td>{/each}</tr>
            {#each grid.rows as { policy, marks }, index}
              {let on = $derived(policy.state === 'enabled')}
              <tr>
                <th scope="row"><span class="ref">P{index + 1}</span> <PolicyName name={policy.displayName} />{#if !on}<em>{stateLabels[policy.state]}</em>{/if}</th>
                {#each marks as mark}<td><GridMark {mark} {on} /><span class="visually-hidden">{markLabels[mark][on ? 'on' : 'off']}</span></td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
        <ul class="key">
          <li>Top row:</li>
          {#each resultKinds as kind}<li><ResultBadge {kind} label={resultLabels[kind].name} /></li>{/each}
        </ul>
        <ul class="key">
          <li>Each policy:</li>
          {#each keyMarks as mark}<li><GridMark {mark} on />{markLabels[mark].on}</li>{/each}
          <li><GridMark mark="stops" on={false} />Outline: the policy isn’t on, so it’s not protecting anyone</li>
        </ul>
      </section>
    {/if}

    <section class="flows">
      <h2>Policies in this export</h2>
      {#if policies.length}
        <table class="policies">
          <thead><tr><th scope="col">Ref</th><th scope="col">Policy</th><th scope="col">State</th><th scope="col">Applies to</th><th scope="col">Apps or actions</th><th scope="col">What it does</th></tr></thead>
          <tbody>
            {#each policies as policy, index}
              <tr><td>P{index + 1}</td><th scope="row"><PolicyName name={policy.displayName} /></th><td>{stateLabels[policy.state]}</td><td>{describeWho(policy)}{#if describeWhere(policy)}. {describeWhere(policy)}{/if}</td><td>{describeApps(policy)}</td><td>{describeDemand(policy)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>The export contains no policies.</p>{/if}
    </section>

    <section class="flows">
      <h2>Exclusions</h2>
      {#if exclusions.length}
        <p class="lead">Everyone and everything these policies leave out, including any emergency access accounts.</p>
        <table class="exclusions">
          <thead><tr><th scope="col">Ref</th><th scope="col">Left out</th><th scope="col">Policies</th></tr></thead>
          <tbody>
            {#each exclusions as { ref, kind, value, name: known, policies: left }}
              <tr><th scope="row">{ref}</th><td><ExclusionName exclusion={{ kind, value, name: known }} /></td><td>{namePolicies(left, policies)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}<p>None of the policies leaves anyone or anything out.</p>{/if}
    </section>

    <section class="whole">
      <h2>What an export can’t show</h2>
      <dl class="plain">
        {#each exportLimits(inState('enabled') > 0) as { title, text }}<div><dt>{title}</dt><dd>{text}</dd></div>{/each}
      </dl>
    </section>

    <section class="whole">
      <h2>Sources</h2>
      {#if checkedOn}<p class="lead">Microsoft sources last checked on {longDate(checkedOn)}.</p>{/if}
      <ul class="sources">
        {#each sources as { title, url }}<li><strong>{title}</strong> <a href={url}>{shortUrl(url)}</a></li>{/each}
      </ul>
      <p class="end">Made with CA Attack View {version}. Not affiliated with Microsoft or MITRE.</p>
    </section>
  </section>
</article>

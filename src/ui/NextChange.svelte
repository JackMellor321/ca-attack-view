<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { suggestionSources, type Suggestion } from '../attacks/next-change';
  import { describeApps, describeDemand, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy } from '../model/policy';
  import { describeSuggestion } from './report-content';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  interface Props {
    suggestion: Suggestion;
    /** As exported, because the suggestion points to a place in the list. */
    policies: Policy[];
    hasNewPolicies: boolean;
    ontry: (index: number) => void;
  }
  let { suggestion, policies, hasNewPolicies, ontry }: Props = $props();
  const policy = $derived(suggestion.kind === 'turn-on' ? policies[suggestion.index] : undefined);
</script>

<section class="panel" aria-labelledby="next-title">
  <h2 id="next-title">Best next change</h2>
  <p class="lead">{describeSuggestion(suggestion, policies, hasNewPolicies)}</p>

  {#if suggestion.kind === 'turn-on' && policy}
    {let { index, stopped, partly, checks } = $derived(suggestion)}
    <div class="columns">
      <div>
        <h3>What would change</h3>
        <ul class="moves">
          {#each [...stopped, ...partly] as { attack, from, to }}
            <li>
              <span class="attack">{attack.name}</span>
              <span class="move">
                <span class="visually-hidden">Really</span><ResultBadge kind={from.result} label={resultName(from)} />
                <ArrowRight size={16} aria-hidden="true" />
                <span class="visually-hidden">, but if the policy were on</span><ResultBadge kind={to.result} label={resultName(to)} />
              </span>
            </li>
          {/each}
        </ul>
        <dl>
          <div><dt>State now</dt><dd>{stateLabels[policy.state]}</dd></div>
          <div><dt>Applies to</dt><dd>{describeWho(policy)}</dd></div>
          <div><dt>Apps or actions</dt><dd>{describeApps(policy)}</dd></div>
          <div><dt>What it does</dt><dd>{describeDemand(policy)}</dd></div>
        </dl>
      </div>
      <div>
        <h3>Before turning it on</h3>
        <ul class="checks">{#each checks as check}<li>{check}</li>{/each}</ul>
        <p class="sources">
          Microsoft Learn:
          {#each suggestionSources as { title, url }, place}{place ? ', ' : ' '}<a href={url} target="_blank" rel="noopener noreferrer">{title}</a>{/each}
        </p>
      </div>
    </div>
    <div class="try">
      <button type="button" class="button primary" onclick={() => ontry(index)}>Try it in this report</button>
      <p class="muted">This doesn’t touch your tenant.</p>
    </div>
  {/if}
</section>

<style>
  section { display: grid; gap: 1rem; margin-top: 1.5rem; padding: 2rem; }
  .lead { overflow-wrap: anywhere; font-size: 1.0625rem; }
  h3 { margin-bottom: 0.5rem; }
  .columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem 3rem; }
  .moves { display: grid; padding: 0; list-style: none; }
  .moves li { display: grid; gap: 0.3rem; padding: 0.7rem 0; border-top: 1px solid var(--line); }
  .attack { font-weight: 600; }
  .move { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.6rem; }
  dl { padding-top: 0.7rem; border-top: 1px solid var(--line); }
  dl div { display: grid; grid-template-columns: 8.5rem minmax(0, 1fr); gap: 0.5rem; }
  dt { color: var(--muted); }
  dd { overflow-wrap: anywhere; }
  .checks { display: grid; gap: 0.5rem; padding-left: 1.2rem; }
  .sources { margin-top: 1rem; color: var(--muted); font-size: 0.9375rem; }
  .try { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }

  @media screen and (max-width: 52rem) {
    section { padding: 1.25rem 1rem; }
    .columns { grid-template-columns: minmax(0, 1fr); }
  }
</style>

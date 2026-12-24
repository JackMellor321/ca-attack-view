<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { newPoliciesChecked, type NewPolicyPlan } from '../attacks/new-policies';
  import type { Policy } from '../model/policy';
  import { describePlan, listSettings, rolloutAdvice } from './report-content';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  let { plan, policies }: { plan: NewPolicyPlan; policies: Policy[] } = $props();
  const checkedOn = new Date(`${newPoliciesChecked}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
</script>

<section id="new-policies" aria-labelledby="new-title">
  <h2 id="new-title">New policies to consider</h2>
  <div class="intro">
    {#each describePlan(plan, policies) as line}<p>{line}</p>{/each}
  </div>
  <ol class="panel">
    {#each plan.add as { suggestion, moves }, index}
      <li>
        <div class="text">
          <h3><span class="number">{index + 1}.</span> {suggestion.name}</h3>
          <ul class="moves">
            {#each moves as { attack, from, to }}
              <li>
                <span>{attack.name}</span>
                <span class="move">
                  <span class="visually-hidden">from</span><ResultBadge kind={from.result} label={resultName(from)} />
                  <ArrowRight size={16} aria-hidden="true" />
                  <span class="visually-hidden">to</span><ResultBadge kind={to.result} label={resultName(to)} />
                </span>
              </li>
            {/each}
          </ul>
        </div>
        <details>
          <summary>How to set it up<span class="visually-hidden">: {suggestion.name}</span></summary>
          <dl>{#each listSettings(suggestion) as [term, value]}<div><dt>{term}</dt><dd>{value}</dd></div>{/each}</dl>
          <p class="muted">Microsoft Learn: <a href={suggestion.source.url} target="_blank" rel="noopener noreferrer">{suggestion.source.title}</a>, checked on {checkedOn}.</p>
        </details>
      </li>
    {/each}
  </ol>
  <p class="muted advice">{rolloutAdvice}</p>
</section>

<style>
  #new-policies { margin-top: 3.5rem; }
  .intro { display: grid; gap: 0.5rem; margin: 0.6rem 0 1rem; color: var(--muted); }
  .intro p, dd { overflow-wrap: anywhere; }
  ol, .moves { padding: 0; list-style: none; }
  ol > li { padding: 1.25rem 1.5rem; border-top: 1px solid var(--line); }
  ol > li:first-child { border-top: 0; }
  .text { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 0.75rem 2rem; }
  h3 { font-size: 1.0625rem; }
  .number { color: var(--muted); }
  .moves { display: grid; gap: 0.9rem; }
  .moves li { display: grid; gap: 0.3rem; }
  .move { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.6rem; }
  details { margin-top: 0.75rem; }
  summary { width: fit-content; padding: 0.35rem 0; color: var(--action); font-weight: 600; cursor: pointer; }
  dl { margin: 0.5rem 0 0.75rem; }
  dl div { display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: 0.5rem; padding: 0.35rem 0; border-top: 1px solid var(--line); }
  dt { color: var(--muted); }
  .advice { margin-top: 1rem; }

  @media screen and (max-width: 52rem) {
    ol > li { padding: 1rem; }
    .text { grid-template-columns: minmax(0, 1fr); }
    dl div { grid-template-columns: 7.5rem minmax(0, 1fr); }
  }
</style>

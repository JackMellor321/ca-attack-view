<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { newPoliciesChecked, type NewPolicyPlan } from '../attacks/new-policies';
  import { affectsSync, isObjectId, needsEmergencyGroup, unknownTenant } from '../attacks/policy-setup';
  import type { Policy } from '../model/policy';
  import PolicySetup from './PolicySetup.svelte';
  import { describePlan, rolloutAdvice } from './report-content';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  let { plan, policies }: { plan: NewPolicyPlan; policies: Policy[] } = $props();
  const tenant = $state({ ...unknownTenant });
  const badId = $derived(tenant.emergencyGroup.trim() !== '' && !isObjectId(tenant.emergencyGroup));
  const asksGroup = $derived(plan.add.some(({ suggestion }) => needsEmergencyGroup(suggestion)));
  const asksSync = $derived(plan.add.some(({ suggestion }) => affectsSync(suggestion)));
  const checkedOn = new Date(`${newPoliciesChecked}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
</script>

<section id="new-policies" aria-labelledby="new-title">
  <h2 id="new-title">New policies to consider</h2>
  <div class="intro">
    {#each describePlan(plan, policies) as line}<p>{line}</p>{/each}
  </div>
  {#if asksGroup}
    <div class="panel tenant screen-only">
      <h3>Fill in your details once</h3>
      <p class="muted">They go into every policy below that you copy or download. They stay in this page, and nothing is sent or saved.</p>
      <label for="emergency-group">Object ID of your emergency access group</label>
      <input id="emergency-group" type="text" spellcheck="false" autocomplete="off" placeholder="00000000-0000-0000-0000-000000000000"
        aria-describedby="group-help" aria-invalid={badId} bind:value={tenant.emergencyGroup} />
      <p id="group-help" class="muted" role="status">
        {#if badId}<strong>That isn’t an object ID, so it hasn’t been used.</strong>{/if}
        In Entra, open the group and copy its Object ID. If you don’t have a group, create a security group and add your emergency access accounts to it.
      </p>
      {#if asksSync}
        <label class="tick"><input type="checkbox" bind:checked={tenant.syncsFromAd} /> We sync from on-premises AD, so leave the sync account out where Microsoft says to</label>
      {/if}
    </div>
  {/if}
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
          <PolicySetup {suggestion} {tenant} />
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
  .intro p { overflow-wrap: anywhere; }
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
  .tenant { display: grid; gap: 0.5rem; margin-bottom: 1rem; padding: 1.25rem 1.5rem; }
  label { margin-top: 0.4rem; font-weight: 600; }
  input[type='text'] { width: 100%; max-width: 27rem; min-height: 2.75rem; padding: 0.5rem 0.75rem; border: 1px solid var(--line-strong); border-radius: var(--radius-small); background: var(--surface); color: inherit; font-family: var(--mono); font-size: 0.875rem; }
  input[aria-invalid='true'] { border-color: var(--gets-through); }
  #group-help strong { display: block; color: var(--text); }
  .tick { display: flex; gap: 0.6rem; align-items: baseline; font-weight: 400; }
  .advice { margin-top: 1rem; }

  @media screen and (max-width: 52rem) {
    ol > li { padding: 1rem; }
    .text { grid-template-columns: minmax(0, 1fr); }
    .tenant { padding: 1rem; }
  }
</style>

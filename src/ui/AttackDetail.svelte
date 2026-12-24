<script module lang="ts">
  /** Offers to try a policy that isn't on. Null when there's nothing to offer. */
  export type TrialFor = (policyName: string) => { on: boolean; toggle: () => void } | null;
</script>

<script lang="ts">
  import Lightbulb from '@lucide/svelte/icons/lightbulb';
  import type { Attack } from '../attacks/catalogue';
  import type { AttackResult } from '../model/result';
  import DetectionQuery from './DetectionQuery.svelte';
  import { effectLabels, exclusionLabels, groupExclusions } from './result-labels';
  import StateBadge from './StateBadge.svelte';

  let { attack, result, trialFor }: { attack: Attack; result: AttackResult; trialFor?: TrialFor } = $props();

  const checkedOn = $derived(
    new Date(`${result.lastChecked}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' }),
  );
</script>

<div class="detail">
  <div class="main">
    <section>
      <h3>How the attack works</h3>
      <p>{attack.how}</p>
    </section>
    <section class="fix">
      <Lightbulb size={20} aria-hidden="true" />
      <div>
        <h3>What to do</h3>
        <p>{result.fix}</p>
      </div>
    </section>
    {#if result.cannotVerify.length}
      <section>
        <h3>What the export can’t show</h3>
        <ul class="bullets">
          {#each result.cannotVerify as item}<li>{item}</li>{/each}
        </ul>
      </section>
    {/if}
  </div>

  <div class="side">
    <section>
      <h3>Policies involved</h3>
      {#if result.policies.length}
        <ul>
          {#each result.policies as policy}
            {let trial = $derived(trialFor?.(policy.name))}
            <li>
              <span class="name">{policy.name}</span>
              <span class="note">
                <StateBadge label={effectLabels[policy.effect]} on={policy.effect === 'blocks' || policy.effect === 'requires-control'} />
              </span>
              {#if trial}
                <button type="button" class="try screen-only" onclick={trial.toggle} aria-label="{trial.on ? 'Undo this change' : 'Try turning it on'}: {policy.name}">
                  {trial.on ? 'Undo this change' : 'Try turning it on'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p>No policy in the export deals with this attack.</p>
      {/if}
    </section>
    <section>
      <h3>Exclusions</h3>
      {#if result.exclusions.length}
        <ul>
          {#each groupExclusions(result.exclusions) as exclusion}
            <li>
              <span class="name">
                {exclusionLabels[exclusion.kind]}
                {#if exclusion.kind === 'guest'}{exclusion.value}{:else}<span class="code">{exclusion.value}</span>{/if}
              </span>
              <span class="note">Left out of {exclusion.policies.join(', ')}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p>None in the policies involved.</p>
      {/if}
    </section>
    <section>
      <h3>Sources</h3>
      <ul class="links">
        {#each result.sources as source}
          <li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>, Microsoft Learn</li>
        {/each}
        {#each attack.techniques as technique}
          <li>
            <a href="https://attack.mitre.org/techniques/{technique.id.replace('.', '/')}/" target="_blank" rel="noopener noreferrer">{technique.id} {technique.name}</a>, MITRE ATT&amp;CK
          </li>
        {/each}
      </ul>
      <p class="note checked">Microsoft sources last checked on {checkedOn}.</p>
    </section>
  </div>

  <div class="wide screen-only"><DetectionQuery detection={attack.detection} attackName={attack.name} /></div>
</div>

<style>
  .detail {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 1.75rem 3rem;
    padding: 1.75rem 1.5rem 2rem 4.75rem;
    background: var(--sunken);
    border-top: 1px solid var(--line);
  }
  .main, .side { display: grid; gap: 1.5rem; align-content: start; min-width: 0; }
  .wide { grid-column: 1 / -1; min-width: 0; }
  h3 { margin-bottom: 0.3rem; }
  ul { padding: 0; list-style: none; display: grid; gap: 0.75rem; }
  .bullets { padding-left: 1.1rem; list-style: disc; gap: 0.35rem; }
  .links { gap: 0.35rem; }
  .fix { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.75rem; padding: 1rem 1.1rem; background: var(--action-tint); border-radius: var(--radius-small); }
  .fix > :global(svg) { color: var(--action); margin-top: 0.1rem; }
  .name { display: block; overflow-wrap: anywhere; }
  .note { color: var(--muted); font-size: 0.9375rem; overflow-wrap: anywhere; }
  @media print { section { break-inside: avoid; } }
  .try { display: block; min-height: 2.25rem; margin-top: 0.35rem; padding: 0 0.8rem; border: 1px solid var(--line-strong); border-radius: var(--radius-small); background: var(--surface); font-size: 0.9375rem; font-weight: 600; }
  .try:hover { border-color: var(--action); color: var(--action); }
  .checked { margin-top: 0.6rem; }

  @media screen and (max-width: 52rem) {
    .detail { grid-template-columns: minmax(0, 1fr); padding: 1.25rem 1rem 1.5rem; }
  }
</style>

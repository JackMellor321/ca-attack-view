<script module lang="ts">
  /** Offers to try a policy that isn't on. Null when there's nothing to offer. */
  export type TrialFor = (policyName: string) => { on: boolean; toggle: () => void } | null;
</script>

<script lang="ts">
  import Lightbulb from '@lucide/svelte/icons/lightbulb';
  import type { Attack } from '../attacks/catalogue';
  import type { AttackResult } from '../model/result';
  import AttackDiagram from './AttackDiagram.svelte';
  import DetectionQuery from './DetectionQuery.svelte';
  import { awaitsLocations } from './extra-content';
  import { techniqueUrl } from './report-content';
  import ExclusionName from './ExclusionName.svelte';
  import { effectLabels, groupExclusions } from './result-labels';
  import StateBadge from './StateBadge.svelte';
  import Tabs from './Tabs.svelte';

  let { attack, result, trialFor, onaddlocations }: { attack: Attack; result: AttackResult; trialFor?: TrialFor; onaddlocations?: () => void } = $props();

  type Tab = 'overview' | 'fix' | 'logs';
  const tabs: { id: Tab; title: string }[] = [
    { id: 'overview', title: 'Overview' },
    { id: 'fix', title: 'How to fix it' },
    { id: 'logs', title: 'Find it in your logs' },
  ];
  let current = $state<Tab>('overview');
  let tabList = $state<Tabs<Tab>>();

  const addLocations = $derived(awaitsLocations(result) ? onaddlocations : undefined);
  const checkedOn = $derived(
    new Date(`${result.lastChecked}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' }),
  );
</script>

{#snippet locationsButton()}
  {#if addLocations}<button type="button" class="try" onclick={addLocations}>Add your named locations</button>{/if}
{/snippet}

<div class="detail">
  <Tabs bind:this={tabList} bind:current name={attack.id} label={attack.name} {tabs}>
    {#snippet panel(id)}
      {#if id === 'overview'}
        <div class="columns">
          <section class="wide">
            <h3>How the attack works</h3>
            <p>{attack.how}</p>
          </section>
          <div class="wide"><AttackDiagram steps={attack.steps} {result} /></div>
          <div class="column">
            <section>
              <h3>What it could cost</h3>
              <p>{attack.impact}</p>
            </section>
            {#if result.result === 'cant-tell'}
              <section>
                <h3>Why there’s no answer</h3>
                <p>{result.reason}</p>
                <button type="button" class="try" onclick={() => tabList?.show('fix')}>See what’s missing</button>
                {@render locationsButton()}
              </section>
            {/if}
          <section>
            <h3>Exclusions</h3>
            {#if result.exclusions.length}
              <ul>
                {#each groupExclusions(result.exclusions) as exclusion}
                  <li>
                    <span class="name">
                      <ExclusionName {exclusion} />
                    </span>
                    <span class="note">Left out of {exclusion.policies.join(', ')}</span>
                  </li>
                {/each}
              </ul>
            {:else}
              <p>None in the policies involved.</p>
            {/if}
          </section>
          </div>
          <div class="column">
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
                      <button type="button" class="try" onclick={trial.toggle} aria-label="{trial.on ? 'Undo this change' : 'Try turning it on'}: {policy.name}">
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
          </div>
        </div>
      {:else if id === 'fix'}
        <div class="columns">
          <div class="column">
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
              {@render locationsButton()}
            </section>
          {/if}
          </div>
          <div class="column">
          <section>
            <h3>Sources</h3>
            <ul class="links">
              {#each result.sources as source}
                <li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>, Microsoft Learn</li>
              {/each}
              {#each attack.techniques as technique}
                <li>
                  <a href={techniqueUrl(technique.id)} target="_blank" rel="noopener noreferrer">{technique.id} {technique.name}</a>, MITRE ATT&amp;CK
                </li>
              {/each}
            </ul>
            <p class="note checked">Microsoft sources last checked on {checkedOn}.</p>
          </section>
          </div>
        </div>
      {:else}
        <div class="logs">
          <DetectionQuery detection={attack.detection} name={attack.name} />
          <DetectionQuery detection={attack.policyCheck} name="policies and {attack.name}" title="Did your policies apply?">
            <p class="reading">
              Compare it with the policies in the Overview. “Not applied” is normal for a policy aimed at something else, and “DidNotMatch” shows which conditions ruled it out. “User” can mean the person was excluded. One sign-in can be logged more than once.
            </p>
          </DetectionQuery>
        </div>
      {/if}
    {/snippet}
  </Tabs>
</div>

<style>
  .detail { padding: 0.75rem 1.5rem 2rem 4.75rem; background: var(--sunken); border-top: 1px solid var(--line); }
  .columns { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1.5rem 3rem; padding-top: 1.5rem; }
  .column { display: grid; gap: 1.5rem; align-content: start; min-width: 0; }
  .wide { grid-column: 1 / -1; min-width: 0; }
  .logs { display: grid; gap: 2.5rem; padding-top: 1.5rem; }
  .reading { margin-top: 0.5rem; }
  h3 { margin-bottom: 0.3rem; }
  ul { padding: 0; list-style: none; display: grid; gap: 0.75rem; }
  .bullets { padding-left: 1.1rem; list-style: disc; gap: 0.35rem; }
  .links { gap: 0.35rem; }
  .fix { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.75rem; padding: 1rem 1.1rem; background: var(--action-tint); border-radius: var(--radius-small); }
  .fix > :global(svg) { color: var(--action); margin-top: 0.1rem; }
  .name { display: block; overflow-wrap: anywhere; }
  .note { color: var(--muted); font-size: 0.9375rem; overflow-wrap: anywhere; }
  .try { display: block; min-height: 2.25rem; margin-top: 0.35rem; padding: 0 0.8rem; color: var(--action); border: 1px solid var(--action); border-radius: var(--radius-small); background: var(--surface); font-size: 0.9375rem; font-weight: 600; }
  .try:hover { border-color: var(--action); color: var(--action); }
  .checked { margin-top: 0.6rem; }

  @media screen and (max-width: 52rem) {
    .detail { padding: 0.25rem 1rem 1.5rem; }
    .columns { grid-template-columns: minmax(0, 1fr); }
  }
</style>

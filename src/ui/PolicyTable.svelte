<script lang="ts">
  import { describeApps, describeDemand, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy, PolicyState } from '../model/policy';
  import StateBadge from './StateBadge.svelte';

  interface Props {
    /** As shown, with any trial applied. */
    policies: Policy[];
    /** As exported, in the same order. */
    real: Policy[];
    ontry: (index: number, state: PolicyState) => void;
  }
  let { policies, real, ontry }: Props = $props();
  const states = Object.entries(stateLabels) as [PolicyState, string][];
</script>

<div class="panel frame">
  <table>
    <thead>
      <tr><th scope="col">Policy</th><th scope="col">State</th><th scope="col">Applies to</th><th scope="col">Apps or actions</th><th scope="col">What it does</th></tr>
    </thead>
    <tbody>
      {#each policies as policy, index}
        {let exported = $derived(real[index]!.state)}
        <tr class={{ inactive: policy.state !== 'enabled' }}>
          <th scope="row">{policy.displayName}</th>
          <td data-label="State">
            <div>
              <span class="print-only"><StateBadge label={stateLabels[policy.state]} on={policy.state === 'enabled'} /></span>
              <select
                class={['screen-only', { on: policy.state === 'enabled' }]}
                aria-label="State of {policy.displayName}"
                value={policy.state}
                onchange={(event) => ontry(index, event.currentTarget.value as PolicyState)}
              >
                {#each states as [state, label]}<option value={state}>{label}</option>{/each}
              </select>
              {#if policy.state !== exported}<span class="really">Really: {stateLabels[exported]}</span>{/if}
            </div>
          </td>
          <td data-label="Applies to">{describeWho(policy)}</td>
          <td data-label="Apps or actions">{describeApps(policy)}</td>
          <td data-label="What it does">{describeDemand(policy)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .frame { overflow: hidden; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; }
  th, td { padding: 0.8rem 1rem; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  th:first-child { padding-left: 1.5rem; }
  thead { background: var(--sunken); }
  thead th { padding-block: 0.65rem; color: var(--muted); font-size: 0.875rem; font-weight: 600; white-space: nowrap; }
  thead th:first-child { width: 32%; }
  thead th:nth-child(2) { width: 10.5rem; }
  tbody tr { border-top: 1px solid var(--line); break-inside: avoid; }
  tbody th { font-weight: 600; }
  select { width: 100%; max-width: 9.5rem; min-height: 2.25rem; padding: 0 0.5rem; border: 1px solid var(--line-strong); border-radius: var(--radius-small); background: var(--surface); color: var(--text); font: inherit; }
  select.on { border-color: var(--blocked); }
  .really { display: block; margin-top: 0.3rem; color: var(--muted); font-size: 0.875rem; }
  .print-only { display: none; }
  @media print { .print-only { display: inline; } }
  .inactive td, .inactive th { color: var(--muted); }

  @media screen and (max-width: 52rem) {
    table, tbody, tr, th, td { display: block; }
    thead { display: none; }
    tbody tr { padding: 1rem; }
    tbody tr:first-child { border-top: 0; }
    tbody th, tbody th:first-child, td { padding: 0; }
    tbody th { margin-bottom: 0.35rem; }
    td { display: grid; grid-template-columns: 8rem 1fr; gap: 0.5rem; }
    select { min-height: 2.75rem; }
    td::before { content: attr(data-label); color: var(--muted); }
  }
</style>

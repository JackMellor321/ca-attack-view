<script lang="ts">
  import { describeApps, describeDemand, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy } from '../model/policy';
  import StateBadge from './StateBadge.svelte';

  let { policies }: { policies: Policy[] } = $props();
</script>

<div class="panel frame">
  <table>
    <thead>
      <tr><th scope="col">Policy</th><th scope="col">State</th><th scope="col">Applies to</th><th scope="col">Apps or actions</th><th scope="col">What it does</th></tr>
    </thead>
    <tbody>
      {#each policies as policy}
        <tr class={{ inactive: policy.state !== 'enabled' }}>
          <th scope="row">{policy.displayName}</th>
          <td data-label="State"><StateBadge label={stateLabels[policy.state]} on={policy.state === 'enabled'} /></td>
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
  thead th:nth-child(2) { width: 8.5rem; }
  tbody tr { border-top: 1px solid var(--line); break-inside: avoid; }
  tbody th { font-weight: 600; }
  .inactive td, .inactive th { color: var(--muted); }

  @media screen and (max-width: 52rem) {
    table, tbody, tr, th, td { display: block; }
    thead { display: none; }
    tbody tr { padding: 1rem; }
    tbody tr:first-child { border-top: 0; }
    tbody th, tbody th:first-child, td { padding: 0; }
    tbody th { margin-bottom: 0.35rem; }
    td { display: grid; grid-template-columns: 8rem 1fr; gap: 0.5rem; }
    td::before { content: attr(data-label); color: var(--muted); }
  }
</style>

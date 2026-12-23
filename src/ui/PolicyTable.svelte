<script lang="ts">
  import { describeApps, describeDemand, describeWho, stateLabels } from '../model/describe-policy';
  import type { Policy } from '../model/policy';

  let { policies }: { policies: Policy[] } = $props();
</script>

<table>
  <thead>
    <tr><th scope="col">Policy</th><th scope="col">State</th><th scope="col">Applies to</th><th scope="col">Apps or actions</th><th scope="col">What it does</th></tr>
  </thead>
  <tbody>
    {#each policies as policy}
      <tr class={{ inactive: policy.state !== 'enabled' }}>
        <th scope="row">{policy.displayName}</th>
        <td data-label="State">{stateLabels[policy.state]}</td>
        <td data-label="Applies to">{describeWho(policy)}</td>
        <td data-label="Apps or actions">{describeApps(policy)}</td>
        <td data-label="What it does">{describeDemand(policy)}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table { width: 100%; table-layout: fixed; border-collapse: collapse; background: var(--surface); border: 1px solid var(--line); }
  th, td { padding: 0.75rem 1rem; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  thead th { color: var(--muted); font-size: 0.9375rem; font-weight: 600; white-space: nowrap; }
  tbody tr { border-top: 1px solid var(--line); }
  tbody th { font-weight: 600; }
  thead th:first-child { width: 32%; }
  thead th:nth-child(2) { width: 8rem; }
  .inactive td, .inactive th { color: var(--muted); }

  @media (max-width: 52rem) {
    table, tbody, tr, th, td { display: block; }
    thead { display: none; }
    tbody tr { padding: 0.9rem 1rem; }
    tbody tr:first-child { border-top: 0; }
    tbody th, td { padding: 0; }
    td { display: grid; grid-template-columns: 8.5rem 1fr; gap: 0.5rem; }
    td::before { content: attr(data-label); color: var(--muted); }
  }
</style>

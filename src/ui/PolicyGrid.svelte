<script lang="ts">
  import { resultKinds } from '../attacks/assess';
  import type { PolicyGrid } from '../attacks/policy-grid';
  import { stateLabels } from '../model/describe-policy';
  import { describeWork, gridIntro, keyMarks, listMarks, markLabels } from './grid-content';
  import GridMark from './GridMark.svelte';
  import { attackIcon, resultIcons } from './icons';
  import { resultLabels } from './result-labels';
  import StateBadge from './StateBadge.svelte';

  /** Every policy against every attack. Narrow screens get a list, because thirteen columns don't fit. */
  let { grid, onopen }: { grid: PolicyGrid; onopen: (attackId: string) => void } = $props();
</script>

<p class="intro">{describeWork(grid)}</p>
<p class="muted">{gridIntro}</p>

<ul class="key" aria-label="What the marks mean">
  {#each keyMarks as mark}<li><GridMark {mark} on />{markLabels[mark].on}</li>{/each}
  <li><GridMark mark="stops" on={false} />Outline: the policy isn’t on, so it’s not protecting anyone</li>
</ul>

<div class="panel wide">
  <table>
    <thead>
      <tr>
        <th scope="col">Policy</th>
        {#each grid.attacks as { attack }}
          {let Icon = $derived(attackIcon(attack.id))}
          <th scope="col">
            <button type="button" onclick={() => onopen(attack.id)} title={attack.name} aria-label="{attack.name}, open details">
              <Icon size={18} aria-hidden="true" />{attack.shortName}
            </button>
          </th>
        {/each}
      </tr>
      <tr class="together">
        <th scope="row">Every policy that’s on</th>
        {#each grid.attacks as { result }}
          {let Icon = $derived(resultIcons[result.result])}
          <td class={result.result}><Icon size={18} aria-hidden="true" /><span>{resultLabels[result.result].name}</span></td>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each grid.rows as { policy, marks }}
        {let on = $derived(policy.state === 'enabled')}
        <tr>
          <th scope="row"><span class="name">{policy.displayName}</span><span class="state"><StateBadge label={stateLabels[policy.state]} {on} /></span></th>
          {#each marks as mark}
            {let label = $derived(markLabels[mark][on ? 'on' : 'off'])}
            <td title={label}><GridMark {mark} {on} /><span class="visually-hidden">{label}</span></td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<div class="panel narrow">
  <ul>
    <li>
      <h3>Every policy that’s on</h3>
      {#each resultKinds as kind}
        {let Icon = $derived(resultIcons[kind])}
        {let found = $derived(grid.attacks.filter(({ result }) => result.result === kind))}
        {#if found.length}
          <p class={kind}><Icon size={18} aria-hidden="true" /><span><strong>{resultLabels[kind].name}:</strong> <span class="attacks">{found.map(({ attack }) => attack.name).join(', ')}</span></span></p>
        {/if}
      {/each}
    </li>
    {#each grid.rows as row}
      {let on = $derived(row.policy.state === 'enabled')}
      <li>
        <h3>{row.policy.displayName}</h3>
        <span class="state"><StateBadge label={stateLabels[row.policy.state]} {on} /></span>
        {#each listMarks(row, grid) as { mark, label, attacks }}
          <p><GridMark {mark} {on} /><span><strong>{label}:</strong> <span class="attacks">{attacks.join(', ')}</span></span></p>
        {:else}
          <p class="attacks">{on ? 'Doesn’t help' : 'Wouldn’t help'} with any of these attacks.</p>
        {/each}
      </li>
    {/each}
  </ul>
</div>

<style>
  .intro { margin-bottom: 0.35rem; overflow-wrap: anywhere; }
  .key { display: flex; flex-wrap: wrap; gap: 0.5rem 1.75rem; margin: 1.25rem 0 1rem; padding: 0; list-style: none; font-size: 0.9375rem; }
  .key li { display: flex; align-items: center; gap: 0.6rem; }
  .key :global(.mark) { flex: none; height: 1.5rem; }

  .wide { overflow: hidden; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; }
  th, td { padding: 0.7rem 0.15rem; text-align: center; vertical-align: middle; }
  th:first-child { width: 15.5rem; padding-inline: 1.5rem 1rem; text-align: left; font-weight: 600; overflow-wrap: anywhere; }
  thead th { vertical-align: bottom; background: var(--sunken); color: var(--muted); font-size: 0.8125rem; font-weight: 600; line-height: 1.3; }
  thead th:first-child { font-size: 0.875rem; }
  thead button { display: grid; grid-template-rows: auto 2lh; justify-items: center; gap: 0.4rem; width: 100%; padding: 0.2rem 0; border: 0; border-radius: var(--radius-small); background: none; }
  thead button:hover { color: var(--action); text-decoration: underline; text-underline-offset: 0.2em; }
  .together th { vertical-align: middle; background: var(--surface); color: var(--text); font-size: 1rem; }
  .together td { color: var(--tone); background: var(--tint); font-size: 0.8125rem; font-weight: 650; line-height: 1.25; border-inline: 1px solid var(--surface); }
  .together td span { display: block; }
  .together td > :global(svg) { display: block; margin: 0 auto 0.2rem; }
  tr + tr, tbody tr { border-top: 1px solid var(--line); }
  tbody tr:hover { background: var(--sunken); }
  tbody td { border-left: 1px solid var(--line); }
  .name { display: block; line-height: 1.4; }
  .state { color: var(--muted); font-size: 0.875rem; font-weight: 400; }

  .gets-through { --tone: var(--gets-through); --tint: var(--gets-through-tint); }
  .partial { --tone: var(--partial); --tint: var(--partial-tint); }
  .cant-tell { --tone: var(--cant-tell); --tint: var(--cant-tell-tint); }
  .blocked { --tone: var(--blocked); --tint: var(--blocked-tint); }

  .narrow { display: none; }
  .narrow ul { padding: 0; list-style: none; }
  .narrow li { padding: 1rem; overflow-wrap: anywhere; }
  .narrow li + li { border-top: 1px solid var(--line); }
  .narrow p { display: grid; grid-template-columns: 1.125rem minmax(0, 1fr); gap: 0.6rem; margin-top: 0.6rem; font-size: 0.9375rem; line-height: 1.45; }
  .narrow p.attacks { display: block; }
  .narrow p > :global(svg) { margin-top: 0.1rem; color: var(--tone); }
  .narrow strong { font-weight: 650; }
  .attacks { color: var(--muted); }

  @media (max-width: 75rem) { .wide { display: none; } .narrow { display: block; } }
</style>

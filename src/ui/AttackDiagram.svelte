<script lang="ts">
  import type { AttackSteps, Step } from '../attacks/steps';
  import type { AttackResult } from '../model/result';
  import { stepIcons } from './icons';
  import Path from './Path.svelte';
  import { resultName } from './result-labels';

  /** The attack step by step, with the wall of policies where Conditional Access can step in. */
  let { steps, result }: { steps: AttackSteps; result: AttackResult } = $props();
</script>

{#snippet step({ icon, who, what, hostile }: Step, last = false)}
  {let Icon = $derived(stepIcons[icon])}
  <li class={{ last, stopped: last && result.result === 'blocked' }}>
    <span class={['icon', { hostile }]}><Icon size={22} aria-hidden="true" /></span>
    <span class="text"><strong>{who}</strong> <span class="what">{what}</span></span>
  </li>
{/snippet}

<div class="frame">
  <ol>
    {#each steps.before as item}{@render step(item)}{/each}
    <li class="check {result.result}">
      <span class="wall"><Path kind={result.result} /></span>
      <span class="text">
        <strong>Conditional Access</strong>
        <span class="result">{resultName(result)}</span>
        <span class="what">{steps.check}</span>
      </span>
    </li>
    {@render step(steps.after, true)}
  </ol>
</div>

<style>
  .frame { container-type: inline-size; }
  ol { --icon: 3rem; --band: 5.5rem; display: flex; margin: 0; padding: 0; list-style: none; }
  li { position: relative; flex: 1 1 0; min-width: 0; display: grid; grid-template-rows: var(--band) auto; justify-items: center; align-items: center; }
  .icon { display: grid; place-content: center; width: var(--icon); height: var(--icon); border: 1px solid var(--line-strong); border-radius: 50%; background: var(--surface); }
  .hostile { border-color: var(--wall); background: var(--wall); color: var(--surface); }
  .text { align-self: start; max-width: 13rem; padding-inline: 0.5rem; font-size: 0.9375rem; line-height: 1.4; text-align: center; text-wrap: balance; }
  strong { display: block; font-weight: 650; }
  .what { display: block; color: var(--muted); }

  /* Joins a step to the next one. The wall draws its own line. */
  li:not(.last, .check)::after {
    content: '';
    position: absolute;
    top: calc(var(--band) / 2 - 1px);
    left: calc(50% + var(--icon) / 2 + 6px);
    width: calc(100% - var(--icon) - 12px);
    height: 2px;
    background: var(--line-strong);
  }
  li:has(+ .check)::after { display: none; }
  .wall { position: absolute; top: 0.4rem; height: calc(var(--band) - 0.8rem); inset-inline: calc(-50% + var(--icon) / 2 + 6px); display: grid; }
  .check .text { grid-row: 2; }
  .result { display: block; font-weight: 650; }
  .gets-through .result { color: var(--gets-through); }
  .partial .result { color: var(--partial); }
  .cant-tell .result { color: var(--cant-tell); }
  .blocked .result { color: var(--blocked); }
  .stopped { opacity: 0.55; }

  /* Too narrow to sit side by side, so it runs downwards. */
  @container (max-width: 50rem) {
    ol { --icon: 2.75rem; --column: 5rem; display: grid; }
    li { grid-template: auto / var(--column) minmax(0, 1fr); column-gap: 0.75rem; min-height: 5rem; align-items: center; }
    .text { grid-area: 1 / 2; place-self: center start; max-width: none; padding: 0.5rem 0; text-align: left; text-wrap: pretty; }
    .icon { grid-area: 1 / 1; }
    li:not(.last, .check)::after { top: calc(50% + var(--icon) / 2 + 4px); left: calc(var(--column) / 2 - 1px); width: 2px; height: calc(100% - var(--icon) - 8px); }
    .check { min-height: 7rem; }
    /* The same drawing on its side. */
    .check .text { grid-row: 1; }
    .wall { position: static; grid-area: 1 / 1; width: 7rem; height: var(--column); margin-inline: calc((var(--column) - 7rem) / 2); rotate: 90deg; }
  }
</style>

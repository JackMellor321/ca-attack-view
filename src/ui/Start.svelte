<script lang="ts">
  import { resultKinds } from '../attacks/assess';
  import { attacks, type Attack } from '../attacks/catalogue';
  import { samples, type Sample } from '../samples/samples';
  import ExportInput from './ExportInput.svelte';
  import { attackIcon } from './icons';
  import Path from './Path.svelte';
  import { resultLabels } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  interface Props {
    error: string | null;
    /** Set when a link named one. */
    attack?: Attack | null;
    countReports: boolean;
    onsample: (id: Sample['id']) => void;
    ontext: (text: string, name: string) => void;
    onfiles: (files: File[]) => void;
    oncompare: () => void;
    onsamplecomparison: () => void;
  }
  let { error, attack = null, countReports = $bindable(), onsample, ontext, onfiles, oncompare, onsamplecomparison }: Props = $props();
</script>

<div class="hero">
  <div class="wrap">
    <div class="pitch">
      <h1 tabindex="-1">Which attacks get past your Conditional Access policies?</h1>
      <p>Load a policy export from Microsoft Entra. See which common attacks your policies stop, which get through, and why.</p>
      <div class="buttons">
        <button type="button" class="button primary" onclick={() => onsample('sme')}>See a sample report</button>
        <a class="button" href="#check">Check your policies</a>
      </div>
    </div>
    <div class="key">
      <p class="caption" aria-hidden="true">Your policies</p>
      <dl>
        {#each resultKinds as kind}
          <div>
            <Path {kind} />
            <dt><ResultBadge {kind} label={resultLabels[kind].name} /></dt>
            <dd>{resultLabels[kind].meaning}</dd>
          </div>
        {/each}
      </dl>
    </div>
  </div>
</div>

<div class="wrap">
  <section id="check" aria-labelledby="check-title">
    <h2 id="check-title">Check your policies</h2>
    <p class="lead">You get a result for each attack, the policies behind it, and what to change.{#if attack}{' '}Your report will open at <strong>{attack.name}</strong>.{/if}</p>
    <ExportInput {error} bind:countReports {ontext} {onfiles} />
    <div class="compare">
      <div>
        <h3>Changed your policies?</h3>
        <p class="muted">Compare an older export with a newer one to see which attacks it affects, and which policy change did it.</p>
      </div>
      <div class="buttons">
        <button type="button" class="button" onclick={oncompare}>Compare two exports</button>
        <button type="button" class="button" onclick={onsamplecomparison}>See a sample comparison</button>
      </div>
    </div>
  </section>

  <section id="samples" aria-labelledby="samples-title">
    <h2 id="samples-title">Try a sample tenant</h2>
    <p class="lead">Three made-up organisations, from barely started to nearly there. You can switch between them in the report.</p>
    <ul class="samples">
      {#each samples as sample}
        <li>
          <h3>{sample.name}</h3>
          <p class="muted">{sample.about}</p>
          <button type="button" class="button" onclick={() => onsample(sample.id)}>Open the {sample.name.toLowerCase()} tenant</button>
        </li>
      {/each}
    </ul>
  </section>

  <section id="covers" aria-labelledby="covers-title">
    <h2 id="covers-title">The attacks it looks at</h2>
    <p class="lead">Each one is mapped to MITRE ATT&amp;CK and comes with a query for finding it in your logs.</p>
    <ul class="covers">
      {#each attacks as attack}
        {let Icon = $derived(attackIcon(attack.id))}
        <li>
          <span class="icon"><Icon size={22} aria-hidden="true" /></span>
          <div>
            <h3>{attack.name}</h3>
            <p class="muted">{attack.how}</p>
          </div>
        </li>
      {/each}
    </ul>
  </section>
</div>

<style>
  .hero .wrap { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 3rem 4.5rem; align-items: center; padding-block: 4rem 1rem; }
  .pitch { display: grid; gap: 1.5rem; }
  h1 { font-size: clamp(1.75rem, 1.2rem + 2vw, 2.875rem); }
  .pitch p { font-size: 1.1875rem; max-width: 46ch; color: var(--muted); }
  .buttons { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .buttons .button { min-height: 3rem; padding-inline: 1.35rem; }

  .key dl { background: var(--surface); border: 1px solid var(--line); border-top: 3px solid var(--action); border-radius: var(--radius); overflow: hidden; padding: 0 1.5rem; }
  .key dl > div { display: grid; grid-template-columns: 8rem minmax(0, 1fr); column-gap: 1.75rem; }
  .key dl > div > :global(.path) { grid-row: 1 / 3; }
  .caption { width: 8rem; margin: 0 0 0.4rem calc(1.5rem + 1px); color: var(--muted); font-size: 0.875rem; font-weight: 600; text-align: center; }
  dt { padding-top: 1.1rem; }
  dd { padding: 0.35rem 0 1.1rem; color: var(--muted); }

  section { padding-top: 4.5rem; }
  section:last-child { padding-bottom: 5.5rem; }
  .lead { margin: 0.5rem 0 1.5rem; color: var(--muted); }
  .compare { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem 2rem; margin-top: 1.5rem; }
  .compare .buttons .button { min-height: 2.75rem; padding-inline: 1.1rem; }
  .covers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2rem 3.5rem; margin-top: 2rem; padding: 0; list-style: none; }
  .covers li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1rem; }
  .samples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 0; list-style: none; gap: 1.25rem; }
  .samples li { background: var(--surface); border: 1px solid var(--line); border-top: 3px solid var(--action); border-radius: var(--radius); display: grid; grid-template-rows: auto 1fr auto; gap: 0.35rem; justify-items: start; padding: 1.5rem; }
  .samples .button { margin-top: 1rem; white-space: normal; }
  .icon { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border-radius: var(--radius-small); background: var(--action-tint); color: var(--action); }
  h3 { font-size: 1.0625rem; margin-bottom: 0.15rem; }
  .samples h3 { font-family: var(--display); font-size: 1.25rem; }

  @media (max-width: 58rem) {
    .hero .wrap { grid-template-columns: minmax(0, 1fr); padding-block: 3rem; }
  }
  @media (max-width: 52rem) {
    .buttons .button { flex: 1 1 auto; }
    .key dl { padding: 0 1rem; }
    .key dl > div { grid-template-columns: 4.5rem minmax(0, 1fr); column-gap: 1rem; }
    .caption { width: auto; margin-left: 1px; text-align: left; }
    section { padding-top: 3.25rem; }
    .covers { grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
    .samples { grid-template-columns: minmax(0, 1fr); }
    .samples li { padding: 1.25rem 1rem; }
    .samples .button { width: 100%; }
  }
</style>

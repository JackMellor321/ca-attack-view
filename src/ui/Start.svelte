<script lang="ts">
  import { resultKinds } from '../attacks/assess';
  import { attacks } from '../attacks/catalogue';
  import ExportInput from './ExportInput.svelte';
  import { attackIcon } from './icons';
  import Path from './Path.svelte';
  import { resultLabels } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  interface Props {
    error: string | null;
    onsample: () => void;
    ontext: (text: string, name: string) => void;
    onfile: (file: File) => void;
  }
  let { error, onsample, ontext, onfile }: Props = $props();
</script>

<div class="hero on-dark">
  <div class="wrap">
    <div class="pitch">
      <h1 tabindex="-1">Which attacks get past your Conditional Access policies?</h1>
      <p>Load a policy export from Microsoft Entra. See which common attacks your policies stop, which get through, and why.</p>
      <div class="buttons">
        <button type="button" class="button primary" onclick={onsample}>See a sample report</button>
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
    <p class="lead">The attack checks are still being built. For now, your export shows a summary of its policies, and the sample report shows example results.</p>
    <ExportInput {error} {ontext} {onfile} />
  </section>

  <section id="covers" aria-labelledby="covers-title">
    <h2 id="covers-title">The attacks it looks at</h2>
    <p class="lead">Each one is mapped to MITRE ATT&amp;CK, and its fix is checked against Microsoft Learn.</p>
    <ul>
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
  .hero { background: var(--bg); color: var(--text); }
  .hero .wrap { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 3rem 4.5rem; align-items: center; padding-block: 5rem; }
  .pitch { display: grid; gap: 1.5rem; }
  h1 { font-size: clamp(2.25rem, 1.4rem + 3.4vw, 3.75rem); }
  .pitch p { font-size: 1.1875rem; max-width: 46ch; color: var(--muted); }
  .buttons { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .buttons .button { min-height: 3rem; padding-inline: 1.35rem; }
  .buttons a { background: transparent; }

  .key dl { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; padding: 0 1.5rem; }
  .key dl > div { display: grid; grid-template-columns: 8rem minmax(0, 1fr); column-gap: 1.75rem; }
  .key dl > div > :global(.path) { grid-row: 1 / 3; }
  .caption { width: 8rem; margin: 0 0 0.4rem calc(1.5rem + 1px); color: var(--muted); font-size: 0.875rem; font-weight: 600; text-align: center; }
  dt { padding-top: 1.1rem; }
  dd { padding: 0.35rem 0 1.1rem; color: var(--muted); }

  section { padding-top: 4.5rem; }
  section:last-child { padding-bottom: 5.5rem; }
  .lead { margin: 0.5rem 0 1.5rem; color: var(--muted); }
  ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2rem 3.5rem; margin-top: 2rem; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1rem; }
  .icon { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border-radius: var(--radius-small); background: var(--action-tint); color: var(--action); }
  h3 { font-size: 1.0625rem; margin-bottom: 0.15rem; }

  @media (max-width: 58rem) {
    .hero .wrap { grid-template-columns: minmax(0, 1fr); padding-block: 3rem; }
  }
  @media (max-width: 52rem) {
    .buttons .button { flex: 1 1 auto; }
    .key dl { padding: 0 1rem; }
    .key dl > div { grid-template-columns: 4.5rem minmax(0, 1fr); column-gap: 1rem; }
    .caption { width: auto; margin-left: 1px; text-align: left; }
    section { padding-top: 3.25rem; }
    ul { grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
  }
</style>

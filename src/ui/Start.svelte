<script lang="ts">
  import { resultKinds } from '../attacks/assess';
  import Path from './Path.svelte';
  import { resultLabels } from './result-labels';

  interface Props {
    error: string | null;
    onsample: () => void;
    ontext: (text: string, name: string) => void;
    onfile: (file: File) => void;
  }
  let { error, onsample, ontext, onfile }: Props = $props();

  let pasted = $state('');
  let dragging = $state(false);
  let picker: HTMLInputElement;

  function drop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    const file = event.dataTransfer?.files[0];
    if (file) onfile(file);
  }

  function pick() {
    const file = picker.files?.[0];
    if (file) onfile(file);
    // Clearing it lets the same file be chosen again after it's been corrected.
    picker.value = '';
  }
</script>

<!-- Stops the browser opening a file that's dropped outside the box. -->
<svelte:window ondragover={(event) => event.preventDefault()} ondrop={(event) => event.preventDefault()} />

<div class="hero">
  <div class="pitch">
    <h1 tabindex="-1">Which attacks get past your Conditional Access policies?</h1>
    <p>Load a policy export from Microsoft Entra. See which common attacks your policies stop, which get through, and why.</p>
    <button type="button" class="button primary" onclick={onsample}>See a sample tenant</button>
  </div>
  <div>
    <p class="wall-label" aria-hidden="true">Your policies</p>
    <dl class="key">
      {#each resultKinds as kind}
        <div>
          <Path {kind} />
          <dt class={kind}>{resultLabels[kind].name}</dt>
          <dd>{resultLabels[kind].meaning}</dd>
        </div>
      {/each}
    </dl>
  </div>
</div>

<section aria-labelledby="own-title">
  <h2 id="own-title">Check your own policies</h2>
  <p>
    Use the JSON from <a href="https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-policies?view=graph-rest-1.0" target="_blank" rel="noopener noreferrer">GET /identity/conditionalAccess/policies</a>
    in Microsoft Graph. It’s read in this browser and never sent anywhere.
  </p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="inputs">
    <div
      class={['drop', { dragging }]}
      role="group"
      aria-label="Choose a file"
      ondragover={() => (dragging = true)}
      ondragleave={() => (dragging = false)}
      ondrop={drop}
    >
      <p>Drop a JSON file here</p>
      <button type="button" class="button" onclick={() => picker.click()}>Choose file</button>
      <input bind:this={picker} type="file" accept=".json,.txt,application/json" hidden onchange={pick} />
    </div>
    <form onsubmit={(event) => { event.preventDefault(); ontext(pasted, 'Pasted export'); }}>
      <label for="paste">Or paste the JSON</label>
      <textarea id="paste" rows="7" spellcheck="false" autocomplete="off" bind:value={pasted}></textarea>
      <button type="submit" class="button">Check policies</button>
    </form>
  </div>
</section>

<style>
  .hero { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 2.5rem 4rem; align-items: center; }
  .pitch { display: grid; gap: 1.25rem; justify-items: start; }
  .pitch p { font-size: 1.1875rem; max-width: 46ch; }

  .key { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; padding: 0 1.5rem; }
  .wall-label { width: 8rem; margin: 0 0 0.25rem calc(1.5rem + 1px); color: var(--muted); font-size: 0.9375rem; text-align: center; }
  .key > div { display: grid; grid-template-columns: 8rem minmax(0, 1fr); column-gap: 1.5rem; }
  .key > div > :global(.path) { grid-row: 1 / 3; }
  dt { font-weight: 700; padding-top: 1.1rem; }
  dd { padding-bottom: 1.1rem; color: var(--muted); }
  .gets-through { color: var(--gets-through); }
  .partial { color: var(--partial); }
  .cant-tell { color: var(--cant-tell); }
  .blocked { color: var(--blocked); }

  section { margin-top: 4rem; }
  h2 { margin-bottom: 0.5rem; }
  .error { margin-top: 1rem; padding: 0.75rem 1rem; max-width: none; background: var(--surface); border: 2px solid var(--gets-through); border-radius: var(--radius); }
  .inputs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 1.5rem; margin-top: 1.5rem; }
  .drop { display: grid; place-content: center; justify-items: center; gap: 0.75rem; min-height: 12rem; padding: 1.5rem; border: 2px dashed var(--muted); border-radius: var(--radius); }
  .dragging { background: var(--surface); border-color: var(--focus); }
  form { display: grid; gap: 0.5rem; justify-items: start; }
  label { font-weight: 600; }
  textarea { width: 100%; padding: 0.75rem; border: 1.5px solid var(--muted); border-radius: var(--radius); background: var(--surface); font-size: 0.9375rem; resize: vertical; }

  @media (max-width: 52rem) {
    .hero, .inputs { grid-template-columns: minmax(0, 1fr); }
    .key { padding: 0 1rem; }
    .wall-label { width: 6.5rem; margin-left: 1px; }
    .wall-label { width: 8rem; margin: 0 0 0.25rem calc(1.5rem + 1px); color: var(--muted); font-size: 0.9375rem; text-align: center; }
  .key > div { grid-template-columns: 4.5rem minmax(0, 1fr); column-gap: 1rem; }
    .drop { min-height: 9rem; }
  }
</style>

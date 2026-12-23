<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Lock from '@lucide/svelte/icons/lock';
  import Upload from '@lucide/svelte/icons/upload';

  interface Props {
    error: string | null;
    ontext: (text: string, name: string) => void;
    onfile: (file: File) => void;
  }
  let { error, ontext, onfile }: Props = $props();

  const request = 'https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies';

  let mode = $state<'file' | 'paste'>('file');
  let pasted = $state('');
  let dragging = $state(false);
  let copied = $state(false);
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(request);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      // Without clipboard access, the request can still be selected and copied.
    }
  }
</script>

<!-- Stops the browser opening a file that's dropped outside the box. -->
<svelte:window ondragover={(event) => event.preventDefault()} ondrop={(event) => event.preventDefault()} />
<input bind:this={picker} type="file" accept=".json,.txt,application/json" hidden onchange={pick} />

<div class="panel input">
  <div class="load">
    <div class="modes" role="group" aria-label="How to add your export">
      <button type="button" aria-pressed={mode === 'file'} onclick={() => (mode = 'file')}>Upload a file</button>
      <button type="button" aria-pressed={mode === 'paste'} onclick={() => (mode = 'paste')}>Paste JSON</button>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if mode === 'file'}
      <div
        class={['drop', { dragging }]}
        role="group"
        aria-label="Upload a file"
        ondragover={() => (dragging = true)}
        ondragleave={() => (dragging = false)}
        ondrop={drop}
      >
        <Upload size={28} aria-hidden="true" />
        <p>Drop your JSON file here</p>
        <button type="button" class="button primary" onclick={() => picker.click()}>Choose file</button>
      </div>
    {:else}
      <form onsubmit={(event) => { event.preventDefault(); ontext(pasted, 'Pasted export'); }}>
        <textarea aria-label="Policy export JSON" spellcheck="false" autocomplete="off" placeholder={'{ "value": [ … ] }'} bind:value={pasted}></textarea>
        <button type="submit" class="button primary">Check policies</button>
      </form>
    {/if}
    <p class="private"><Lock size={16} aria-hidden="true" /><span>Your export is read in this browser and never sent anywhere.</span></p>
  </div>

  <div class="steps">
    <h3>How to get your export</h3>
    <ol>
      <li>Open <a href="https://developer.microsoft.com/en-us/graph/graph-explorer" target="_blank" rel="noopener noreferrer">Graph Explorer</a> and sign in to your tenant.</li>
      <li>
        Run this GET request:
        <span class="request">
          <span class="code">{#each request.split(/(?<=\/)/) as part}{part}<wbr />{/each}</span>
          <button type="button" onclick={copy} aria-label="Copy the request">
            {#if copied}<Check size={18} aria-hidden="true" />{:else}<Copy size={18} aria-hidden="true" />{/if}
          </button>
        </span>
        <span class="status" role="status">{copied ? 'Copied' : ''}</span>
      </li>
      <li>Copy the whole response and paste it here, or save it as a JSON file.</li>
    </ol>
    <p class="muted">
      Microsoft lists <a href="https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-policies?view=graph-rest-1.0" target="_blank" rel="noopener noreferrer">the permissions this request needs</a>.
    </p>
  </div>
</div>

<style>
  .input { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); overflow: hidden; }
  .load { padding: 2rem; }
  .steps { padding: 2rem; background: var(--sunken); border-left: 1px solid var(--line); }

  .modes { display: inline-flex; gap: 0.25rem; padding: 0.25rem; margin-bottom: 1rem; background: var(--sunken); border-radius: 10px; }
  .modes button { min-height: 2.5rem; padding: 0 1rem; border: 0; border-radius: 7px; background: none; color: var(--muted); font-weight: 600; }
  .modes button[aria-pressed='true'] { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgb(21 27 51 / 0.2); }

  .drop { display: grid; place-content: center; justify-items: center; gap: 0.75rem; min-height: 15rem; padding: 1.5rem; border: 1.5px dashed var(--line-strong); border-radius: var(--radius-small); text-align: center; }
  .drop > :global(svg) { color: var(--action); }
  .dragging { background: var(--action-tint); border-color: var(--action); }
  form { display: grid; gap: 0.75rem; justify-items: start; }
  textarea { width: 100%; height: 11.5rem; padding: 0.85rem; border: 1px solid var(--line-strong); border-radius: var(--radius-small); background: var(--surface); font-family: var(--mono); font-size: 0.875rem; resize: vertical; }
  .error { margin-bottom: 1rem; padding: 0.75rem 1rem; max-width: none; color: var(--gets-through); background: var(--gets-through-tint); border-radius: var(--radius-small); font-weight: 600; }
  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem; color: var(--muted); }

  ol { display: grid; gap: 0.85rem; margin: 0.75rem 0 1.25rem; padding-left: 1.25rem; }
  li::marker { font-weight: 700; color: var(--action); }
  .request { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; margin-top: 0.5rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  .request .code { padding: 0.6rem 0.75rem; line-height: 1.45; }
  .request button { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border: 0; background: none; color: var(--action); border-radius: var(--radius-small); }
  .request button:hover { background: var(--sunken); }
  .status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

  @media (max-width: 52rem) {
    .input { grid-template-columns: minmax(0, 1fr); }
    .load, .steps { padding: 1.25rem 1rem; }
    .steps { border-left: 0; border-top: 1px solid var(--line); }
    .modes { display: flex; }
    .modes button { flex: 1; }
    .drop { min-height: 11rem; }
  }
</style>

<script lang="ts">
  import Upload from '@lucide/svelte/icons/upload';

  /** Takes one export, as a file or pasted text. */
  interface Props {
    error: string | null;
    /** Tells two of these apart for a screen reader, such as "older export". */
    label?: string;
    submit?: string;
    /** Takes up less room, for when it isn't the main thing on the page. */
    compact?: boolean;
    ontext: (text: string, name: string) => void;
    onfile?: (file: File) => void;
    /** Takes several files at once. Use it in place of onfile. */
    onfiles?: (files: File[]) => void;
  }
  let { error, label = 'export', submit = 'Check policies', compact = false, ontext, onfile, onfiles }: Props = $props();

  let mode = $state<'file' | 'paste'>('file');
  let pasted = $state('');
  let dragging = $state(false);
  let picker: HTMLInputElement;

  function take(list: FileList | null | undefined) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    if (onfiles) onfiles(files);
    else onfile?.(files[0]!);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    take(event.dataTransfer?.files);
  }

  function pick() {
    take(picker.files);
    // Clearing it lets the same file be chosen again after it's been corrected.
    picker.value = '';
  }
</script>

<!-- Stops the browser opening a file that's dropped outside the box. -->
<svelte:window ondragover={(event) => event.preventDefault()} ondrop={(event) => event.preventDefault()} />
<input bind:this={picker} type="file" multiple={onfiles !== undefined} accept=".json,.txt,application/json" hidden onchange={pick} />


<div class="modes" role="group" aria-label="How to add your {label}">
  <button type="button" aria-pressed={mode === 'file'} onclick={() => (mode = 'file')}>Upload a file</button>
  <button type="button" aria-pressed={mode === 'paste'} onclick={() => (mode = 'paste')}>Paste JSON</button>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if mode === 'file'}
  <div
    class={['drop', { dragging, compact }]}
    role="group"
    aria-label="Upload your {label}"
    ondragover={() => (dragging = true)}
    ondragleave={() => (dragging = false)}
    ondrop={drop}
  >
    <Upload size={28} aria-hidden="true" />
    <p>Drop your JSON {onfiles ? 'files' : 'file'} here</p>
    <button type="button" class="button primary" onclick={() => picker.click()}>Choose {onfiles ? 'files' : 'file'}{#if label !== 'export'}<span class="visually-hidden"> for your {label}</span>{/if}</button>
  </div>
{:else}
  <form class={{ compact }} onsubmit={(event) => { event.preventDefault(); ontext(pasted, 'Pasted export'); }}>
    <textarea aria-label="JSON for your {label}" spellcheck="false" autocomplete="off" placeholder={'{ "value": [ … ] }'} bind:value={pasted}></textarea>
    <button type="submit" class="button primary">{submit}</button>
  </form>
{/if}

<style>
  .modes { display: inline-flex; gap: 0.25rem; padding: 0.25rem; margin-bottom: 1rem; background: var(--sunken); border-radius: var(--radius); }
  .modes button { min-height: 2.5rem; padding: 0 1rem; border: 0; border-radius: 4px; background: none; color: var(--muted); font-weight: 600; }
  .modes button[aria-pressed='true'] { background: var(--action-tint); color: var(--text); box-shadow: inset 0 0 0 1px var(--action); }

  .drop { display: grid; place-content: center; justify-items: center; gap: 0.75rem; min-height: 15rem; padding: 1.5rem; border: 1.5px dashed var(--line-strong); border-radius: var(--radius-small); text-align: center; }
  .drop > :global(svg) { color: var(--action); }
  .drop.compact { min-height: 9rem; }
  .compact textarea { height: 9rem; }
  .dragging { background: var(--action-tint); border-color: var(--action); }
  form { display: grid; gap: 0.75rem; justify-items: start; }
  textarea { width: 100%; height: 11.5rem; padding: 0.85rem; border: 1px solid var(--line-strong); border-radius: var(--radius-small); background: var(--surface); font-family: var(--mono); font-size: 0.875rem; resize: vertical; }
  .error { margin-bottom: 1rem; padding: 0.75rem 1rem; max-width: none; color: var(--gets-through); background: var(--gets-through-tint); border-radius: var(--radius-small); font-weight: 600; }

  @media (max-width: 52rem) {
    .modes { display: flex; }
    .modes button { flex: 1; }
    .drop { min-height: 11rem; }
  }
</style>

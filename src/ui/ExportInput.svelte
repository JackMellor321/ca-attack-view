<script lang="ts">
  import Lock from '@lucide/svelte/icons/lock';
  import CopyButton from './CopyButton.svelte';
  import ExportLoader from './ExportLoader.svelte';

  interface Props {
    error: string | null;
    countReports: boolean;
    ontext: (text: string, name: string) => void;
    onfile: (file: File) => void;
  }
  let { error, countReports = $bindable(), ontext, onfile }: Props = $props();

  const request = 'https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies';
</script>

<div class="panel input">
  <div class="load">
    <ExportLoader {error} {ontext} {onfile} />
    <p class="private"><Lock size={16} aria-hidden="true" /><span>No data about your policies is collected. Your export is read in this browser and never sent anywhere.</span></p>
    <label class="count">
      <input type="checkbox" bind:checked={countReports} />
      <span>Count this report. The page sends one blank request to this site, with nothing from your export.</span>
    </label>
  </div>

  <div class="steps">
    <h3>How to get your export</h3>
    <ol>
      <li>Open <a href="https://developer.microsoft.com/en-us/graph/graph-explorer" target="_blank" rel="noopener noreferrer">Graph Explorer</a> and sign in to your tenant.</li>
      <li>
        Run this GET request:
        <span class="request">
          <span class="code">{#each request.split(/(?<=\/)/) as part}{part}<wbr />{/each}</span>
          <CopyButton text={request} label="Copy the request" />
        </span>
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

  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem; color: var(--muted); }

  .count { display: flex; align-items: flex-start; gap: 0.5rem; margin-top: 0.5rem; color: var(--muted); }
  .count input { flex: none; width: 1rem; height: 1rem; margin: 0.25rem 0 0; accent-color: var(--action); }

  ol { display: grid; gap: 0.85rem; margin: 0.75rem 0 1.25rem; padding-left: 1.25rem; }
  li::marker { font-weight: 700; color: var(--action); }
  .request { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; margin-top: 0.5rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  .request .code { padding: 0.6rem 0.75rem; line-height: 1.45; }

  @media (max-width: 52rem) {
    .input { grid-template-columns: minmax(0, 1fr); }
    .load, .steps { padding: 1.25rem 1rem; }
    .steps { border-left: 0; border-top: 1px solid var(--line); }
  }
</style>

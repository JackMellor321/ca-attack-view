<script lang="ts">
  import FilePlus from '@lucide/svelte/icons/file-plus';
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
  const signIn = 'Connect-MgGraph -Scopes Policy.Read.All';
  /** Saves Graph's own response. ConvertTo-Json would rename settings or cut them short. */
  const save = `Invoke-MgGraphRequest -Method GET -Uri ${request} -OutputFilePath policies.json`;

  let tool = $state<'explorer' | 'powershell'>('explorer');
</script>

{#snippet code(text: string, label: string)}
  <span class="request">
    <span class="code">{#each text.split(/(?<=\/)/) as part}{part}<wbr />{/each}</span>
    <CopyButton {text} {label} />
  </span>
{/snippet}

<div class="panel input">
  <div class="load">
    <ExportLoader {error} {ontext} {onfile} />
    <div class="next">
      <FilePlus size={22} aria-hidden="true" />
      <div>
        <h3>Got named locations, authentication strengths or groups?</h3>
        <p>Start with your policies. You can add those files in the report, and it tells you if they’d help.</p>
      </div>
    </div>
    <p class="private"><Lock size={16} aria-hidden="true" /><span>No data about your policies is collected. Your export is read in this browser and never sent anywhere.</span></p>
    <label class="count">
      <input type="checkbox" bind:checked={countReports} />
      <span>Count this report. The page sends one blank request to this site, with nothing from your export.</span>
    </label>
  </div>

  <div class="steps">
    <h3>How to get your export</h3>
    <div class="tools" role="group" aria-label="Tool to export with">
      <button type="button" aria-pressed={tool === 'explorer'} onclick={() => (tool = 'explorer')}>Graph Explorer</button>
      <button type="button" aria-pressed={tool === 'powershell'} onclick={() => (tool = 'powershell')}>PowerShell</button>
    </div>
    {#if tool === 'explorer'}
      <ol>
        <li>Open <a href="https://developer.microsoft.com/en-us/graph/graph-explorer" target="_blank" rel="noopener noreferrer">Graph Explorer</a> and sign in to your tenant.</li>
        <li>Run this GET request: {@render code(request, 'Copy the request')}</li>
        <li>Copy the whole response and paste it here, or save it as a JSON file.</li>
      </ol>
    {:else}
      <ol>
        <li>With the <a href="https://learn.microsoft.com/en-us/powershell/microsoftgraph/installation" target="_blank" rel="noopener noreferrer">Microsoft Graph module</a> installed, sign in: {@render code(signIn, 'Copy the sign-in command')}</li>
        <li>Save every policy to a file: {@render code(save, 'Copy the export command')}</li>
        <li>Upload <strong>policies.json</strong> here.</li>
      </ol>
    {/if}
    <p class="muted">
      It needs the Policy.Read.All permission and a role such as Security Reader. Microsoft lists <a href="https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-policies?view=graph-rest-1.0" target="_blank" rel="noopener noreferrer">the other roles that work</a>.
    </p>
  </div>
</div>

<style>
  .input { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); overflow: hidden; }
  .load { padding: 2rem; }
  .steps { padding: 2rem; background: var(--sunken); border-left: 1px solid var(--line); }

  .next { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.75rem; margin-top: 1rem; padding: 0.85rem 1rem; background: var(--action-tint); border-radius: var(--radius-small); }
  .next > :global(svg) { margin-top: 0.1rem; color: var(--action); }

  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem; color: var(--muted); }

  .count { display: flex; align-items: flex-start; gap: 0.5rem; margin-top: 0.5rem; color: var(--muted); }
  .count input { flex: none; width: 1rem; height: 1rem; margin: 0.25rem 0 0; accent-color: var(--action); }

  .tools { display: inline-flex; gap: 0.25rem; margin-top: 0.75rem; padding: 0.25rem; background: var(--surface); border-radius: var(--radius); }
  .tools button { min-height: 2.25rem; padding: 0 0.85rem; border: 0; border-radius: 4px; background: none; color: var(--muted); font-weight: 600; }
  .tools button[aria-pressed='true'] { background: var(--action-tint); color: var(--text); }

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

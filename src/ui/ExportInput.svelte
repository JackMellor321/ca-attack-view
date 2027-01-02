<script lang="ts">
  import FilePlus from '@lucide/svelte/icons/file-plus';
  import Lock from '@lucide/svelte/icons/lock';
  import CopyButton from './CopyButton.svelte';
  import ExportLoader from './ExportLoader.svelte';
  import { extraRequests } from './extra-content';

  interface Props {
    error: string | null;
    countReports: boolean;
    ontext: (text: string, name: string) => void;
    onfiles: (files: File[]) => void;
  }
  let { error, countReports = $bindable(), ontext, onfiles }: Props = $props();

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
    <ExportLoader {error} {ontext} {onfiles} />
    <div class="extras">
      <FilePlus size={22} aria-hidden="true" />
      <div>
        <h3>Add these at the same time <span class="optional">Optional</span></h3>
        <ul>
          <li><strong>Named locations.</strong> Worth adding if any policy depends on where people sign in.</li>
          <li><strong>Authentication strengths.</strong> Only needed if your export leaves out the methods they allow.</li>
          <li><strong>Groups.</strong> Worth adding if any policy applies to a group. Open your policies first, and the report writes the script that counts them.</li>
        </ul>
        <p>Choose them together with your policies, or add them later in the report.</p>
      </div>
    </div>
    <p class="private"><Lock size={16} aria-hidden="true" /><span>No data about your policies is collected. Your files are read in this browser and never sent anywhere.</span></p>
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
    <h3 class="also">How to get the optional files</h3>
    <p>{tool === 'explorer' ? 'Run these the same way, and save each response as its own file.' : 'Each command saves its own file.'}</p>
    {#each extraRequests as { title, request, command }}
      <div class="extra">
        <h4>{title}</h4>
        {@render code(tool === 'explorer' ? request : command, `Copy the ${title.toLowerCase()} ${tool === 'explorer' ? 'request' : 'command'}`)}
      </div>
    {/each}
    <p class="muted needs">
      Your export needs the Policy.Read.All permission and a role such as Security Reader. Microsoft lists <a href="https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-policies?view=graph-rest-1.0" target="_blank" rel="noopener noreferrer">the other roles that work</a>.
    </p>
  </div>
</div>

<style>
  .input { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); overflow: hidden; }
  .load { padding: 2rem; }
  .steps { padding: 2rem; background: var(--sunken); border-left: 1px solid var(--line); }

  .extras { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.75rem; margin-top: 1rem; padding: 0.85rem 1rem; background: var(--action-tint); border-radius: var(--radius-small); }
  .extras > :global(svg) { margin-top: 0.1rem; color: var(--action); }

  .extras ul { display: grid; gap: 0.35rem; margin: 0.35rem 0 0.5rem; padding-left: 1.1rem; }
  .optional { display: inline-block; margin-left: 0.25rem; padding: 0.05rem 0.5rem; border-radius: 999px; background: var(--surface); color: var(--muted); font-size: 0.8125rem; font-weight: 600; }

  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem; color: var(--muted); }

  .count { display: flex; align-items: flex-start; gap: 0.5rem; margin-top: 0.5rem; color: var(--muted); }
  .count input { flex: none; width: 1rem; height: 1rem; margin: 0.25rem 0 0; accent-color: var(--action); }

  .tools { display: inline-flex; gap: 0.25rem; margin-top: 0.75rem; padding: 0.25rem; background: var(--surface); border-radius: var(--radius); }
  .tools button { min-height: 2.25rem; padding: 0 0.85rem; border: 0; border-radius: 4px; background: none; color: var(--muted); font-weight: 600; }
  .tools button[aria-pressed='true'] { background: var(--action-tint); color: var(--text); }

  ol { display: grid; gap: 0.85rem; margin: 0.75rem 0 1.25rem; padding-left: 1.25rem; }
  li::marker { font-weight: 700; color: var(--action); }
  .also { margin-bottom: 0.25rem; }
  .extra { margin-top: 0.75rem; }
  h4 { margin: 0; font-size: 0.9375rem; font-weight: 650; }
  .needs { margin-top: 1.25rem; }
  .request { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; margin-top: 0.5rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  .request .code { padding: 0.6rem 0.75rem; line-height: 1.45; }

  @media (max-width: 52rem) {
    .input { grid-template-columns: minmax(0, 1fr); }
    .load, .steps { padding: 1.25rem 1rem; }
    .steps { border-left: 0; border-top: 1px solid var(--line); }
  }
</style>

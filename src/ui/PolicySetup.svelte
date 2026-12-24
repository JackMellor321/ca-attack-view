<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import type { NewPolicy } from '../attacks/new-policies';
  import { listPolicySettings, placeholder, policyJson, settingsText, setupSources, type TenantDetails } from '../attacks/policy-setup';
  import CopyButton from './CopyButton.svelte';

  let { suggestion, tenant }: { suggestion: NewPolicy; tenant: TenantDetails } = $props();
  const json = $derived(policyJson(suggestion, tenant));
  const settings = $derived(listPolicySettings(suggestion, tenant));
  const unfinished = $derived(json.includes(placeholder));
  const parts = $derived(json.split(placeholder));

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${suggestion.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<dl class="facts">
  <div><dt>Licence</dt><dd>{suggestion.licence}</dd></div>
  <div><dt>Beforehand</dt><dd>{suggestion.before}</dd></div>
</dl>

<h4>Copy and paste it</h4>
<ol class="steps">
  <li>Download the policy below. It’s set to report-only, so it won’t block anyone yet.</li>
  <li>In the Entra admin centre, go to <strong>Entra ID &gt; Conditional Access &gt; Policies</strong> and choose <strong>Upload policy file</strong>.</li>
  <li>Check the settings against the list below, and that <strong>Enable policy</strong> says <strong>Report-only</strong>, before you create it.</li>
</ol>
{#if unfinished}
  <p class="warning"><strong>Not ready yet.</strong> Add your emergency access group’s object ID at the top of this section. Until then, the policy has a placeholder where the ID goes.</p>
{/if}
<div class="json">
  <!-- Focusable so the keyboard can scroll it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre tabindex="0" role="region" aria-label="Policy JSON: {suggestion.name}"><code>{#each parts as part, index}{#if index}<mark>{placeholder}</mark>{/if}{part}{/each}</code></pre>
  <div class="copy"><CopyButton text={json} label="Copy the policy JSON: {suggestion.name}" /></div>
</div>
<button type="button" class="button" onclick={download}><Download size={18} aria-hidden="true" />Download policy file<span class="visually-hidden">: {suggestion.name}</span></button>
<p class="muted">
  If you use Microsoft Graph, send the same JSON as a POST to <span class="code">/identity/conditionalAccess/policies</span>. See
  <a href={setupSources.upload.url} target="_blank" rel="noopener noreferrer">{setupSources.upload.title}</a> and
  <a href={setupSources.graph.url} target="_blank" rel="noopener noreferrer">{setupSources.graph.title}</a>.
</p>

<div class="heading">
  <h4>Or set it by hand</h4>
  <CopyButton text={settingsText(settings)} label="Copy the settings: {suggestion.name}" />
</div>
<p class="muted">Choose <strong>New policy</strong> on the same page. These are in the order Entra shows them.</p>
<dl>
  {#each settings as { where, set }}<div><dt>{where}</dt><dd>{#each set as line}<p>{line}</p>{/each}</dd></div>{/each}
</dl>

<style>
  dl { margin: 0.5rem 0 0.9rem; }
  dl div { display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: 0.5rem; padding: 0.35rem 0; border-top: 1px solid var(--line); }
  dt { color: var(--muted); }
  h4 { margin: 0; font-size: 1rem; font-weight: 650; }
  .facts { margin-bottom: 1.25rem; }
  .steps { display: grid; gap: 0.3rem; max-width: 68ch; margin: 0.4rem 0 0.9rem; padding-left: 1.3rem; }
  .warning { margin-bottom: 0.75rem; padding: 0.7rem 0.9rem; background: var(--partial-tint); border-radius: var(--radius-small); }
  .json { display: grid; grid-template-columns: minmax(0, 1fr) auto; margin-bottom: 0.75rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  pre { max-height: 18rem; margin: 0; padding: 1rem 1.1rem; overflow: auto; font-family: var(--mono); font-size: 0.875rem; line-height: 1.6; border-radius: var(--radius-small); }
  code { font: inherit; }
  mark { background: var(--partial-tint); color: inherit; font-weight: 700; }
  .copy { padding: 0.35rem; }
  .button + p { margin-top: 0.75rem; }
  .heading { display: flex; align-items: center; gap: 0.25rem; margin-top: 1rem; }

  @media (max-width: 52rem) { dl div { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } }
</style>

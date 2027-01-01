<script lang="ts">
  import CopyButton from './CopyButton.svelte';
  import { installModule, makeCertificate, runOnce, saveExport, schedule } from './scheduled-export';
</script>

{#snippet code(text: string, name: string)}
  <div class="block">
    <!-- Focusable so the keyboard can scroll long lines. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre tabindex="0" role="region" aria-label={name}><code>{text}</code></pre>
    <div class="copy"><CopyButton {text} label="Copy: {name}" /></div>
  </div>
{/snippet}

<details class="panel">
  <summary>Save an export every week</summary>
  <div class="body">
    <p>This sets up a Windows computer to save a dated export each Monday, so you always have an older one to compare. The files stay on that computer.</p>
    <ol>
      <li>
        <p>Open <strong>Windows PowerShell</strong> and install Microsoft’s Graph sign-in module. Use Windows PowerShell for every step here, not PowerShell 7.</p>
        {@render code(installModule, 'Install the module')}
      </li>
      <li>
        <p>Make a certificate for the script to sign in with. This saves <span class="code">ca-export.cer</span> in a <span class="code">ca-exports</span> folder in your user folder, and shows a thumbprint to copy.</p>
        {@render code(makeCertificate, 'Make a certificate')}
      </li>
      <li>
        <p>In the <a href="https://entra.microsoft.com" target="_blank" rel="noopener noreferrer">Entra admin centre</a>, go to <strong>Entra ID &gt; App registrations</strong> and add an app for this tenant only. Then:</p>
        <ul>
          <li>Under <strong>Certificates &amp; secrets</strong>, upload <span class="code">ca-export.cer</span>. Don’t create a secret.</li>
          <li>Under <strong>API permissions</strong>, add the Microsoft Graph <strong>application</strong> permission <strong>Policy.Read.All</strong>. Remove any others, then grant admin consent. This needs a Privileged Role Administrator.</li>
          <li>From <strong>Overview</strong>, copy the client ID and the tenant ID.</li>
        </ul>
      </li>
      <li>
        <p>Paste this into Notepad, fill in the three values at the top, and save it in the <span class="code">ca-exports</span> folder as <span class="code">Save-PolicyExport.ps1</span>.</p>
        {@render code(saveExport, 'The export script')}
      </li>
      <li>
        <p>Run it once. It should say how many policies it saved.</p>
        {@render code(runOnce, 'Run the script')}
      </li>
      <li>
        <p>Schedule it. The last line runs it straight away, so check that a second file appears.</p>
        {@render code(schedule, 'Schedule the script')}
      </li>
    </ol>
    <h3>Before you rely on it</h3>
    <ul>
      <li>It runs while you’re signed in to Windows, and catches up if it misses a Monday. Windows doesn’t store your password for it.</li>
      <li>The certificate lasts a year. When it runs out, the exports stop until you repeat steps 2 to 4 with a new one.</li>
      <li>The exports show where your protection is weak, so keep the folder private. Old ones aren’t deleted for you.</li>
      <li>The app can read every policy in the tenant, but can’t change any. Delete it if you stop using this.</li>
    </ul>
    <p class="muted">
      From Microsoft:
      <a href="https://learn.microsoft.com/en-us/powershell/microsoftgraph/app-only?view=graph-powershell-1.0" target="_blank" rel="noopener noreferrer">signing in as an app</a>,
      <a href="https://learn.microsoft.com/en-us/entra/identity-platform/howto-create-self-signed-certificate" target="_blank" rel="noopener noreferrer">making a certificate</a>,
      <a href="https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/grant-admin-consent" target="_blank" rel="noopener noreferrer">granting admin consent</a> and
      <a href="https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/register-scheduledtask?view=windowsserver2025-ps" target="_blank" rel="noopener noreferrer">scheduling a task</a>.
    </p>
  </div>
</details>

<style>
  details { margin-top: 2rem; }
  summary { padding: 1.1rem 1.5rem; font-weight: 650; cursor: pointer; }
  .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; padding: 0 1.5rem 1.5rem; }
  ol, ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; padding-left: 1.25rem; }
  ol { gap: 1.25rem; }
  ol ul { margin-top: 0.5rem; }
  ol > li::marker { font-weight: 700; color: var(--action); }
  .block { display: grid; grid-template-columns: minmax(0, 1fr) auto; margin-top: 0.6rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  pre { margin: 0; padding: 0.85rem 1rem; max-height: 22rem; overflow: auto; font-family: var(--mono); font-size: 0.875rem; line-height: 1.6; border-radius: var(--radius-small); }
  pre code { font: inherit; }
  .copy { padding: 0.35rem; }
  @media (max-width: 52rem) { summary { padding: 1rem; } .body { padding: 0 1rem 1.25rem; } }
</style>

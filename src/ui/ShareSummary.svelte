<script lang="ts">
  import CopyButton from './CopyButton.svelte';

  let { text }: { text: string } = $props();
</script>

<section id="summary" aria-labelledby="summary-title">
  <h2 id="summary-title">Summary to share</h2>
  <p class="muted">A plain version for a manager or a ticket. It has no IDs, but it can include policy names. Copying it doesn’t send it anywhere.</p>
  <details class="panel">
    <summary>Read the summary</summary>
    <div class="text"><pre>{text}</pre><CopyButton {text} label="Copy the summary" /></div>
  </details>
</section>

<style>
  section { margin-top: 3.5rem; }
  p { margin: 0.6rem 0 1rem; }
  summary { padding: 1rem 1.5rem; font-weight: 600; cursor: pointer; }
  .text { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1rem; align-items: start; padding: 1.25rem 1.5rem; border-top: 1px solid var(--line); }
  pre { margin: 0; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>

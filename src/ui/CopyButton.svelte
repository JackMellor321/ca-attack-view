<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';

  let { text, label }: { text: string; label: string } = $props();
  let copied = $state(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      // Without clipboard access, the text can still be selected and copied.
    }
  }
</script>

<button type="button" class="screen-only" onclick={copy} aria-label={label}>
  {#if copied}<Check size={18} aria-hidden="true" />{:else}<Copy size={18} aria-hidden="true" />{/if}
</button>
<span class="visually-hidden" role="status">{copied ? 'Copied' : ''}</span>

<style>
  button { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border: 0; background: none; color: var(--action); border-radius: var(--radius-small); }
  button:hover { background: var(--sunken); }
</style>

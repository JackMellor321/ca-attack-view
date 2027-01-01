<script lang="ts">
  import FileCheck from '@lucide/svelte/icons/file-check';

  /** Says at the top of the report that extra files are part of it, and what difference they made. */
  let { title, text, changed, onshow }: { title: string; text: string; changed: boolean; onshow: () => void } = $props();
</script>

<div class="added">
  <FileCheck size={22} aria-hidden="true" />
  <p><strong>{title}.</strong> {text}</p>
  <button type="button" class="button" onclick={onshow}>{changed ? 'See what changed' : 'View files'}</button>
</div>

<style>
  .added { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.5rem 0.75rem; align-items: center; padding: 0.75rem 1.1rem; background: var(--blocked-tint); border-radius: var(--radius-small); }
  .added > :global(svg) { color: var(--blocked); }

  @media (max-width: 52rem) {
    .added { grid-template-columns: auto minmax(0, 1fr); }
    .added .button { grid-column: 1 / -1; }
  }
</style>

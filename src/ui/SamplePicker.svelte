<script lang="ts">
  import type { Sample } from '../samples/samples';

  /** Switches between the fictional tenants, so their results can be compared. */
  interface Props {
    samples: Sample[];
    current: Sample['id'];
    onpick: (id: Sample['id']) => void;
  }
  let { samples, current, onpick }: Props = $props();
</script>

<div class="picker screen-only" role="group" aria-label="Sample tenant">
  {#each samples as sample}
    <button type="button" aria-pressed={sample.id === current} onclick={() => onpick(sample.id)}>{sample.name}</button>
  {/each}
</div>

<style>
  .picker { display: inline-flex; gap: 0.25rem; padding: 0.25rem; background: var(--sunken); border-radius: var(--radius); }
  button { min-height: 2.5rem; padding: 0 1rem; border: 0; border-radius: 4px; background: none; color: var(--muted); font-weight: 600; }
  button[aria-pressed='true'] { background: var(--action-tint); color: var(--text); box-shadow: inset 0 0 0 1px var(--action); }
  @media (max-width: 52rem) { .picker { display: flex; } button { flex: 1; } }
</style>

<script lang="ts">
  import { exclusionLabels, type GroupedExclusion } from './result-labels';

  /** Says what was left out. The ID is always shown, because it's what the export holds. */
  let { exclusion }: { exclusion: Omit<GroupedExclusion, 'policies'> } = $props();
</script>

{exclusionLabels[exclusion.kind]}
{#if exclusion.name}{exclusion.name}{/if}
{#if exclusion.size}({exclusion.size}){/if}
{#if exclusion.kind === 'guest'}{exclusion.value}{:else}<span class="code">{exclusion.value}</span>{/if}

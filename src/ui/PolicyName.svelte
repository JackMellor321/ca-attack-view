<script lang="ts">
  /** A policy's name on paper. Names are often joined with underscores, which browsers won't break a line at. */
  let { name }: { name: string } = $props();
</script>

{#each name.split(/(?<=_)/) as part, index}{#if index}<wbr />{/if}{part}{/each}

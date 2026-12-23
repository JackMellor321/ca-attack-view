<script lang="ts">
  /** Whether a policy is protecting anything. */
  let { label, on }: { label: string; on: boolean } = $props();
</script>

<span class={{ on }}>{label}</span>

<style>
  span { display: inline-flex; align-items: center; gap: 0.45rem; white-space: nowrap; }
  span::before { content: ''; width: 0.5rem; height: 0.5rem; border: 2px solid var(--line-strong); border-radius: 50%; }
  .on::before { background: var(--blocked); border-color: var(--blocked); }
</style>

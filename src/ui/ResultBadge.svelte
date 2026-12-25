<script lang="ts">
  import type { ResultKind } from '../attacks/assess';
  import { resultIcons } from './icons';

  let { kind, label }: { kind: ResultKind; label: string } = $props();
  const Icon = $derived(resultIcons[kind]);
</script>

<span class="badge {kind}"><Icon size={16} aria-hidden="true" />{label}</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.2rem 0.6rem 0.2rem 0.45rem;
    border-radius: var(--radius-small);
    font-size: 0.9375rem;
    font-weight: 650;
    line-height: 1.4;
  }
  .gets-through { color: var(--gets-through); background: var(--gets-through-tint); }
  .partial { color: var(--partial); background: var(--partial-tint); }
  .cant-tell { color: var(--cant-tell); background: var(--cant-tell-tint); }
  .blocked { color: var(--blocked); background: var(--blocked-tint); }
</style>

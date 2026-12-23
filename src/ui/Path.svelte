<script lang="ts">
  import type { ResultKind } from '../attacks/assess';

  /** The attack's path, drawn left to right against the wall of policies. */
  let { kind }: { kind: ResultKind } = $props();
</script>

<span class="path {kind}" aria-hidden="true">
  <span class="wall top"></span>
  <span class="wall bottom"></span>
  <span class="line in"></span>
  {#if kind === 'gets-through' || kind === 'partial'}<span class="line out"></span>{/if}
</span>

<style>
  .path { --gap: 0px; position: relative; display: block; min-height: 100%; }
  .gets-through { --gap: 11px; color: var(--gets-through); }
  .partial { --gap: 5px; color: var(--partial); }
  .cant-tell { color: var(--cant-tell); }
  .blocked { color: var(--blocked); }

  .wall { position: absolute; left: calc(50% - 5px); width: 10px; background: var(--wall); }
  .top { top: 0; bottom: calc(50% + var(--gap)); }
  .bottom { top: calc(50% + var(--gap)); bottom: 0; }
  /* The wall fades where the export can't show what's there. */
  .cant-tell .top { bottom: calc(50% + 14px); }
  .cant-tell .bottom { top: calc(50% + 14px); }
  .cant-tell::before {
    content: '';
    position: absolute;
    left: calc(50% - 5px);
    top: calc(50% - 14px);
    width: 10px;
    height: 28px;
    background: repeating-linear-gradient(var(--wall) 0 2px, transparent 2px 5px);
  }

  .line { position: absolute; top: calc(50% - 2px); height: 4px; background: currentColor; transform-origin: left; }
  .in { left: 0; right: calc(50% + 5px); animation: draw 320ms ease-out backwards; }
  .out { left: calc(50% - 5px); right: 8px; animation: draw 260ms 320ms ease-out backwards; }
  .out::after {
    content: '';
    position: absolute;
    right: -8px;
    top: -5px;
    border-left: 11px solid currentColor;
    border-block: 7px solid transparent;
  }
  .partial .out { height: 2px; top: calc(50% - 1px); background: repeating-linear-gradient(90deg, currentColor 0 5px, transparent 5px 9px); }
  .partial .out::after { top: -4px; border-left-width: 8px; border-block-width: 5px; }
  .cant-tell .in { background: repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 9px); }
  .blocked .in::after {
    content: '';
    position: absolute;
    right: 0;
    top: -7px;
    width: 5px;
    height: 18px;
    background: currentColor;
  }

  @keyframes draw { from { transform: scaleX(0); } }
  @media (prefers-reduced-motion: reduce) { .line { animation: none; } }
  @media print { .line { animation: none; } }
</style>

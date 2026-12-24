<script lang="ts">
  import type { Mark } from '../attacks/policy-grid';

  /** A piece of wall: whole, with a hole, half built or unclear. It's only an outline when the policy isn't on. */
  let { mark, on }: { mark: Mark; on: boolean } = $props();
</script>

<span class={['mark', mark, { off: !on }]} aria-hidden="true"><i></i><i></i></span>

<style>
  .mark { display: inline-flex; flex-direction: column; justify-content: flex-end; width: 0.875rem; height: 2rem; vertical-align: middle; color: var(--blocked); }
  i { display: block; flex: 1; border: 2px solid currentColor; background: currentColor; }
  .stops i:first-child { border-bottom: 0; }
  .stops i:last-child { border-top: 0; }
  .stops-except, .in-part { color: var(--partial); }
  .stops-except { gap: 0.3rem; }
  .in-part i { flex: 0 0 50%; }
  .in-part i:first-child { display: none; }
  .unclear { color: var(--cant-tell); }
  .unclear i { border: 0; background: repeating-linear-gradient(currentColor 0 2px, transparent 2px 5px); }
  .off { color: var(--line-strong); }
  .off:not(.unclear) i { background: none; }
  .none { justify-content: center; align-items: center; }
  .none i:first-child { flex: none; width: 4px; height: 4px; border: 0; border-radius: 50%; background: var(--line-strong); opacity: 0.6; }
  .none i:last-child { display: none; }
</style>

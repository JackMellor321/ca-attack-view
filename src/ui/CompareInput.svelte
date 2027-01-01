<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import FileCheck from '@lucide/svelte/icons/file-check';
  import Lock from '@lucide/svelte/icons/lock';
  import { onMount } from 'svelte';
  import type { Policy } from '../model/policy';
  import ExportLoader from './ExportLoader.svelte';
  import ScheduledExport from './ScheduledExport.svelte';

  type Side = 'older' | 'newer';
  type Export = { name: string; policies: Policy[] };
  interface Props {
    older: Export | null;
    newer: Export | null;
    errors: Record<Side, string | null>;
    /** Whether leaving goes back to a report. */
    fromReport: boolean;
    ontext: (side: Side, text: string, name: string) => void;
    onfile: (side: Side, file: File) => void;
    onclear: (side: Side) => void;
    onswap: () => void;
    oncompare: () => void;
    onback: () => void;
  }
  let { older, newer, errors, fromReport, ontext, onfile, onclear, onswap, oncompare, onback }: Props = $props();

  let title: HTMLHeadingElement;
  onMount(() => title.focus());
  const sides = $derived([
    { side: 'older' as const, heading: 'Older export', loaded: older },
    { side: 'newer' as const, heading: 'Newer export', loaded: newer },
  ]);
</script>

<div class="wrap page">
  <button type="button" class="button" onclick={onback}><ArrowLeft size={18} aria-hidden="true" />{fromReport ? 'Back to the report' : 'Back'}</button>
  <div class="intro">
    <h1 tabindex="-1" bind:this={title}>Compare two exports</h1>
    <p class="muted">Use two exports from the same tenant. You see which attack results changed, and which policy changes caused it.</p>
  </div>

  <div class="sides">
    {#each sides as { side, heading, loaded } (side)}
      <section class="panel" aria-labelledby="{side}-title">
        <h2 id="{side}-title">{heading}</h2>
        {#if loaded}
          <div class="loaded">
            <FileCheck size={28} aria-hidden="true" />
            <p class="name">{loaded.name}</p>
            <p class="muted">{loaded.policies.length} {loaded.policies.length === 1 ? 'policy' : 'policies'}</p>
            <button type="button" class="button" onclick={() => onclear(side)}>Use a different one<span class="visually-hidden"> for the {side} export</span></button>
          </div>
        {:else}
          <ExportLoader
            error={errors[side]}
            label="{side} export"
            submit="Use this"
            ontext={(text) => ontext(side, text, `Pasted ${side} export`)}
            onfile={(file) => onfile(side, file)}
          />
        {/if}
      </section>
    {/each}
  </div>

  <div class="buttons">
    <button type="button" class="button primary" disabled={!older || !newer} onclick={oncompare}>Compare exports</button>
    {#if older || newer}<button type="button" class="button" onclick={onswap}><ArrowLeftRight size={18} aria-hidden="true" />Swap older and newer</button>{/if}
  </div>
  <p class="private muted"><Lock size={16} aria-hidden="true" /><span>No data about your policies is collected. Both exports are read in this browser and never sent anywhere.</span></p>
  <ScheduledExport />
</div>

<style>
  .page { padding-block: 1.5rem 5rem; }
  .intro { display: grid; gap: 0.6rem; margin: 2rem 0 1.5rem; }
  h1 { font-size: clamp(1.75rem, 1.3rem + 1.8vw, 2.75rem); }
  .sides { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }
  section { padding: 1.5rem; }
  h2 { margin-bottom: 1rem; font-size: 1.25rem; }
  .loaded { display: grid; place-content: center; justify-items: center; gap: 0.5rem; min-height: 15rem; text-align: center; }
  .loaded > :global(svg) { color: var(--blocked); }
  .loaded .button { margin-top: 0.75rem; }
  .name { font-weight: 650; overflow-wrap: anywhere; }
  .buttons { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
  .button:disabled { opacity: 0.5; cursor: not-allowed; }
  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1.25rem; }
  @media (max-width: 52rem) {
    .sides { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
    section { padding: 1.25rem 1rem; }
    .loaded { min-height: 11rem; }
    .buttons .button { flex: 1 1 auto; }
  }
</style>

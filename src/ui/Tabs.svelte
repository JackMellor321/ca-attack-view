<script lang="ts" generics="Id extends string">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Keeps this set's element IDs apart from any other's. */
    name: string;
    label: string;
    tabs: { id: Id; title: string }[];
    current: Id;
    panel: Snippet<[Id]>;
  }
  let { name, label, tabs, current = $bindable(), panel }: Props = $props();
  let list: HTMLElement;

  export function show(id: Id) {
    current = id;
    list.querySelector<HTMLElement>(`#${name}-tab-${id}`)?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    const here = tabs.findIndex(({ id }) => id === current);
    const to = { ArrowRight: here + 1, ArrowLeft: here - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    show(tabs[(to + tabs.length) % tabs.length]!.id);
  }
</script>

<div class="tabs" role="tablist" tabindex="-1" aria-label={label} bind:this={list} {onkeydown}>
  {#each tabs as { id, title }}
    <button
      type="button"
      role="tab"
      id="{name}-tab-{id}"
      aria-controls="{name}-panel-{id}"
      aria-selected={id === current}
      tabindex={id === current ? 0 : -1}
      onclick={() => (current = id)}
    >{title}</button>
  {/each}
</div>
{#each tabs as { id }}
  <div role="tabpanel" id="{name}-panel-{id}" aria-labelledby="{name}-tab-{id}" hidden={id !== current}>{@render panel(id)}</div>
{/each}

<style>
  .tabs { display: flex; gap: 1.75rem; border-bottom: 1px solid var(--line); }
  button { min-height: 2.75rem; margin-bottom: -1px; padding: 0.6rem 0; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--muted); font-weight: 600; }
  button:hover { color: var(--text); }
  button[aria-selected='true'] { border-bottom-color: var(--action); color: var(--text); }
  @media (max-width: 40rem) { .tabs { justify-content: space-between; gap: 0.75rem; } button { font-size: 0.9375rem; } }
</style>

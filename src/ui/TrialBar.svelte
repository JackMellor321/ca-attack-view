<script lang="ts">
  /** Stays in view during a trial, because the policies and the results are far apart. */
  interface Props {
    changes: number;
    /** How many attacks now have a different result. */
    moved: number;
    headline: string;
    onundo: () => void;
  }
  let { changes, moved, headline, onundo }: Props = $props();
  let bar: HTMLElement;

  export function focus() {
    bar.focus();
  }
</script>

<section class="bar screen-only" aria-label="Changes you’re trying" tabindex="-1" bind:this={bar}>
  <div role="status">
    <p class="title">Trying {changes} {changes === 1 ? 'change' : 'changes'}</p>
    <p>{headline}. {moved === 0 ? 'No result has changed.' : `${moved} ${moved === 1 ? 'result has' : 'results have'} changed.`}</p>
  </div>
  <div class="buttons">
    <a class="button" href="#attacks">See results</a>
    <button type="button" class="button primary" onclick={onundo}>Undo {changes === 1 ? 'it' : 'all'}</button>
  </div>
</section>

<style>
  .bar {
    position: sticky;
    bottom: 1rem;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    margin-top: 2.5rem;
    padding: 0.9rem 1.1rem;
    background: var(--surface);
    border: 1px solid var(--action);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .title { font-weight: 650; }
  .buttons { display: flex; gap: 0.6rem; }
  @media (max-width: 40rem) {
    .bar { bottom: 0.5rem; padding: 0.75rem; }
    .buttons { width: 100%; }
    .button { flex: 1; }
  }
</style>

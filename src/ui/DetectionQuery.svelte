<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Detection } from '../attacks/detections';
  import CopyButton from './CopyButton.svelte';

  interface Props {
    detection: Detection;
    /** Ends "KQL query for", so it has to be different for every query on the page. */
    name: string;
    title?: string;
    /** How to read the results, when the query needs it. */
    children?: Snippet;
  }
  let { detection, name, title = 'What to look for', children }: Props = $props();
</script>

<section>
  <h3>{title}</h3>
  <p>{detection.finds} Run this in Microsoft Sentinel or Log Analytics.</p>
  {@render children?.()}
  <div class="query">
    <!-- Focusable so the keyboard can scroll long queries. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre tabindex="0" role="region" aria-label="KQL query for {name}"><code>{detection.query}</code></pre>
    <div class="copy"><CopyButton text={detection.query} label="Copy the query for {name}" /></div>
  </div>
  <dl>
    <div><dt>Watch for</dt><dd>{detection.watchFor}</dd></div>
    <div><dt>Needs</dt><dd>{detection.needs}</dd></div>
    <div>
      <dt>Sources</dt>
      <dd>
        {#each detection.sources as source, index}{index ? ', ' : ''}<a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>{/each}
      </dd>
    </div>
  </dl>
</section>

<style>
  section { min-width: 0; }
  h3 { margin-bottom: 0.3rem; }
  .query { display: grid; grid-template-columns: minmax(0, 1fr) auto; margin: 0.85rem 0 1rem; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  pre { margin: 0; padding: 1rem 1.1rem; max-height: 26rem; overflow: auto; font-family: var(--mono); font-size: 0.875rem; line-height: 1.6; border-radius: var(--radius-small); }
  code { font: inherit; }
  .copy { padding: 0.35rem; }
  dl { display: grid; gap: 0.4rem; }
  dl div { display: grid; grid-template-columns: 6rem minmax(0, 1fr); }
  dt { font-weight: 650; }
  dd { color: var(--muted); max-width: 68ch; }
  @media (max-width: 52rem) { dl div { grid-template-columns: minmax(0, 1fr); } dl { gap: 0.75rem; } }
</style>

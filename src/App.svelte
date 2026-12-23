<script lang="ts">
  import { version } from '../package.json';
  import { parseExport, type ParseOutcome } from './model/parse-export';
  import { smeExamples } from './samples/sme-examples';
  import sme from './samples/sme.json';
  import Results from './ui/Results.svelte';
  import Start from './ui/Start.svelte';
  import { theme } from './ui/theme.svelte';

  /** Far larger than any real export, and small enough not to freeze the page. */
  const MAX_FILE_BYTES = 20 * 1024 * 1024;

  type Loaded = Extract<ParseOutcome, { ok: true }> & { name: string; isSample: boolean };

  let loaded = $state.raw<Loaded | null>(null);
  let error = $state<string | null>(null);

  $effect(() => {
    document.documentElement.dataset.theme = theme.current;
  });

  function load(text: string, name: string, isSample = false) {
    const outcome = parseExport(text);
    error = outcome.ok ? null : outcome.error;
    if (!outcome.ok) return;
    loaded = { ...outcome, name, isSample };
    window.scrollTo(0, 0);
  }

  async function loadFile(file: File) {
    if (file.size > MAX_FILE_BYTES) {
      error = 'This file is over 20 MB, which is too large to be a policy export.';
      return;
    }
    try {
      load(await file.text(), file.name);
    } catch {
      error = 'The browser couldn’t read this file. Try choosing it again, or paste the JSON.';
    }
  }

  function close() {
    loaded = null;
    window.scrollTo(0, 0);
  }
</script>

<header>
  <span class="brand">CA Attack View</span>
  <button type="button" onclick={theme.toggle}>{theme.current === 'dark' ? 'Light mode' : 'Dark mode'}</button>
</header>

<main>
  {#if loaded}
    <Results
      name={loaded.name}
      policies={loaded.policies}
      warnings={loaded.warnings}
      examples={loaded.isSample ? smeExamples : null}
      onclose={close}
    />
  {:else}
    <Start
      {error}
      onsample={() => load(JSON.stringify(sme), 'Sample tenant: a typical small business', true)}
      ontext={load}
      onfile={loadFile}
    />
  {/if}
</main>

<footer>
  <p>Version {version}. In development.</p>
  <p>Not affiliated with Microsoft.</p>
</footer>

<style>
  header, main, footer { max-width: 74rem; margin: 0 auto; padding: 0 1.5rem; }
  header { display: flex; justify-content: space-between; align-items: center; padding-block: 1.25rem; }
  .brand { font-size: 1.1875rem; font-weight: 700; }
  header button { min-height: 2.75rem; padding: 0 0.25rem; border: 0; background: none; text-decoration: underline; text-underline-offset: 0.18em; }
  main { padding-block: 2.5rem 4rem; }
  footer { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; padding-block: 1.5rem; border-top: 1px solid var(--line); color: var(--muted); font-size: 0.9375rem; }
  @media (max-width: 52rem) { header, main, footer { padding-inline: 1rem; } main { padding-block-start: 1.25rem; } }
</style>

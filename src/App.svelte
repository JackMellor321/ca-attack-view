<script lang="ts">
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { version } from '../package.json';
  import { countReport } from './count-report';
  import { parseExport, type ParseOutcome } from './model/parse-export';
  import { samples, type Sample } from './samples/samples';
  import Results from './ui/Results.svelte';
  import Start from './ui/Start.svelte';
  import { theme } from './ui/theme.svelte';

  /** Far larger than any real export, and small enough not to freeze the page. */
  const MAX_FILE_BYTES = 20 * 1024 * 1024;

  type Loaded = Extract<ParseOutcome, { ok: true }> & { name: string; sample: Sample | null };

  let loaded = $state.raw<Loaded | null>(null);
  let error = $state<string | null>(null);
  let countReports = $state(true);

  $effect(() => {
    document.documentElement.dataset.theme = theme.current;
  });

  function load(text: string, name: string, sample: Sample | null = null) {
    const outcome = parseExport(text);
    error = outcome.ok ? null : outcome.error;
    if (!outcome.ok) return;
    loaded = { ...outcome, name, sample };
    if (!sample && countReports) countReport();
    window.scrollTo(0, 0);
  }

  function loadSample(id: Sample['id']) {
    const sample = samples.find((candidate) => candidate.id === id);
    if (sample) load(JSON.stringify(sample.data), `${sample.name} sample tenant`, sample);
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

<!-- Browsers use the title as the name of a saved PDF. -->
<svelte:head><title>{loaded ? 'Conditional Access attack report' : 'Conditional Access policy attack checker | CA Attack View'}</title></svelte:head>

<header class="screen-only">
  <div class="wrap">
    <a class="brand" href="/" aria-label="CA Attack View, start page"><img src="/favicon.svg" alt="" width="30" height="30" />CA Attack View</a>
    <nav aria-label="On this page">
      {#if loaded}
        <a href="#attacks">Attacks</a>
        <a href="#policies">Policies</a>
        <a href="#limits">Limits</a>
      {:else}
        <a href="#check">Check policies</a>
        <a href="#covers">Attacks</a>
      {/if}
    </nav>
    <button type="button" class="theme" onclick={theme.toggle} aria-label={theme.current === 'dark' ? 'Use light mode' : 'Use dark mode'}>
      {#if theme.current === 'dark'}<Sun size={20} aria-hidden="true" />{:else}<Moon size={20} aria-hidden="true" />{/if}
    </button>
  </div>
</header>

<main>
  {#if loaded}
    <!-- Switching sample starts the report afresh, with no filter and nothing open. -->
    {#key loaded}
      <Results
        name={loaded.name}
        policies={loaded.policies}
        warnings={loaded.warnings}
        sample={loaded.sample}
        onsample={loadSample}
        onclose={close}
      />
    {/key}
  {:else}
    <Start
      {error}
      bind:countReports
      onsample={loadSample}
      ontext={(text, name) => load(text, name)}
      onfile={loadFile}
    />
  {/if}
</main>

<footer class={{ 'screen-only': loaded }}>
  <div class="wrap">
    <div>
      <p class="name">CA Attack View</p>
      <p>Version {version}. Not affiliated with Microsoft or MITRE.</p>
      <p>Visits and opened reports are counted without cookies. Your export never leaves your browser.</p>
    </div>
    <ul>
      <li><a href="/company" target="_blank" rel="noopener noreferrer">Add your company name</a></li>
      <li><a href="https://learn.microsoft.com/en-us/entra/identity/conditional-access/overview" target="_blank" rel="noopener noreferrer">Conditional Access on Microsoft Learn</a></li>
      <li><a href="https://attack.mitre.org/" target="_blank" rel="noopener noreferrer">MITRE ATT&amp;CK</a></li>
    </ul>
  </div>
</footer>

<style>
  header { position: sticky; top: 0; z-index: 1; background: var(--surface); border-bottom: 1px solid var(--line); }
  header .wrap { display: flex; align-items: center; gap: 2rem; min-height: 4rem; }
  .brand { display: flex; align-items: center; gap: 0.65rem; font-size: 1.0625rem; font-weight: 700; letter-spacing: -0.01em; text-decoration: none; white-space: nowrap; }
  nav { display: flex; gap: 0.25rem; }
  nav a { padding: 0.5rem 0.75rem; border-radius: var(--radius-small); color: var(--muted); font-weight: 550; text-decoration: none; }
  nav a:hover { color: var(--text); background: var(--sunken); }
  .theme { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; margin-left: auto; border: 0; border-radius: var(--radius-small); background: none; color: var(--muted); }
  .theme:hover { color: var(--text); background: var(--sunken); }

  footer { border-top: 1px solid var(--line); background: var(--surface); color: var(--muted); font-size: 0.9375rem; }
  footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem 3rem; padding-block: 2rem; }
  .name { color: var(--text); font-weight: 650; }
  footer ul { display: flex; flex-wrap: wrap; gap: 0.35rem 1.5rem; padding: 0; list-style: none; }
  @media (max-width: 40rem) { nav { display: none; } }
</style>

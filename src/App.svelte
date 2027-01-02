<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { version } from '../package.json';
  import { flushSync, onMount } from 'svelte';
  import { attackFromAddress } from './attacks/link';
  import { countReport } from './count-report';
  import { noExtraFiles, parseExtraFile, type ExtraFiles } from './model/extra-files';
  import { parseExport, type ParseOutcome } from './model/parse-export';
  import { MOST_FILES, readTogether, type NamedText } from './model/read-together';
  import { readText } from './model/read-text';
  import type { Attack } from './attacks/catalogue';
  import { sampleAddress, sampleComparison, sampleFromAddress, samples, type Sample, type SampleLink } from './samples/samples';
  import Compare from './ui/Compare.svelte';
  import CompareInput from './ui/CompareInput.svelte';
  import Results from './ui/Results.svelte';
  import Start from './ui/Start.svelte';
  import { theme } from './ui/theme.svelte';

  /** Far larger than any real export, and small enough not to freeze the page. */
  const MAX_FILE_BYTES = 20 * 1024 * 1024;

  type Export = Extract<ParseOutcome, { ok: true }> & { name: string };
  /** The extra files are kept apart from the policies, so a comparison uses the export alone. */
  type Loaded = Export & { sample: Sample | null; extras: ExtraFiles; openAt: Attack | null };
  type Side = 'older' | 'newer';
  interface Comparing {
    older: Export | null;
    newer: Export | null;
    errors: Record<Side, string | null>;
    /** Whether to show the comparison, not the page for choosing the exports. */
    shown: boolean;
    fictional: boolean;
  }

  let loaded = $state.raw<Loaded | null>(null);
  /** The report being read stays in `loaded`, so leaving the comparison goes back to it. */
  let comparing = $state.raw<Comparing | null>(null);
  /** The attack a link named. The first report opened from that page opens at it. */
  let attack = $state.raw<Attack | null>(null);
  let error = $state<string | null>(null);
  let extraError = $state<string | null>(null);
  let countReports = $state(true);

  /** What one entry in the browser's history shows. Exports stay in this tab's memory, so a reload forgets them. */
  type View = { loaded: Loaded | null; comparing: Comparing | null; attack?: Attack | null };
  const views = new Map<string, View>();
  let currentView = '';

  function addressOf({ loaded, comparing }: View): string {
    const link: SampleLink | null = comparing?.shown && comparing.fictional ? 'comparison' : comparing ? null : loaded?.sample?.id ?? null;
    return link ? sampleAddress(link) : location.pathname;
  }

  /** Moves to another page, so that Back returns to this one. */
  function go(view: View) {
    ({ loaded, comparing, attack = null } = view);
    extraError = null;
    remember(view);
    history.pushState({ view: currentView }, '', addressOf(view));
    window.scrollTo(0, 0);
  }

  function remember(view: View) {
    // Entries from before a reload are still in the history, so a plain count could match the wrong one.
    currentView = `${performance.timeOrigin}-${views.size}`;
    views.set(currentView, view);
  }

  /** Changes the comparison without leaving the page. */
  function change(next: Comparing) {
    comparing = next;
    views.set(currentView, { loaded, comparing });
  }

  function viewFromAddress(): View {
    const link = sampleFromAddress(location.search);
    if (link === 'comparison') return { loaded: null, comparing: fictionalComparison() };
    const attack = attackFromAddress(location.search);
    return link ? { loaded: openSample(link, attack), comparing: null } : { loaded: null, comparing: null, attack };
  }

  onMount(() => {
    const view = viewFromAddress();
    ({ loaded, comparing, attack = null } = view);
    remember(view);
    history.replaceState({ view: currentView }, '');
  });

  function onpopstate({ state }: PopStateEvent) {
    if (typeof state?.view !== 'string') {
      // A link to a heading on this page, which the browser has already followed.
      history.replaceState({ view: currentView }, '');
      return;
    }
    if (state.view === currentView) return;
    const known = views.get(state.view);
    const view = known ?? viewFromAddress();
    currentView = state.view;
    views.set(currentView, view);
    // The browser restores the scroll position next, so the page has to be its full height by then.
    extraError = null;
    flushSync(() => ({ loaded, comparing, attack = null } = view));
  }

  $effect(() => {
    document.documentElement.dataset.theme = theme.current;
  });

  function load(files: NamedText[]) {
    const outcome = readTogether(files);
    error = outcome.ok ? null : outcome.error;
    if (!outcome.ok) return;
    go({ loaded: { ...outcome, sample: null, openAt: attack }, comparing: null });
    if (countReports) countReport();
  }

  function openSample(id: Sample['id'], openAt: Attack | null): Loaded | null {
    const sample = samples.find((candidate) => candidate.id === id);
    const outcome = sample && parseExport(JSON.stringify(sample.data));
    return outcome?.ok ? { ...outcome, name: `${sample!.name} sample tenant`, sample: sample!, extras: noExtraFiles, openAt } : null;
  }

  const loadSample = (id: Sample['id']) => go({ loaded: openSample(id, attack), comparing: null });

  async function readFile(file: File, use: (text: string) => void, refuse: (error: string) => void) {
    if (file.size > MAX_FILE_BYTES) {
      refuse('This file is over 20 MB, which is too large to be a policy export.');
      return;
    }
    let text: string;
    try {
      text = readText(await file.arrayBuffer());
    } catch {
      refuse('The browser couldn’t read this file. Try choosing it again, or paste the JSON.');
      return;
    }
    use(text);
  }

  async function loadFiles(files: File[]) {
    const read: NamedText[] = [];
    let problem: string | null = null;
    // One more than the limit is enough for the check on how many there are.
    for (const file of files.slice(0, MOST_FILES + 1)) {
      await readFile(file, (text) => read.push({ name: file.name, text }), (reason) => (problem ??= files.length > 1 ? `${file.name}: ${reason}` : reason));
    }
    if (problem) error = problem;
    else load(read);
  }

  /** Changes the report without leaving the page. */
  function setExtras(extras: ExtraFiles) {
    if (!loaded) return;
    extraError = null;
    loaded = { ...loaded, extras };
    views.set(currentView, { loaded, comparing });
  }

  function loadExtra(text: string) {
    if (!loaded) return;
    const outcome = parseExtraFile(text, loaded.policies);
    if (outcome.ok) setExtras({ ...loaded.extras, ...outcome.extra });
    else extraError = outcome.error;
  }

  function loadExtraFile(file: File) {
    const report = loaded?.policies;
    // A file can finish loading after the visitor has moved to another report.
    const current = () => loaded?.policies === report;
    readFile(file, (text) => current() && loadExtra(text), (problem) => current() && (extraError = problem));
  }

  const removeExtra = (kind: keyof ExtraFiles) => loaded && setExtras({ ...loaded.extras, [kind]: null });

  function startComparing() {
    go({ loaded, comparing: { older: null, newer: loaded, errors: { older: null, newer: null }, shown: false, fictional: false } });
  }

  function setSide(side: Side, value: Export | null, problem: string | null = null) {
    // A file can finish loading after the visitor has left the page.
    if (!comparing) return;
    change({ ...comparing, [side]: value, errors: { ...comparing.errors, [side]: problem } });
  }

  function loadSide(side: Side, text: string, name: string) {
    const outcome = parseExport(text);
    if (outcome.ok) setSide(side, { ...outcome, name });
    else setSide(side, null, outcome.error);
  }

  const loadSideFile = (side: Side, file: File) =>
    readFile(file, (text) => loadSide(side, text, file.name), (problem) => setSide(side, null, problem));

  function showComparison(shown: boolean) {
    if (!comparing) return;
    go({ loaded, comparing: { ...comparing, shown } });
  }

  function swapSides() {
    if (!comparing) return;
    const { older, newer, errors } = comparing;
    change({ ...comparing, older: newer, newer: older, errors: { older: errors.newer, newer: errors.older } });
  }

  function fictionalComparison(): Comparing {
    const read = ({ name, data }: { name: string; data: unknown }): Export | null => {
      const outcome = parseExport(JSON.stringify(data));
      return outcome.ok ? { ...outcome, name } : null;
    };
    return {
      older: read(sampleComparison.older), newer: read(sampleComparison.newer),
      errors: { older: null, newer: null }, shown: true, fictional: true,
    };
  }

  const compareSamples = () => go({ loaded, comparing: fictionalComparison() });
  const stopComparing = () => go({ loaded, comparing: null });
  const close = () => go({ loaded: null, comparing: null });
</script>

<svelte:window {onpopstate} />

<!-- Browsers use the title as the name of a saved PDF. -->
<svelte:head><title>{comparing?.shown ? 'Conditional Access comparison' : comparing ? 'Compare two Conditional Access exports' : loaded ? 'Conditional Access attack report' : 'Conditional Access policy attack checker | CA Attack View'}</title></svelte:head>

<header class="screen-only">
  <div class="wrap">
    <a class="brand" href="/" aria-label="CA Attack View, start page"><img src="/favicon.svg" alt="" width="30" height="30" />CA Attack View</a>
    <nav aria-label="On this page">
      {#if comparing}
        {#if comparing.shown}
          <a href="#attacks">Attacks</a>
          <a href="#policies">Policies</a>
          <a href="#limits">Limits</a>
        {/if}
      {:else if loaded}
        <a href="#attacks">Attacks</a>
        <a href="#policies">Policies</a>
        <a href="#limits">Limits</a>
      {:else}
        <a href="#check">Check policies</a>
        <a href="#covers">Attacks</a>
      {/if}
    </nav>
    <!-- A new tab, because leaving this page would lose an open report. -->
    <a class="way-in" href="https://way-in.mellorsec.co.uk/" target="_blank" rel="noopener noreferrer" aria-label="Way In, how these attacks work (opens in a new tab)">Way In<ArrowUpRight size={16} aria-hidden="true" /></a>
    <a class="button company" href="/company" target="_blank" rel="noopener noreferrer">Add your company name</a>
    <button type="button" class="theme" onclick={theme.toggle} aria-label={theme.current === 'dark' ? 'Use light mode' : 'Use dark mode'}>
      {#if theme.current === 'dark'}<Sun size={20} aria-hidden="true" />{:else}<Moon size={20} aria-hidden="true" />{/if}
    </button>
  </div>
</header>

<main>
  {#if comparing?.shown && comparing.older && comparing.newer}
    <!-- Swapping starts it afresh, with nothing open. -->
    {#key comparing}
      <Compare
        older={comparing.older}
        newer={comparing.newer}
        fictional={comparing.fictional}
        onswap={swapSides}
        onback={() => (comparing?.fictional ? stopComparing() : showComparison(false))}
      />
    {/key}
  {:else if comparing}
    <CompareInput
      older={comparing.older}
      newer={comparing.newer}
      errors={comparing.errors}
      fromReport={loaded !== null}
      ontext={loadSide}
      onfile={loadSideFile}
      onclear={(side) => setSide(side, null)}
      onswap={swapSides}
      oncompare={() => showComparison(true)}
      onback={stopComparing}
    />
  {:else if loaded}
    <!-- Switching sample starts the report afresh, with no filter and nothing open. -->
    {#key loaded.policies}
      <Results
        name={loaded.name}
        policies={loaded.policies}
        warnings={loaded.warnings}
        sample={loaded.sample}
        openAt={loaded.openAt?.id}
        onsample={loadSample}
        onclose={close}
        oncompare={startComparing}
        extras={loaded.extras}
        {extraError}
        onextratext={loadExtra}
        onextrafile={loadExtraFile}
        onremoveextra={removeExtra}
      />
    {/key}
  {:else}
    <Start
      {error}
      {attack}
      bind:countReports
      onsample={loadSample}
      ontext={(text, name) => load([{ text, name }])}
      onfiles={loadFiles}
      oncompare={startComparing}
      onsamplecomparison={compareSamples}
    />
  {/if}
</main>

<footer class={{ 'screen-only': loaded || comparing }}>
  <div class="wrap">
    <div>
      <p class="name">CA Attack View</p>
      <p>Version {version}. Not affiliated with Microsoft or MITRE.</p>
      <p>Visits and opened reports are counted without cookies. Your export never leaves your browser.</p>
    </div>
    <ul>
      <li><a href="https://way-in.mellorsec.co.uk/" target="_blank" rel="noopener noreferrer">Way In: how these attacks work</a></li>
      <li><a href="/company" target="_blank" rel="noopener noreferrer">Add your company name</a></li>
      <li><a href="https://learn.microsoft.com/en-us/entra/identity/conditional-access/overview" target="_blank" rel="noopener noreferrer">Conditional Access on Microsoft Learn</a></li>
      <li><a href="https://attack.mitre.org/" target="_blank" rel="noopener noreferrer">MITRE ATT&amp;CK</a></li>
    </ul>
  </div>
</footer>

<style>
  header { position: sticky; top: 0; z-index: 1; background: var(--bg); border-bottom: 1px solid var(--line); }
  header .wrap { display: flex; align-items: center; gap: 0.75rem; min-height: 4rem; }
  .brand { display: flex; align-items: center; gap: 0.65rem; color: var(--text); font-family: var(--display); font-size: 1.25rem; font-weight: 800; letter-spacing: -0.01em; text-decoration: none; white-space: nowrap; }
  .brand:hover { color: var(--text); }
  nav { display: flex; gap: 0.25rem; margin-left: auto; }
  nav a, .way-in { padding: 0.5rem 0.75rem; border-radius: var(--radius-small); color: var(--muted); font-weight: 550; text-decoration: none; }
  .way-in { display: flex; align-items: center; gap: 0.25rem; white-space: nowrap; }
  nav a:hover, .way-in:hover { color: var(--text); }
  .company { min-height: 2.5rem; }
  .theme { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border: 0; border-radius: var(--radius-small); background: none; color: var(--muted); }
  .theme:hover { color: var(--text); background: var(--surface); }

  footer { border-top: 1px solid var(--line); color: var(--muted); font-size: 0.9375rem; }
  footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem 3rem; padding-block: 2rem; }
  .name { color: var(--text); font-weight: 650; }
  footer ul { display: flex; flex-wrap: wrap; gap: 0.35rem 1.5rem; padding: 0; list-style: none; }
  @media (max-width: 64rem) { .company { display: none; } }
  @media (max-width: 48rem) { nav { display: none; } .way-in { margin-left: auto; } }
  @media (max-width: 40rem) {
    header .wrap { gap: 0.25rem; }
    .brand { gap: 0.4rem; font-size: 0.9375rem; }
    .brand img { width: 1.5rem; height: 1.5rem; }
    .way-in { padding-inline: 0.25rem; }
    .way-in :global(svg) { display: none; }
    .theme { margin-right: -0.75rem; }
  }
  /* Too narrow for all three. The footer has the link too. */
  @media (max-width: 22rem) { .way-in { display: none; } .theme { margin-left: auto; } }
</style>

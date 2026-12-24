<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import FileCheck from '@lucide/svelte/icons/file-check';
  import Lock from '@lucide/svelte/icons/lock';
  import type { Attack } from '../attacks/catalogue';
  import type { ExtraFiles } from '../model/extra-files';
  import type { Policy } from '../model/policy';
  import type { AttackResult } from '../model/result';
  import CopyButton from './CopyButton.svelte';
  import ExportLoader from './ExportLoader.svelte';
  import { describeAdded, extraRequests, whatExtrasAdd } from './extra-content';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  /** An optional extra. The report works without it, so it stays closed until someone wants it. */
  interface Props {
    extras: ExtraFiles;
    /** As exported, without anything from the extra files. */
    policies: Policy[];
    /** What the files changed. */
    moves: { attack: Attack; from: AttackResult; to: AttackResult }[];
    error: string | null;
    ontext: (text: string) => void;
    onfile: (file: File) => void;
    onremove: (kind: keyof ExtraFiles) => void;
  }
  let { extras, policies, moves, error, ontext, onfile, onremove }: Props = $props();

  const added = $derived(describeAdded(extras, policies));
</script>

<section id="extras" aria-labelledby="extras-title">
  <details class="panel">
    <summary>
      <h2 id="extras-title">Add extra files <span class="optional">Optional</span></h2>
      <span class="muted">{added.length ? `Added: ${added.map(({ title }) => title.toLowerCase()).join(' and ')}` : 'Say what your named locations and authentication strengths contain.'}</span>
    </summary>

    <div class="body">
      <div class="load">
        <div aria-live="polite">
          {#if added.length}
            <ul class="added">
              {#each added as { kind, title, text }}
                <li>
                  <FileCheck size={22} aria-hidden="true" />
                  <div><h3>{title}</h3><p class="muted">{text}</p></div>
                  <button type="button" class="button" onclick={() => onremove(kind)}>Remove<span class="visually-hidden"> {title.toLowerCase()}</span></button>
                </li>
              {/each}
            </ul>
            {#if moves.length}
              <h3>What changed</h3>
              <ul class="moves">
                {#each moves as { attack, from, to }}
                  <li>
                    <span class="attack">{attack.name}</span>
                    <span class="move">
                      <ResultBadge kind={from.result} label={resultName(from)} />
                      <ArrowRight size={16} aria-hidden="true" /><span class="visually-hidden">is now</span>
                      <ResultBadge kind={to.result} label={resultName(to)} />
                    </span>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="same">No attack result changed.{#if extras.locations} Where a policy depends on location, the report now says which places it covers.{/if}</p>
            {/if}
          {/if}
        </div>
        <ExportLoader {error} label="extra files" submit="Add to the report" compact {ontext} {onfile} />
        <p class="private muted"><Lock size={16} aria-hidden="true" /><span>These files are read in this browser and never sent anywhere.</span></p>
      </div>

      <div class="steps">
        <h3>Would it help here?</h3>
        <ul class="help">{#each whatExtrasAdd(policies) as line}<li>{line}</li>{/each}</ul>
        <h3>How to get them</h3>
        <p>Run either request in Graph Explorer the same way as your export, then add one response at a time. The page works out which it is.</p>
        {#each extraRequests as { title, request, command }}
          <div class="request">
            <h4>{title}</h4>
            <span class="copy"><span class="code">{#each request.split(/(?<=\/)/) as part}{part}<wbr />{/each}</span><CopyButton text={request} label="Copy the {title.toLowerCase()} request" /></span>
            <details>
              <summary>PowerShell</summary>
              <span class="copy"><span class="code">{command}</span><CopyButton text={command} label="Copy the {title.toLowerCase()} command" /></span>
            </details>
          </div>
        {/each}
      </div>
    </div>
  </details>
</section>

<style>
  section { margin-top: 1.5rem; }
  section > details { overflow: hidden; }
  section > details > summary { padding: 1.1rem 1.5rem; cursor: pointer; }
  section > details > summary > .muted { display: block; margin-left: 1.05rem; }
  h2 { display: inline; font-size: 1.125rem; letter-spacing: -0.01em; }
  .optional { margin-left: 0.35rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: var(--sunken); color: var(--muted); font-size: 0.8125rem; font-weight: 600; letter-spacing: 0; vertical-align: 0.1em; }
  .body { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); border-top: 1px solid var(--line); }
  .load { padding: 1.5rem; }
  .steps { display: grid; gap: 0.75rem; align-content: start; padding: 1.5rem; background: var(--sunken); border-left: 1px solid var(--line); }
  .help { display: grid; gap: 0.4rem; margin-bottom: 0.5rem; padding-left: 1.2rem; }

  .added, .moves { padding: 0; list-style: none; }
  .added li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.75rem; align-items: center; padding-bottom: 1rem; }
  .added li > :global(svg) { color: var(--blocked); }
  .moves { margin: 0.5rem 0 1.5rem; }
  .moves li { display: grid; gap: 0.3rem; padding: 0.7rem 0; border-top: 1px solid var(--line); }
  .attack { font-weight: 600; }
  .move { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.6rem; }
  .same { margin-bottom: 1.5rem; }
  .private { display: flex; align-items: center; gap: 0.5rem; margin-top: 1rem; }

  h4 { margin: 0 0 0.35rem; font-size: 0.9375rem; font-weight: 650; }
  .request summary { margin-top: 0.4rem; color: var(--muted); font-size: 0.9375rem; cursor: pointer; }
  .copy { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-small); }
  .copy .code { padding: 0.6rem 0.75rem; line-height: 1.45; }
  .request details .copy { margin-top: 0.4rem; }

  @media (max-width: 52rem) {
    section > details > summary { padding: 1rem; }
    .body { grid-template-columns: minmax(0, 1fr); }
    .load, .steps { padding: 1.25rem 1rem; }
    .steps { border-left: 0; border-top: 1px solid var(--line); }
  }
</style>

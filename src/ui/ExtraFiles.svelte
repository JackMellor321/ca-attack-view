<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import FileCheck from '@lucide/svelte/icons/file-check';
  import FilePlus from '@lucide/svelte/icons/file-plus';
  import Lock from '@lucide/svelte/icons/lock';
  import { tick, untrack } from 'svelte';
  import type { Attack } from '../attacks/catalogue';
  import type { ExtraFiles } from '../model/extra-files';
  import type { Policy } from '../model/policy';
  import type { AttackResult } from '../model/result';
  import CopyButton from './CopyButton.svelte';
  import ExportLoader from './ExportLoader.svelte';
  import { confirmation, describeAdded, extraRequests, groupScript, invitation, whatExtrasAdd } from './extra-content';
  import { resultName } from './result-labels';
  import ResultBadge from './ResultBadge.svelte';

  /** An optional extra. The report works without it, so it stays closed, but it stands out when a file could change a result. */
  interface Props {
    extras: ExtraFiles;
    /** As exported, without anything from the extra files. */
    policies: Policy[];
    /** The results as they stand, with anything the extra files add. */
    results: AttackResult[];
    /** What the files changed. */
    moves: { attack: Attack; from: AttackResult; to: AttackResult }[];
    error: string | null;
    ontext: (text: string) => void;
    onfile: (file: File) => void;
    onremove: (kind: keyof ExtraFiles) => void;
  }
  let { extras, policies, results, moves, error, ontext, onfile, onremove }: Props = $props();

  const added = $derived(describeAdded(extras, policies));
  const script = $derived(groupScript(policies));
  const invite = $derived(invitation(extras, policies, results));
  const done = $derived(added.length ? confirmation(added, moves.length) : null);

  let open = $state(false);
  let summary: HTMLElement;

  /** Opens the panel and moves to it, for links from elsewhere in the report. */
  export function reveal() {
    open = true;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView();
  }

  // The confirmation appears above the upload box, where it's easy to miss, so a new file moves the visitor up to it.
  let before = untrack(() => extras);
  $effect(() => {
    const isNew = Object.entries(extras).some(([kind, file]) => file && file !== before[kind as keyof ExtraFiles]);
    before = extras;
    if (isNew) tick().then(reveal);
  });
</script>

<section id="extras" aria-labelledby="extras-title">
  <details class={['panel', { missing: invite.missing, done: done && !invite.missing }]} bind:open>
    <summary bind:this={summary}>
      <span class="icon">{#if added.length && !invite.missing}<FileCheck size={22} aria-hidden="true" />{:else}<FilePlus size={22} aria-hidden="true" />{/if}</span>
      <div>
        <h2 id="extras-title">{done && !invite.missing ? done.title : invite.title}{#if !done || invite.missing}{' '}<span class="optional">Optional</span>{/if}</h2>
        <span class="about">{#if done}<strong>{done.text}</strong>{/if}{#if !done || invite.missing}{' '}{invite.text}{/if}</span>
      </div>
      <!-- Looks like a button, but the whole summary is what opens the panel. -->
      <span class={['button', { primary: invite.missing && !open }]} aria-hidden="true">{open ? 'Close' : added.length && !invite.missing ? 'View files' : 'Add files'}</span>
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
              <p class="same">No attack result changed.{#if extras.locations}{' '}Where a policy depends on location, the report now says which places it covers.{/if}{#if extras.groups}{' '}The report now names your groups.{/if}</p>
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
        <p>Get them the same way as your export, then add one file at a time. The page works out which it is.</p>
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
        {#if script}
          <div class="request">
            <h4>Groups</h4>
            <p>Graph counts one group at a time, so this needs PowerShell. It saves each group’s name and number of users, and never who they are. It asks for the GroupMember.Read.All permission.</p>
            <details>
              <summary>PowerShell</summary>
              <span class="copy"><span class="code script">{script}</span><CopyButton text={script} label="Copy the groups script" /></span>
            </details>
          </div>
        {/if}
      </div>
    </div>
  </details>
</section>

<style>
  section { margin-top: 1.5rem; }
  section > details { overflow: hidden; }
  section > details > summary { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; padding: 1.1rem 1.5rem; list-style: none; cursor: pointer; }
  section > details > summary::-webkit-details-marker { display: none; }
  section > details > summary:focus-visible { outline-offset: -3px; }
  section > details > summary:hover .button:not(.primary) { background: var(--action-tint); }
  section > details > summary:hover .button.primary { background: var(--action-hover); border-color: var(--action-hover); }
  .icon { display: grid; place-content: center; width: 2.75rem; height: 2.75rem; border-radius: var(--radius-small); background: var(--action-tint); color: var(--action); }
  .about { display: block; max-width: 75ch; margin-top: 0.2rem; color: var(--muted); }
  .done { border-color: var(--blocked); }
  .done > summary { background: var(--blocked-tint); }
  .done .icon { background: var(--blocked); color: var(--surface); }
  .done .about { color: var(--text); }
  .missing { border-color: var(--action); }
  .missing > summary { background: var(--action-tint); }
  .missing .icon { background: var(--action); color: var(--action-text); }
  .missing .about { color: var(--text); }
  .missing .optional { background: var(--surface); }
  h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; font-size: 1.125rem; letter-spacing: -0.01em; }
  .optional { padding: 0.1rem 0.5rem; border-radius: 999px; background: var(--sunken); color: var(--muted); font-size: 0.8125rem; font-weight: 600; letter-spacing: 0; }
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
  .script { max-height: 16rem; overflow: auto; white-space: pre-wrap; }
  .request details .copy { margin-top: 0.4rem; }

  @media (max-width: 52rem) {
    section > details > summary { grid-template-columns: auto minmax(0, 1fr); align-items: start; padding: 1rem; }
    section > details > summary > .button { grid-column: 1 / -1; margin-top: 0.35rem; }
    .body { grid-template-columns: minmax(0, 1fr); }
    .load, .steps { padding: 1.25rem 1rem; }
    .steps { border-left: 0; border-top: 1px solid var(--line); }
  }
</style>

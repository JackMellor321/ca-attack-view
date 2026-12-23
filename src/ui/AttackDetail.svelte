<script lang="ts">
  import type { Attack } from '../attacks/catalogue';
  import type { AttackResult } from '../model/result';
  import { effectLabels, exclusionLabels } from './result-labels';

  let { attack, result }: { attack: Attack; result: AttackResult } = $props();

  const checkedOn = $derived(
    new Date(`${result.lastChecked}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' }),
  );
</script>

<div class="detail">
  <section>
    <h3>How the attack works</h3>
    <p>{attack.how}</p>
  </section>

  <section>
    <h3>What to do</h3>
    <p>{result.fix}</p>
  </section>

  <section>
    <h3>Policies involved</h3>
    {#if result.policies.length}
      <ul>
        {#each result.policies as policy}
          <li><span class="name">{policy.name}</span><span class="note">{effectLabels[policy.effect]}</span></li>
        {/each}
      </ul>
    {:else}
      <p>No policy in the export deals with this attack.</p>
    {/if}
  </section>

  <section>
    <h3>Exclusions</h3>
    {#if result.exclusions.length}
      <ul>
        {#each result.exclusions as exclusion}
          <li>
            <span class="name id">{exclusionLabels[exclusion.kind]} {exclusion.value}</span>
            <span class="note">Left out of {exclusion.policyName}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p>None in the policies involved.</p>
    {/if}
  </section>

  {#if result.cannotVerify.length}
    <section>
      <h3>What the export can’t show</h3>
      <ul class="plain">
        {#each result.cannotVerify as item}<li>{item}</li>{/each}
      </ul>
    </section>
  {/if}

  <section>
    <h3>Sources</h3>
    <ul class="plain">
      {#each result.sources as source}
        <li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a> on Microsoft Learn</li>
      {/each}
      {#each attack.techniques as technique}
        <li>
          <a href="https://attack.mitre.org/techniques/{technique.id.replace('.', '/')}/" target="_blank" rel="noopener noreferrer">
            {technique.id} {technique.name}
          </a> on MITRE ATT&amp;CK
        </li>
      {/each}
    </ul>
    <p class="note">Microsoft sources last checked on {checkedOn}.</p>
  </section>
</div>

<style>
  .detail {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr));
    gap: 1.75rem 2.5rem;
    padding: 1.5rem;
    background: var(--sunken);
    border-top: 1px solid var(--line);
  }
  section { min-width: 0; }
  h3 { margin-bottom: 0.35rem; }
  ul { padding: 0; list-style: none; display: grid; gap: 0.6rem; }
  .plain { gap: 0.35rem; }
  .name { display: block; overflow-wrap: anywhere; }
  .id { font-variant-numeric: tabular-nums; }
  .note { color: var(--muted); font-size: 0.9375rem; overflow-wrap: anywhere; }
  p.note { margin-top: 0.5rem; }
</style>

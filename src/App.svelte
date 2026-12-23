<script lang="ts">
  import { version } from '../package.json';

  const title = 'CA Attack View';
</script>

<main>
  <h1>{title}</h1>
  <p>Which attacks do your Conditional Access policies stop?</p>
  <p class="status">In development. The first attack, legacy authentication, is being built.</p>
  <footer>Version {version}</footer>
</main>

<style>
  main { max-width: 44rem; margin: 0 auto; padding: 4rem 1.5rem; }
  h1 { margin: 0; color: var(--accent); }
  .status, footer { color: var(--muted); }
  footer { margin-top: 3rem; font-size: 0.875rem; }
</style>

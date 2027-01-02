<script lang="ts">
  import Building2 from '@lucide/svelte/icons/building-2';
</script>

<!-- A plain link, so opening it sends nothing from the report. The page it opens is deploy/company-names. -->
<aside>
  <div>
    <h2>Does your company use this?</h2>
    <p class="muted">Adding its name is optional. No data about your policies or results is sent.</p>
  </div>
  <a class="button primary" href="/company" target="_blank" rel="noopener noreferrer"><Building2 size={18} aria-hidden="true" />Add your company name</a>
</aside>

<style>
  aside { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem 2rem; margin-top: 1.5rem; padding: 1.25rem 1.5rem; background: var(--action-tint); border: 1px solid var(--action); border-radius: var(--radius); }
  div { flex: 1 1 22rem; }
  h2 { font-size: 1.125rem; margin-bottom: 0.25rem; }
</style>

<script lang="ts">
  import Building2 from '@lucide/svelte/icons/building-2';
</script>

<!-- A plain link, so the report still sends nothing. The page it opens is deploy/company-names. -->
<aside class="panel">
  <div>
    <h2>Does your company use this?</h2>
    <p class="muted">You can tell the person who made it, if you’d like to. It asks only for a company name. No data about your policies or results is sent.</p>
  </div>
  <a class="button" href="/company" target="_blank" rel="noopener noreferrer"><Building2 size={18} aria-hidden="true" />Add your company name</a>
</aside>

<style>
  aside { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem 2rem; margin-top: 3.5rem; padding: 1.5rem; }
  div { flex: 1 1 22rem; }
  h2 { font-size: 1.125rem; margin-bottom: 0.25rem; }
</style>

<script lang="ts">
  import type { Version } from '../lib/changelog.ts';
  import { formatDate } from '../lib/format.ts';

  let { versions }: { versions: Version[] } = $props();

  // Le CHANGELOG peut contenir du `code` : on retire les accents graves pour l'affichage
  const texte = (s: string) => s.replace(/`([^`]+)`/g, '$1');
</script>

{#each versions as v (v.version)}
  <section class="version">
    <h3>Version {v.version} <span>{formatDate(v.date)}</span></h3>
    {#if v.resume}<p>{texte(v.resume)}</p>{/if}
    {#each v.sections as s (s.titre)}
      <h4>{s.titre}</h4>
      <ul>
        {#each s.items as item, i (i)}
          <li>{texte(item)}</li>
        {/each}
      </ul>
    {/each}
  </section>
{/each}

<style>
  .version + .version {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--bordure);
  }
  h3 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  h3 span {
    font-weight: normal;
    font-size: 13px;
    color: var(--texte-doux);
  }
  h4 {
    margin: 10px 0 2px;
    font-size: 14px;
    color: var(--texte-doux);
  }
  p {
    margin: 0;
  }
  ul {
    margin: 0;
    padding-left: 18px;
  }
  li {
    margin: 3px 0;
  }
</style>

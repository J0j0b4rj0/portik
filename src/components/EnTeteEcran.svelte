<script lang="ts">
  import { retour } from '../lib/route.svelte.ts';

  let { titre, parent }: { titre: string; parent?: string } = $props();
</script>

<header class="entete">
  {#if parent != null}
    <button class="retour" onclick={() => retour(parent)} aria-label="Retour">‹</button>
  {/if}
  <h1>{titre}</h1>
</header>

<style>
  .entete {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0 -16px 12px;
    padding: 8px 16px;
    background: var(--fond);
    border-bottom: 1px solid var(--bordure);
  }
  .retour {
    width: 40px;
    height: 40px;
    margin-left: -10px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--bleu);
    font-size: 30px;
    line-height: 1;
    cursor: pointer;
  }
  h1 {
    margin: 0;
    font-size: 19px;
  }
</style>

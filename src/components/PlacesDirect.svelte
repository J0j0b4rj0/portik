<script lang="ts">
  import type { EtatDirect } from '../lib/model.ts';

  let { etat, capacite, grand = false }: { etat: EtatDirect; capacite?: number | null; grand?: boolean } = $props();
  const total = $derived(etat.total ?? capacite ?? null);
  const niveau = $derived(
    etat.etat === 'ferme' || etat.etat === 'complet' || etat.libres === 0
      ? 'plein'
      : etat.libres != null && total && etat.libres / total < 0.1
        ? 'peu'
        : 'ok',
  );
</script>

<!-- Comptage encore en direct seulement : les données de plus de 2 h sont écartées en amont -->
<span class="places {niveau}" class:grand>
  {#if etat.etat === 'ferme'}
    Fermé
  {:else if etat.etat === 'complet'}
    Complet
  {:else if etat.libres != null}
    <span class="nb">{etat.libres}</span> libre{etat.libres > 1 ? 's' : ''}{#if total}<span class="sur">&nbsp;/ {total}</span>{/if}
  {:else}
    Ouvert
  {/if}
</span>

<style>
  .places {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .ok {
    color: #137a3a;
  }
  .peu {
    color: #b5650a;
  }
  .plein {
    color: #c0281c;
  }
  .grand .nb {
    font-size: 28px;
  }
  .sur {
    font-weight: normal;
    color: var(--texte-doux);
  }
</style>

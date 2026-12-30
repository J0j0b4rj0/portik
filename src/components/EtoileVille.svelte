<script lang="ts">
  // Étoile d'une ville : l'enregistre dans le menu du haut, ou la retire.
  import type { Lieu } from '../lib/lieu.ts';
  import { basculerVille, estEnregistree } from '../lib/villes.svelte.ts';

  let { lieu }: { lieu: Lieu } = $props();
  const active = $derived(estEnregistree(lieu));
</script>

<button
  class="etoile-ville"
  class:active
  aria-pressed={active}
  aria-label={active ? `Retirer ${lieu.nom} de mes villes` : `Enregistrer ${lieu.nom} dans mes villes`}
  onclick={() => basculerVille(lieu)}>{active ? '⭐' : '☆'}</button
>

<style>
  .etoile-ville {
    flex: none;
    width: 44px;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    font-size: 20px;
    line-height: 1;
    text-align: center;
    color: var(--texte-doux);
    cursor: pointer;
  }
  .active {
    font-size: 17px;
  }
</style>

<script lang="ts">
  // Paramètres › Mes villes : toutes les villes enregistrées.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import EtoileVille from './EtoileVille.svelte';
  import type { Lieu } from '../lib/lieu.ts';
  import { carreauxDuLieu } from '../lib/carreaux.ts';
  import { france } from '../lib/france.svelte.ts';
  import { naviguer } from '../lib/route.svelte.ts';
  import { lieuDeVille, type Ville } from '../lib/villes.ts';
  import { estEnregistree, villes } from '../lib/villes.svelte.ts';

  let { onville }: { onville: (l: Lieu) => void } = $props();

  /** Une ville retirée reste affichée, étoile vide, tant que l'écran est ouvert : de quoi se raviser */
  let vues = $state.raw<Ville[]>([]);
  $effect(() => {
    const nouvelles = villes.liste.filter((v) => !vues.some((x) => x.id === v.id));
    if (nouvelles.length) vues = [...vues, ...nouvelles];
  });
  /** Parkings autour de la ville présents sur le téléphone, dans leur version actuelle */
  const horsLigne = (v: Ville) => !!france.index && carreauxDuLieu(france.index, v).every((id) => france.gardes.has(id));
  const liste = $derived([...vues].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')));
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Mes villes" parent="parametres" />
    <p class="aide intro">Villes que tu as étoilées, à retrouver dans le menu en haut de la carte. Leurs parkings sont gardés sur ce téléphone, pour servir sans connexion. Le fond de carte, lui, se limite aux endroits déjà vus.</p>
    {#if liste.length}
      <ul>
        {#each liste as v (v.id)}
          <li>
            <button class="ville" onclick={() => onville(lieuDeVille(v))}><strong>{v.nom}</strong><span>{v.detail}{estEnregistree(v) ? (horsLigne(v) ? ' · ✓ sans connexion' : ' · parkings pas encore téléchargés') : ''}</span></button>
            <EtoileVille lieu={lieuDeVille(v)} />
          </li>
        {/each}
      </ul>
    {:else}
      <p class="vide">Aucune ville pour l’instant. Cherche une ville, puis touche ☆ à côté de son nom.</p>
    {/if}
    <button class="bouton" onclick={() => naviguer('liste/chercher')}>🔍 Chercher une ville…</button>
  </div>
</div>

<style>
  .intro {
    margin: 0 0 16px;
  }
  .vide {
    padding: 24px 8px;
    text-align: center;
    color: var(--texte-doux);
  }
  ul {
    list-style: none;
    margin: 0 0 16px;
    padding: 0;
    border: 1px solid var(--bordure);
    border-radius: 14px;
    overflow: hidden;
  }
  li {
    display: flex;
    align-items: center;
    padding-right: 6px;
  }
  li + li {
    border-top: 1px solid var(--bordure);
  }
  .ville {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 56px;
    justify-content: center;
    padding: 8px 14px;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .ville span {
    font-size: 13px;
    color: var(--texte-doux);
  }
</style>

<script lang="ts">
  // Bouton « Où je passe » posé sur la carte, sous le bandeau du véhicule, et petite pastille
  // des parkings à hauteur inconnue masqués. Même réglage que la case de la liste.
  import { changerFiltre, filtre } from '../lib/filtre.svelte.ts';
  import { phraseInconnus, type ResultatFiltre } from '../lib/filtre.ts';
  import { garage } from '../lib/garage.svelte.ts';
  import { naviguer } from '../lib/route.svelte.ts';

  interface Props {
    resultat: ResultatFiltre;
    /** Hauteur totale du véhicule actif (mm), null sans véhicule */
    vehiculeMm: number | null;
    /** Vue de loin : les bulles comptent tous les parkings, le résultat seulement ceux déjà chargés */
    sansNombres?: boolean;
  }
  let { resultat, vehiculeMm, sansNombres = false }: Props = $props();

  /** Sans véhicule, le bouton propose d'en choisir un */
  function sansVehicule() {
    naviguer(garage.vehicules.length ? 'parametres/garage' : 'parametres/garage/ajouter');
  }
</script>

<!-- data-bandeau-carte : la carte cadre le parking choisi sous ces boutons -->
<div class="filtre" data-bandeau-carte>
  {#if vehiculeMm == null}
    <button class="bouton" onclick={sansVehicule}>Où je passe ? <span class="lien">Choisis ta voiture</span></button>
  {:else}
    <button
      class="bouton"
      class:actif={resultat.actif}
      aria-pressed={resultat.actif}
      onclick={() => changerFiltre('seulementPasse', !filtre.seulementPasse)}
    >
      <span class="coche" aria-hidden="true">{resultat.actif ? '✓' : ''}</span>Où je passe{#if resultat.actif && !sansNombres}
        <span class="nombre" aria-label="{resultat.nbPasse} parkings"> · {resultat.nbPasse}</span>{/if}
    </button>
    {#if resultat.actif && !sansNombres && resultat.nbInconnus > 0}
      <button
        class="inconnus"
        aria-pressed={filtre.afficherInconnus}
        aria-label={filtre.afficherInconnus
          ? `${resultat.nbInconnus} parkings à hauteur inconnue affichés en gris. Masquer`
          : `${phraseInconnus(resultat.nbInconnus)}. Afficher`}
        onclick={() => changerFiltre('afficherInconnus', !filtre.afficherInconnus)}
      >
        {resultat.nbInconnus} inconnu{resultat.nbInconnus > 1 ? 's' : ''} · <span class="lien"
          >{filtre.afficherInconnus ? 'Masquer' : 'Afficher'}</span
        >
      </button>
    {/if}
  {/if}
</div>

<style>
  .filtre {
    position: absolute;
    top: calc(env(safe-area-inset-top, 0px) + 66px);
    left: 12px;
    /* Sous le menu du véhicule (z-index 15-16), au-dessus de la carte et de la légende */
    z-index: 4;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    /* Laisse la place au bouton de localisation, à droite */
    max-width: calc(100% - 70px);
  }
  button {
    display: inline-flex;
    align-items: center;
    border: 0;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.97);
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.18);
    font: inherit;
    color: var(--texte);
    white-space: nowrap;
    cursor: pointer;
  }
  .bouton {
    min-height: 36px;
    padding: 0 14px 0 10px;
    border: 2px solid var(--bleu);
    font-size: 14px;
    font-weight: 700;
    color: var(--bleu);
  }
  .bouton.actif {
    background: var(--bleu);
    color: #fff;
  }
  .coche {
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
    margin-right: 6px;
    border: 2px solid currentColor;
    border-radius: 4px;
    font-size: 12px;
    line-height: 1;
  }
  .actif .coche {
    border-color: #fff;
    background: #fff;
    color: var(--bleu);
  }
  .nombre {
    font-weight: 600;
  }
  .bouton .lien {
    margin-left: 6px;
    font-weight: 600;
    text-decoration: underline;
  }
  .inconnus {
    min-height: 28px;
    padding: 0 10px;
    font-size: 12px;
    color: var(--texte-doux);
  }
  .inconnus .lien {
    margin-left: 3px;
    font-weight: 700;
    color: var(--bleu);
  }
</style>

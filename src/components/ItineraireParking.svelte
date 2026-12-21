<script lang="ts">
  // « Y aller » : itinéraire vers une entrée véhicules du parking (OpenStreetMap),
  // sinon vers sa position. L'entrée la plus proche est choisie si la position est connue.
  import type { Parking } from '../lib/model.ts';
  import { destinationsDe, formatDistance } from '../lib/itineraire.ts';
  import { positionRecente } from '../lib/position.svelte.ts';
  import { liensItineraire } from '../lib/platform.ts';
  import { formatHauteur } from '../lib/hauteur.ts';

  let { parking }: { parking: Parking } = $props();

  const pos = $derived(positionRecente());
  const destinations = $derived(destinationsDe(parking, pos));
  let indexChoisi = $state(0);
  const choisie = $derived(destinations[Math.min(indexChoisi, destinations.length - 1)]);
  const liens = $derived(liensItineraire(choisie.lat, choisie.lon, parking.nom));

  // Autre parking ou position mise à jour : on repart de la première (la plus proche)
  $effect(() => {
    void parking.id;
    void pos;
    indexChoisi = 0;
  });

  const details = (d: (typeof destinations)[number]) =>
    [d.distanceM != null ? formatDistance(d.distanceM) : null, d.hauteur ? `${formatHauteur(d.hauteur)} affiché` : null]
      .filter(Boolean)
      .join(' · ');
</script>

<div class="itineraire">
  {#if destinations.length > 1}
    <fieldset>
      <legend>
        {destinations.length} entrées repérées{pos ? ', la plus proche en premier' : ' : choisis la tienne'}
      </legend>
      <div class="pastilles" data-defilement-horizontal>
      {#each destinations as d, i (d.libelle)}
        <label class="entree" class:choisie={i === indexChoisi}>
          <input type="radio" name="entree-{parking.id}" value={i} bind:group={indexChoisi} />
          <span>{d.libelle}{d.distanceM != null ? ` · ${formatDistance(d.distanceM).replace('à ', '')}` : ''}</span>
        </label>
      {/each}
      </div>
    </fieldset>
  {/if}

  <a
    class="bouton bouton-principal bouton-large"
    href={liens.principal.url}
    target={liens.principal.web ? '_blank' : undefined}
    rel="noopener"
  >
    <span aria-hidden="true">🧭</span> Y aller
  </a>

  <p class="aide">
    {#if !choisie.estEntree}
      Vers la position du parking : son entrée n’est pas repérée sur OpenStreetMap, vérifie l’accès sur place.
    {:else if destinations.length === 1}
      Vers l’entrée repérée sur OpenStreetMap{details(choisie) ? ` (${details(choisie)})` : ''}.
    {:else}
      Vers {choisie.libelle.charAt(0).toLowerCase() + choisie.libelle.slice(1)}{details(choisie) ? ` (${details(choisie)})` : ''}.
    {/if}
    Autre appli :
    {#each liens.autres as l, i (l.url)}{i ? ' · ' : ' '}<a href={l.url} target="_blank" rel="noopener">{l.libelle}</a>{/each}
  </p>
</div>

<style>
  .itineraire {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  fieldset {
    /* Sans cela, un fieldset s'élargit à son contenu et la ligne ne défile pas */
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 6px;
    font-size: 14px;
    font-weight: 600;
  }
  /* Pastilles sur une seule ligne qui défile : le bouton « Y aller » reste visible à mi-hauteur */
  .pastilles {
    display: flex;
    gap: 6px;
    margin: 0 -16px;
    padding: 2px 16px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    touch-action: pan-x;
    scrollbar-width: none;
    /* Le bord droit s'estompe pour montrer qu'il y a une suite */
    mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
  }
  .pastilles::-webkit-scrollbar {
    display: none;
  }
  .entree {
    flex: none;
    position: relative;
    padding: 6px 12px;
    border: 1px solid var(--bordure-forte);
    border-radius: 999px;
    font-size: 14px;
    white-space: nowrap;
    cursor: pointer;
  }
  .entree.choisie {
    border-color: var(--bleu);
    background: #eaf1ff;
    color: #133a8a;
    font-weight: 600;
  }
  .entree input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .entree:has(input:focus-visible) {
    outline: 2px solid var(--bleu);
    outline-offset: 2px;
  }
  a.bouton {
    text-decoration: none;
  }
  .aide {
    margin: 0;
  }
</style>

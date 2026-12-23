<script lang="ts">
  // « Y aller » : itinéraire vers une entrée véhicules du parking (OpenStreetMap), sinon vers
  // sa position. L'entrée retenue (choisie, sinon une où l'on passe, la plus proche d'abord) est
  // mise en évidence sur la carte.
  import type { Parking } from '../lib/model.ts';
  import type { VerdictAcces } from '../lib/acces.ts';
  import { COULEURS } from '../lib/marqueurs.ts';
  import { destinationsDe, formatDistance, phraseVers } from '../lib/itineraire.ts';
  import { positionRecente } from '../lib/position.svelte.ts';
  import { liensItineraire } from '../lib/platform.ts';
  import { formatHauteur } from '../lib/hauteur.ts';
  import { choisirEntree, entreeChoisie } from '../lib/entree.svelte.ts';

  interface Props {
    parking: Parking;
    /** Verdict d'accès calculé par la fiche (entrée retenue, verdict de chaque entrée) */
    acces: VerdictAcces;
    /** Un véhicule est choisi : chaque pastille d'entrée porte la couleur de son verdict */
    avecVehicule: boolean;
  }
  let { parking, acces, avecVehicule }: Props = $props();

  const pos = $derived(positionRecente());
  const destinations = $derived(destinationsDe(parking, pos));
  /**
   * Entrée retenue par le verdict, par libellé : une position mise à jour réordonne les pastilles
   * sans perdre le choix. Sans entrée repérée, la position du parking.
   */
  const choisie = $derived(destinations.find((d) => d.libelle === acces.entree?.destination.libelle) ?? destinations[0]);
  const statutDe = $derived(new Map(acces.entrees.map((e) => [e.destination.libelle, e.statut])));
  const liens = $derived(liensItineraire(choisie.lat, choisie.lon, parking.nom));

  // La carte met en évidence l'entrée choisie
  $effect(() => {
    entreeChoisie.parkingId = parking.id;
    entreeChoisie.libelle = choisie.estEntree ? choisie.libelle : null;
    return () => {
      entreeChoisie.parkingId = null;
      entreeChoisie.libelle = null;
    };
  });

  const choisir = (libelle: string) => choisirEntree(parking.id, libelle);

  /** « 450 m · 1,80 m selon OpenStreetMap » ; sans répéter la source quand la phrase la nomme déjà */
  const details = (d: (typeof destinations)[number], source = true) =>
    [
      d.distanceM != null ? formatDistance(d.distanceM) : null,
      d.hauteur ? (source ? `${formatHauteur(d.hauteur)} selon OpenStreetMap` : `hauteur ${formatHauteur(d.hauteur)}`) : null,
    ]
      .filter(Boolean)
      .join(' · ');
</script>

<!-- data-fin-mi : la fiche à mi-hauteur montre au moins ce bloc (pastilles et « Y aller ») -->
<div class="itineraire" data-fin-mi>
  {#if destinations.length > 1}
    <fieldset>
      <legend>
        {destinations.length} entrées repérées{pos ? ', la plus proche en premier' : ' : choisis la tienne'}
      </legend>
      <div class="pastilles" data-defilement-horizontal>
      {#each destinations as d (d.libelle)}
        <label class="entree" class:choisie={d.libelle === choisie.libelle}>
          <input
            type="radio"
            name="entree-{parking.id}"
            value={d.libelle}
            checked={d.libelle === choisie.libelle}
            onchange={() => choisir(d.libelle)}
          />
          {#if avecVehicule && statutDe.get(d.libelle) !== 'gris'}
            <span class="point" style:background={COULEURS[statutDe.get(d.libelle) ?? 'gris']} aria-hidden="true"></span>
          {/if}
          <span
            >{d.libelle}{d.aVerifier ? ' (à vérifier)' : ''}{d.distanceM != null
              ? ` · ${formatDistance(d.distanceM).replace('à ', '')}`
              : ''}</span
          >
        </label>
      {/each}
      </div>
    </fieldset>
  {/if}

  <div class="actions">
    <a
      class="bouton bouton-principal y-aller"
      href={liens.principal.url}
      target={liens.principal.web ? '_blank' : undefined}
      rel="noopener"
    >
      <span aria-hidden="true">🧭</span> Y aller
    </a>
    {#each liens.autres as l (l.url)}
      <a
        class="bouton appli"
        href={l.url}
        target="_blank"
        rel="noopener"
        aria-label="Itinéraire avec {l.libelle}"
        title="Itinéraire avec {l.libelle}"
      >
        {#if l.libelle === 'Waze'}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 15.5c-1 0-1.6-.7-1.6-1.5.9 0 1.6-.9 1.6-2.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5-3.6 7.5-8 7.5c-.6 0-1.2 0-1.8-.2" />
            <circle cx="8.3" cy="19" r="1.6" />
            <circle cx="15.5" cy="19" r="1.6" />
            <path d="M9.5 12.5c.9 1.2 3.9 1.2 4.9 0" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
        {/if}
        <span>{l.libelle === 'Google Maps' ? 'Maps' : l.libelle}</span>
      </a>
    {/each}
  </div>

  <p class="aide">
    {#if !choisie.estEntree}
      Vers la position du parking : son entrée n’est pas repérée sur OpenStreetMap, vérifie l’accès sur place.
    {:else if destinations.length === 1}
      Vers l’entrée repérée sur OpenStreetMap{details(choisie, false) ? ` (${details(choisie, false)})` : ''}.
    {:else}
      {phraseVers(choisie.libelle)}{details(choisie) ? ` (${details(choisie)})` : ''}.
    {/if}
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
  .point {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    border-radius: 50%;
    vertical-align: 1px;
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
  /* « Y aller » reste le bouton principal ; les autres applis en petits boutons à côté */
  .actions {
    display: flex;
    gap: 8px;
  }
  .y-aller {
    flex: 1;
  }
  .appli {
    flex: none;
    flex-direction: column;
    gap: 1px;
    min-width: 56px;
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.1;
    color: var(--texte-doux);
  }
  .appli svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: var(--texte);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .aide {
    margin: 0;
    font-size: 14px;
    color: var(--texte-doux);
  }
</style>

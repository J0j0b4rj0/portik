<script lang="ts">
  import type { EtatDirect, Parking } from '../lib/model.ts';
  import { hauteurReference } from '../lib/hauteur.ts';
  import { formatDate, LIBELLES_TYPE, resumeSources } from '../lib/format.ts';
  import { comparerMoinsCher, resumeTarif, type ElementTriPrix, type ResumeTarif } from '../lib/tarif.ts';
  import { formatMarge, passePeutEtre, RANG_APPARENCE, tresRisque } from '../lib/compatibilite.ts';
  import { evaluerAcces, hauteurAffichee, type VerdictAcces } from '../lib/acces.ts';
  import { COULEURS_PASTILLE } from '../lib/marqueurs.ts';
  import PlacesDirect from './PlacesDirect.svelte';
  import IconeQuestion from './IconeQuestion.svelte';
  import { favorisEnTete } from '../lib/favoris.ts';
  import {
    apparence,
    aujourdhuiLocal,
    estFermeOuAVerifier,
    ETIQUETTE_NON_PRECISE,
    etiquetteRestriction,
    fermeDirectEnDoublon,
    passeMaisAutocars,
    PHRASE_PASSE_MAIS_AUTOCARS,
    rangAcces,
    restrictionAffichee,
  } from '../lib/restriction.ts';
  import { MAX_LISTE } from '../lib/carreaux.ts';
  import { changerFiltre, filtre } from '../lib/filtre.svelte.ts';
  import { filtrerOuJePasse, masqueParDefaut, phraseInconnus } from '../lib/filtre.ts';

  interface Props {
    parkings: Parking[];
    etats: Record<string, EtatDirect>;
    /** Hauteur totale du véhicule actif (mm), null sans véhicule */
    vehiculeMm: number | null;
    /** Hors de Bordeaux : seulement les parkings les plus proches du centre de la carte */
    autour?: boolean;
    /** Identifiants des parkings favoris : en tête de liste */
    favoris: Set<string>;
    onselect: (id: string) => void;
  }
  let { parkings, etats, vehiculeMm, favoris, autour = false, onselect }: Props = $props();

  let recherche = $state('');
  let triChoisi = $state<'passe' | 'nom' | 'libres' | 'hauteur' | 'prix'>('passe');
  /** « Ça passe d'abord » n'a de sens qu'avec un véhicule : sinon, tri par nom */
  const tri = $derived(triChoisi === 'passe' && vehiculeMm == null ? 'nom' : triChoisi);
  let seulementHauteur = $state(false);
  let seulementFavoris = $state(false);

  /** Verdict par la meilleure entrée de chaque parking */
  const verdicts = $derived(new Map<string, VerdictAcces>(parkings.map((p) => [p.id, evaluerAcces(p, vehiculeMm)])));
  const avecVehicule = $derived(vehiculeMm != null);
  /** Tarif d'une heure, même calcul et mêmes textes que la bulle de la carte */
  /** Date du jour : une réouverture annoncée devient « à vérifier » le lendemain */
  const jour = aujourdhuiLocal();
  const tarifs = $derived(new Map<string, ResumeTarif | null>(parkings.map((p) => [p.id, resumeTarif(p)])));

  const normaliser = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  /**
   * Recherche, favoris et « hauteur connue », puis le filtre « Où je passe » partagé avec la carte. Un
   * parking réservé aux autocars n'apparaît qu'en favori ou s'il correspond à la recherche.
   */
  const resultatFiltre = $derived.by(() => {
    const q = normaliser(recherche.trim());
    const trouve = (p: Parking) => !!q && normaliser(`${p.nom} ${p.adresse ?? ''} ${p.exploitant ?? ''}`).includes(q);
    const l = parkings.filter(
      (p) =>
        (!q || trouve(p)) &&
        !masqueParDefaut(p, favoris, trouve(p), jour) &&
        (!seulementFavoris || favoris.has(p.id)) &&
        (avecVehicule || !seulementHauteur || hauteurReference(p.hauteur) != null || p.hauteur?.sansLimite),
    );
    return filtrerOuJePasse(l, vehiculeMm, filtre);
  });

  const liste = $derived.by(() => {
    let l = resultatFiltre.affiches;
    /** Accès non précisé (peut-être privé) : après les autres parkings à hauteur inconnue */
    const nonPrecis = (p: Parking) => (p.accesNonPrecise && !restrictionAffichee(p, jour) ? 1 : 0);
    if (tri === 'passe' && avecVehicule) {
      // Ce qui passe d'abord, puis par marge décroissante ; réservés aux autocars où l'on passe en hauteur à la fin
      const cle = (p: Parking) => verdicts.get(p.id)!;
      const rang = (p: Parking) => RANG_APPARENCE[apparence(p, cle(p).statut, jour)];
      l = [...l].sort(
        (a, b) =>
          rang(a) - rang(b) ||
          nonPrecis(a) - nonPrecis(b) ||
          (cle(b).margeMm ?? 0) - (cle(a).margeMm ?? 0) ||
          a.nom.localeCompare(b.nom, 'fr'),
      );
    } else if (tri === 'prix') {
      // Moins cher (1 h) : où je passe, hauteur inconnue, trop bas ; chaque groupe par prix
      const element = (p: Parking): ElementTriPrix => {
        const v = verdicts.get(p.id)!;
        return { nom: p.nom, tarif: tarifs.get(p.id) ?? null, statut: apparence(p, v.statut, jour), margeMm: v.margeMm, acces: rangAcces(p, jour) };
      };
      l = [...l].sort((a, b) => comparerMoinsCher(element(a), element(b)));
    } else if (tri === 'libres') l = [...l].sort((a, b) => (etats[b.id]?.libres ?? -1) - (etats[a.id]?.libres ?? -1));
    else if (tri === 'hauteur')
      l = [...l].sort((a, b) => (hauteurReference(b.hauteur) ?? (-1 - nonPrecis(b))) - (hauteurReference(a.hauteur) ?? (-1 - nonPrecis(a))));
    // Les favoris en tête, dans l'ordre du tri choisi
    return favorisEnTete(l, favoris);
  });

  const dateDonnee = (p: Parking) =>
    p.sources.map((s) => s.date).filter(Boolean).sort().at(-1) ?? null;
</script>

<div class="liste">
  <div class="filtres">
    <input type="search" placeholder="Rechercher un parking, une adresse…" bind:value={recherche} aria-label="Rechercher" />
    <div class="ligne">
      <label>
        Trier par
        <select bind:value={() => tri, (v) => (triChoisi = v)}>
          {#if avecVehicule}<option value="passe">ça passe d’abord</option>{/if}
          <option value="nom">nom</option>
          <option value="libres">places libres</option>
          <option value="hauteur">hauteur</option>
          <option value="prix">moins cher (1 h)</option>
        </select>
      </label>
      {#if avecVehicule}
        <label class="case"
          ><input
            type="checkbox"
            checked={filtre.seulementPasse}
            onchange={(e) => changerFiltre('seulementPasse', e.currentTarget.checked)}
          /> seulement où je passe</label
        >
      {:else}
        <label class="case"><input type="checkbox" bind:checked={seulementHauteur} /> hauteur connue</label>
      {/if}
      <label class="case"><input type="checkbox" bind:checked={seulementFavoris} /> Mes favoris</label>
    </div>
    {#if autour}<div class="compte">Autour du centre de la carte (30 km, {MAX_LISTE} parkings au plus)</div>{/if}
    <div class="compte">
      {liste.length} parking{liste.length > 1 ? 's' : ''}
      {#if resultatFiltre.actif && resultatFiltre.nbInconnus > 0}
        ·
        {#if filtre.afficherInconnus}
          dont {resultatFiltre.nbInconnus} à hauteur inconnue
          <button class="lien" onclick={() => changerFiltre('afficherInconnus', false)}>Masquer</button>
        {:else}
          {phraseInconnus(resultatFiltre.nbInconnus)}
          <button class="lien" onclick={() => changerFiltre('afficherInconnus', true)}>Afficher</button>
        {/if}
      {/if}
    </div>
  </div>

  <ul>
    {#each liste as p (p.id)}
      {@const e = etats[p.id]}
      {@const t = tarifs.get(p.id)}
      {@const v = verdicts.get(p.id)!}
      {@const a = restrictionAffichee(p, jour)}
      <li>
        <button onclick={() => onselect(p.id)}>
          <!-- À droite : la hauteur, et le tarif d'une heure juste en dessous, comme sur la carte -->
          <div class="pastilles">
            <span class="pastille" style:border-color={COULEURS_PASTILLE[apparence(p, v.statut, jour)]} aria-hidden="true">
              {hauteurAffichee(p, v) ?? '?'}
            </span>
            {#if t}<span class="pastille-tarif" class:gratuit={t.prixHeure === 0}>{t.texte}</span>{/if}
          </div>
          <div class="infos">
            <div class="nom">{#if favoris.has(p.id)}<span class="etoile" aria-label="Favori">⭐</span>{/if}{p.nom}</div>
            {#if avecVehicule && passeMaisAutocars(p, v.statut, jour)}
              <!-- Passe en hauteur, mais réservé aux autocars : gris neutre, sans coche -->
              <div class="verdict gris">
                {PHRASE_PASSE_MAIS_AUTOCARS.toLowerCase()}{passePeutEtre(v) ? ' · hauteur à vérifier' : v.margeMm != null ? ` · marge ${formatMarge(v.margeMm)}` : ''}
              </div>
            {:else if avecVehicule && v.statut !== 'gris'}
              <div class="verdict {v.statut}">
                {#if v.statut === 'vert'}✓ ça passe{v.margeMm != null ? ` · marge ${formatMarge(v.margeMm)}` : ''}
                {:else if passePeutEtre(v)}! passe peut-être · hauteur à vérifier
                {:else if v.statut === 'orange'}! {tresRisque(v) ? 'très risqué' : 'de justesse'} · marge {formatMarge(v.margeMm!)}
                {:else}✕ trop bas · il manque {formatMarge(v.margeMm!)}{v.zoneHaute ? ' (zone haute possible)' : ''}{/if}{#if v.selonEntree}
                  · selon l’entrée{/if}
              </div>
            {:else if avecVehicule}
              <div class="verdict gris">hauteur inconnue : vérifie le panneau</div>
            {/if}
            <div class="details">
              {#if a}
                <!-- Qui peut entrer : jamais aux couleurs du verdict -->
                <!-- Rayures et symbole décoratifs : le texte suffit, y compris aux lecteurs d'écran -->
                <span class="acces" class:ferme={estFermeOuAVerifier(a)}
                  ><span aria-hidden="true">{estFermeOuAVerifier(a) ? '⛔' : a.r.type === 'autocars' ? '🚌' : '🔒'}</span> {etiquetteRestriction(a.r, a.etat)}</span
                >
              {:else if p.accesNonPrecise}
                <!-- Rien ne dit qu'il est public : peut-être privé -->
                <span class="acces"><IconeQuestion taille={13} /> {ETIQUETTE_NON_PRECISE}</span>
              {/if}
              <span>{LIBELLES_TYPE[p.type]}</span>
              <!-- « Fermé » du direct en doublon de l'étiquette « fermé » : la capacité à la place -->
              {#if e && !fermeDirectEnDoublon(a, e.etat)}<PlacesDirect etat={e} capacite={p.capacite} />{:else if p.capacite}<span>{p.capacite} places</span>{/if}
              {#if !t && p.tarifsAVerifier}<span class="doux">tarif à vérifier</span>{/if}

              {#if p.dureeMax}<span>max {p.dureeMax}</span>{/if}
            </div>
            <div class="source">
              {resumeSources(p.sources)} · {formatDate(dateDonnee(p))}
            </div>
          </div>
        </button>
      </li>
    {:else}
      <li class="vide">
        {seulementFavoris && !favoris.size
          ? 'Aucun favori pour l’instant : touche ☆ dans la fiche d’un parking pour l’ajouter.'
          : 'Aucun parking ne correspond.'}
      </li>
    {/each}
  </ul>
</div>

<style>
  .liste {
    height: 100%;
    overflow-y: auto;
    background: var(--fond);
  }
  .filtres {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 8px 16px;
    background: var(--fond);
    border-bottom: 1px solid var(--bordure);
  }
  input[type='search'] {
    width: 100%;
    padding: 10px 12px;
    font: inherit;
    border: 1px solid var(--bordure-forte);
    border-radius: 10px;
  }
  .ligne {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    margin-top: 8px;
    font-size: 14px;
  }
  select {
    font: inherit;
  }
  .case {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .compte {
    margin-top: 6px;
    font-size: 13px;
    color: var(--texte-doux);
  }
  .compte .lien {
    padding: 2px 0;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 700;
    color: var(--bleu);
    cursor: pointer;
  }
  ul {
    list-style: none;
    margin: 0 auto;
    padding: 0 0 calc(80px + env(safe-area-inset-bottom, 0px));
    max-width: 720px;
  }
  li button {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    border-bottom: 1px solid var(--bordure);
    background: none;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  li button:hover {
    background: var(--fond-doux);
  }
  .infos {
    flex: 1;
    min-width: 0;
  }
  .pastilles {
    flex: none;
    order: 2;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }
  .nom {
    font-weight: 600;
  }
  .etoile {
    margin-right: 4px;
    font-size: 14px;
  }
  .pastille {
    padding: 1px 8px;
    border: 3px solid;
    border-radius: 999px;
    background: #fff;
    font-weight: 700;
    font-size: 14px;
    white-space: nowrap;
  }
  .verdict {
    margin-top: 2px;
    font-size: 14px;
    font-weight: 600;
  }
  .verdict.vert {
    color: #137a3a;
  }
  .verdict.orange {
    color: #a35a00;
  }
  .verdict.rouge {
    color: #c0281c;
  }
  .verdict.gris {
    color: var(--texte-doux);
    font-weight: normal;
  }
  .details {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-top: 2px;
    font-size: 14px;
  }
  .acces {
    padding: 0 6px;
    border: 1px solid var(--bordure);
    border-radius: 6px;
    color: var(--texte-doux);
    font-size: 13px;
    white-space: nowrap;
  }
  .acces.ferme {
    position: relative;
    padding-left: 11px;
    overflow: hidden;
    border-color: var(--texte-doux);
    color: inherit;
    font-weight: 600;
  }
  /* Petit rappel des rayures de chantier de la carte, à gauche de l'étiquette (décoratif) */
  .acces.ferme::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 5px;
    background: repeating-linear-gradient(-45deg, var(--jaune-chantier) 0 4px, var(--noir-chantier) 4px 8px);
  }
  .doux {
    color: var(--texte-doux);
  }
  .source {
    margin-top: 2px;
    font-size: 12px;
    color: var(--texte-doux);
  }
  .vide {
    padding: 24px 16px;
    color: var(--texte-doux);
  }
</style>

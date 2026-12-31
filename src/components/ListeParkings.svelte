<script lang="ts">
  import type { EtatDirect, Parking } from '../lib/model.ts';
  import { hauteurReference } from '../lib/hauteur.ts';
  import { formatDate, LIBELLES_TYPE, resumeSources } from '../lib/format.ts';
  import { comparerPassage, comparerProches, type ElementTri } from '../lib/tri.ts';
  import { distance } from '../lib/geo.ts';
  import { formatDistance } from '../lib/itineraire.ts';
  import { onDestroy } from 'svelte';
  import { texteCherchable, type Adresse } from '../lib/adresses.ts';
  import { chargerCommunes, communes } from '../lib/communes.svelte.ts';
  import { actionEntree } from '../lib/recherche.ts';
  import type { Commune } from '../lib/communes.ts';
  import { deVille, type Lieu } from '../lib/lieu.ts';
  import { dureeLimitee } from '../lib/duree.ts';
  import EtoileVille from './EtoileVille.svelte';
  import RechercheAdresse from './RechercheAdresse.svelte';
  import PropositionsVilles from './PropositionsVilles.svelte';
  import { comparerMoinsCher, payantSansPrix, PHRASE_PAYANT_SANS_PRIX, resumeTarif, type ElementTriPrix, type ResumeTarif } from '../lib/tarif.ts';
  import { formatMarge, passePeutEtre, tresRisque } from '../lib/compatibilite.ts';
  import { evaluerAcces, hauteurAffichee, phraseEntreeTropBasse, phraseInterieurInconnu, phraseRessortir, type VerdictAcces } from '../lib/acces.ts';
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
    /** Lieu choisi : ses parkings, avec leur distance */
    lieu?: Lieu | null;
    /** Rayon (m) des parkings autour du lieu */
    rayon?: number;
    /** Les parkings autour du lieu : tous lus, en cours, ou pas tous lisibles (hors ligne) */
    etatLieu?: 'charge' | 'chargement' | 'echec';
    /** Ouverte par « Chercher une ville, une adresse… » : le champ ne propose pas de parkings */
    chercherVille?: boolean;
    onville: (c: Commune) => void;
    /** Ville où chercher une adresse d'abord */
    ville?: Lieu | null;
    onadresse: (a: Adresse) => void;
    /** Retour aux parkings autour de la carte */
    onquitterlieu: () => void;
    /** Identifiants des parkings favoris : en tête de liste */
    favoris: Set<string>;
    onselect: (id: string) => void;
  }
  let { parkings, etats, vehiculeMm, favoris, autour = false, lieu = null, rayon = 0, etatLieu = 'charge', chercherVille = false, onville, ville = null, onadresse, onquitterlieu, onselect }: Props = $props();

  let recherche = $state('');
  let triChoisi = $state<'passe' | 'proches' | 'nom' | 'libres' | 'hauteur' | 'prix'>('passe');
  /**
   * « Ça passe d'abord » n'a de sens qu'avec un véhicule, « les plus proches » qu'avec un lieu : sinon, les plus
   * proches du lieu, ou par nom
   */
  const tri = $derived(
    (triChoisi === 'passe' && vehiculeMm == null) || (triChoisi === 'proches' && !lieu) ? (lieu ? 'proches' : vehiculeMm != null ? 'passe' : 'nom') : triChoisi,
  );
  const distances = $derived(new Map(lieu ? parkings.map((p) => [p.id, distance(p.lat, p.lon, lieu.lat, lieu.lon)]) : []));

  function choisirVille(c: Commune) {
    recherche = '';
    onville(c);
  }
  function choisirAdresse(a: Adresse) {
    recherche = '';
    onadresse(a);
  }
  let champ: HTMLInputElement;
  let rechercheAdresse: ReturnType<typeof RechercheAdresse> | undefined = $state();
  let ferme = false;
  onDestroy(() => (ferme = true));
  let entreeEnCours = false;

  /** Touche Entrée : choisit la ville ou le parking de ce nom exact, sinon cherche l'adresse */
  async function valider(e: SubmitEvent) {
    e.preventDefault();
    // Ferme le clavier du téléphone, pour voir les résultats
    champ.blur();
    if (entreeEnCours) return;
    const texte = recherche;
    const agir = () => actionEntree(texte, chercherVille ? [] : liste, communes.liste);
    let action = agir();
    if (action.type === 'communes-inconnues') {
      entreeEnCours = true;
      await chargerCommunes();
      entreeEnCours = false;
      // Texte modifié ou Liste quittée pendant le téléchargement
      if (ferme || recherche !== texte) return;
      action = agir();
    }
    if (action.type === 'parking') onselect(action.id);
    else if (action.type === 'ville') choisirVille(action.commune);
    else if (action.type === 'adresse') rechercheAdresse?.chercher();
  }

  /** Ouverte par le menu du haut : prête à taper */
  const pretATaper = (champ: HTMLInputElement) => {
    if (chercherVille) champ.focus();
  };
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
    /** Hauteur du parking inconnue : après les autres, ceux dont l'entrée est connue d'abord */
    const sansHauteur = (p: Parking) => -1 - nonPrecis(p) + (verdicts.get(p.id)!.limiteMm ?? 0) / 1e5;
    if (tri === 'passe' || tri === 'proches') {
      const element = (p: Parking): ElementTri => {
        const v = verdicts.get(p.id)!;
        return { nom: p.nom, statut: apparence(p, v.statut, jour), margeMm: v.margeMm, acces: rangAcces({ ...p, accesAVerifier: undefined }, jour), dureeCourte: dureeLimitee(p)?.courte, distance: distances.get(p.id) ?? null };
      };
      const elements = new Map(l.map((p) => [p, element(p)]));
      const comparer = tri === 'passe' ? comparerPassage : comparerProches;
      l = [...l].sort((a, b) => comparer(elements.get(a)!, elements.get(b)!));
    } else if (tri === 'prix') {
      // Moins cher (1 h) : où je passe, hauteur inconnue, trop bas ; chaque groupe par prix
      const element = (p: Parking): ElementTriPrix => {
        const v = verdicts.get(p.id)!;
        return { nom: p.nom, tarif: tarifs.get(p.id) ?? null, statut: apparence(p, v.statut, jour), margeMm: v.margeMm, acces: rangAcces(p, jour) || (dureeLimitee(p)?.courte ? 1 : 0) };
      };
      l = [...l].sort((a, b) => comparerMoinsCher(element(a), element(b)));
    } else if (tri === 'libres') l = [...l].sort((a, b) => (etats[b.id]?.libres ?? -1) - (etats[a.id]?.libres ?? -1));
    else if (tri === 'hauteur')
      l = [...l].sort((a, b) => (hauteurReference(b.hauteur) ?? sansHauteur(b)) - (hauteurReference(a.hauteur) ?? sansHauteur(a)));
    // Les favoris en tête, dans l'ordre du tri choisi
    return favorisEnTete(l, favoris);
  });
  /** « Chercher cette adresse » est proposé : un « 0 parking » en dessous ferait croire que la recherche a échoué */
  const sansResultat = $derived(!liste.length && !!texteCherchable(recherche));

  const dateDonnee = (p: Parking) =>
    p.sources.map((s) => s.date).filter(Boolean).sort().at(-1) ?? null;
</script>

<div class="liste">
  <div class="filtres">
    <form role="search" onsubmit={valider}>
    <input
      bind:this={champ}
      type="search"
      enterkeyhint="search"
      placeholder={chercherVille ? 'Ville ou adresse…' : 'Parking, ville ou adresse…'}
      bind:value={recherche}
      aria-label={chercherVille ? 'Chercher une ville ou une adresse' : 'Rechercher un parking, une ville ou une adresse'}
      autocomplete="off"
      use:pretATaper
    />
    </form>
    <PropositionsVilles texte={recherche} max={chercherVille ? 8 : liste.length ? 3 : 6} bavard={chercherVille || !liste.length} onchoix={choisirVille} />
    <RechercheAdresse bind:this={rechercheAdresse} texte={recherche} {ville} onchoix={choisirAdresse} />
    {#if !chercherVille}
    <div class="ligne">
      <label>
        Trier par
        <select bind:value={() => tri, (v) => (triChoisi = v)}>
          {#if avecVehicule}<option value="passe">ça passe d’abord</option>{/if}
          {#if lieu}<option value="proches">les plus proches</option>{/if}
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
    {#if lieu}
      <div class="lieu">
        <span>{{ moi: '📍', ville: '🏙️', adresse: '📮' }[lieu.type]} {lieu.type === 'moi' ? lieu.nom : lieu.type === 'adresse' ? `${lieu.nom}, ${lieu.detail}` : `Autour ${deVille(lieu.nom)}`} · {rayon / 1000} km</span>
        {#if lieu.type === 'ville'}<EtoileVille {lieu} />{/if}
        <button class="quitter" onclick={onquitterlieu} aria-label={lieu.ville ? `Revenir à ${lieu.ville.nom}` : 'Revenir aux parkings autour de la carte'}>✕</button>
      </div>
      {#if etatLieu === 'chargement'}<div class="compte" role="status">Chargement des parkings…</div>
      {:else if etatLieu === 'echec'}<div class="compte" role="status">Certains parkings ne sont pas chargés : vérifie ta connexion</div>{/if}
    {:else if autour}<div class="compte">Autour du centre de la carte (30 km, {MAX_LISTE} parkings au plus)</div>{/if}
    <div class="compte">
      {#if !sansResultat}{liste.length} parking{liste.length > 1 ? 's' : ''}{/if}
      {#if resultatFiltre.actif && resultatFiltre.nbInconnus > 0}
        {#if !sansResultat}·{/if}
        {#if filtre.afficherInconnus}
          dont {resultatFiltre.nbInconnus} à hauteur inconnue
          <button class="lien" onclick={() => changerFiltre('afficherInconnus', false)}>Masquer</button>
        {:else}
          {phraseInconnus(resultatFiltre.nbInconnus)}
          <button class="lien" onclick={() => changerFiltre('afficherInconnus', true)}>Afficher</button>
        {/if}
      {/if}
      {#if lieu && parkings.length >= MAX_LISTE} · les {MAX_LISTE} plus proches{/if}
    </div>
    {/if}
  </div>

  {#if chercherVille}
    {#if !recherche.trim()}<p class="aide">Tape le nom d’une ville, par exemple « Poitiers », ou une adresse. La carte s’y placera.</p>{/if}
  {:else}
  <ul>
    {#each liste as p (p.id)}
      {@const e = etats[p.id]}
      {@const t = tarifs.get(p.id)}
      {@const v = verdicts.get(p.id)!}
      {@const a = restrictionAffichee(p, jour)}
      {@const d = dureeLimitee(p)}
      <li>
        <button onclick={() => onselect(p.id)}>
          <!-- À droite : la hauteur, et le tarif d'une heure juste en dessous, comme sur la carte -->
          <div class="pastilles">
            <span class="pastille" style:border-color={COULEURS_PASTILLE[apparence(p, v.statut, jour)]} aria-hidden="true">
              {hauteurAffichee(p, v) ?? '?'}
            </span>
            {#if t}<span class="pastille-tarif" class:gratuit={t.prixHeure === 0}>{t.texte}</span>
            {:else if payantSansPrix(p)}<span class="pastille-payant" role="img" aria-label={PHRASE_PAYANT_SANS_PRIX} title={PHRASE_PAYANT_SANS_PRIX}>€</span>{/if}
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
                {:else if v.ressortir === 'impossible'}✕ {phraseRessortir(v)}
                {:else if v.interieurInconnu && v.statut === 'orange'}! {passePeutEtre(v) ? 'passe peut-être' : tresRisque(v) ? 'très risqué' : 'de justesse'} · {phraseInterieurInconnu(v)}
                {:else if passePeutEtre(v) && !v.partielle}! passe peut-être
                {:else if passePeutEtre(v)}! passe peut-être · hauteur à vérifier
                {:else if v.statut === 'orange'}! {tresRisque(v) ? 'très risqué' : 'de justesse'} · marge {formatMarge(v.margeMm!)}
                {:else}✕ trop bas · il manque {formatMarge(v.margeMm!)}{v.zoneHaute ? ' (zone haute possible)' : ''}{/if}{#if v.ressortir === 'doute'}
                  · sortie trop basse{/if}{#if v.selonEntree}
                  · selon l’entrée{/if}
              </div>
            {:else if avecVehicule}
              <div class="verdict gris">{v.entreeConnueTropBasse != null ? phraseEntreeTropBasse(v.entreeConnueTropBasse) : 'hauteur inconnue : vérifie le panneau'}</div>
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
              {#if d?.courte}<span class="acces duree"><span aria-hidden="true">⏱️</span> {d.minutes != null ? `${d.texte} max` : d.texte}</span>{/if}
              {#if distances.has(p.id)}<span class="distance">{formatDistance(distances.get(p.id)!)}</span>{/if}
              <span>{LIBELLES_TYPE[p.type]}</span>
              <!-- « Fermé » du direct en doublon de l'étiquette « fermé » : la capacité à la place -->
              {#if e && !fermeDirectEnDoublon(a, e.etat)}<PlacesDirect etat={e} capacite={p.capacite} />{:else if p.capacite}<span>{p.capacite} places</span>{/if}
              {#if !t && p.tarifsAVerifier}<span class="doux">tarif à vérifier</span>{/if}

              {#if d && !d.courte}<span>{d.minutes != null ? `max ${d.texte}` : d.texte}</span>{/if}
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
          : sansResultat
            ? ''
            : lieu && !parkings.length
              ? etatLieu === 'charge'
                ? `Aucun parking connu à moins de ${rayon / 1000} km.`
                : ''
              : 'Aucun parking ne correspond.'}
      </li>
    {/each}
  </ul>
  {/if}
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
  .lieu {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 8px;
    padding-left: 12px;
    border-radius: 10px;
    background: var(--fond-doux);
    font-size: 14px;
    font-weight: 600;
  }
  .lieu > span {
    flex: 1;
    min-width: 0;
  }
  .quitter {
    flex: none;
    width: 44px;
    height: 40px;
    border: 0;
    background: none;
    font: inherit;
    color: var(--texte-doux);
    cursor: pointer;
  }
  .distance {
    font-weight: 600;
    color: var(--texte);
  }
  .aide {
    margin: 0;
    padding: 16px;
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

<script lang="ts">
  import type { EtatDirect, Parking } from '../lib/model.ts';
  import { formatHauteur, hauteurReference } from '../lib/hauteur.ts';
  import { formatDate, formatHeure, formatPrix, libelleFicheSource, LIBELLES_SOURCE, lienSource, segmentsRemarque, selonHauteur } from '../lib/format.ts';
  import PlacesDirect from './PlacesDirect.svelte';
  import VerdictParking from './VerdictParking.svelte';
  import IconeQuestion from './IconeQuestion.svelte';
  import CorrectionParking from './CorrectionParking.svelte';
  import ServicesParking from './ServicesParking.svelte';
  import ItineraireParking from './ItineraireParking.svelte';
  import type { Correction } from '../lib/corrections.ts';
  import { totalComptageDifferent } from '../lib/services.ts';
  import { formatHoraires } from '../lib/horaires.ts';
  import { evaluerAcces, hauteurFiche } from '../lib/acces.ts';
  import { entreeChoisie } from '../lib/entree.svelte.ts';
  import { positionRecente } from '../lib/position.svelte.ts';
  import { dureeLimitee } from '../lib/duree.ts';
  import { payantSansPrix, resumePrixNote, resumeTarif, sourceDesTarifs } from '../lib/tarif.ts';
  import { MOIS_PRIX, prixEtonnant } from '../lib/prix.ts';
  import PrixParking from './PrixParking.svelte';
  import {
    CONSEIL_NON_PRECISE,
    contreditParLeDirect,
    estFermeOuAVerifier,
    phraseRestriction,
    restrictionAffichee,
    restrictionAvantVerdict,
    sourceRestriction,
  } from '../lib/restriction.ts';

  interface Props {
    parking: Parking;
    /** Comptage en direct (moins de 2 h) */
    etat?: EtatDirect;
    /** Dernier comptage reçu, même ancien : sa date dit depuis quand le comptage est arrêté */
    etatAncien?: EtatDirect;
    vehiculeMm: number | null;
    vehiculeNom: string | null;
    correction: Correction | null;
    onmasque: () => void;
    onagrandir: () => void;
  }
  let { parking: p, etat, etatAncien, vehiculeMm, vehiculeNom, correction, onmasque, onagrandir }: Props = $props();

  const h = $derived(p.hauteur);
  const ref = $derived(hauteurReference(h));
  /**
   * Verdict par l'entrée choisie par l'utilisateur, gardée même trop basse tant qu'elle existe ;
   * sinon une où l'on passe, la plus proche d'abord
   */
  const acces = $derived(
    evaluerAcces(p, vehiculeMm, entreeChoisie.choix?.parkingId === p.id ? entreeChoisie.choix.libelle : null, positionRecente()),
  );
  /** Hauteur en gros accordée au verdict ; parking et entrée détaillés quand l'entrée est plus basse */
  const hf = $derived(hauteurFiche(p, acces));
  /** Total du comptage en direct (« 391 libres / 585 ») quand il diffère de la capacité publiée */
  const comptage = $derived(totalComptageDifferent(p.capacite, etat));
  /** « Tarifs selon Bordeaux Métropole (fiche mise à jour en mars 2026), à titre indicatif » */
  const sourceTarifs = $derived(sourceDesTarifs(p));
  /** Prix notés par l'utilisateur et encore bons : ils remplacent « Payant, prix inconnu » ou « Gratuit » */
  const prixAJour = $derived(!!p.prixNote?.tarifs.length && !p.prixNote.ancien);
  /** Qui peut entrer (abonnés, fermé…), d'après la date du jour */
  const restriction = $derived(restrictionAffichee(p));
  const duree = $derived(dureeLimitee(p));
</script>

{#snippet blocRestriction(restriction: NonNullable<ReturnType<typeof restrictionAffichee>>)}
  {@const ferme = estFermeOuAVerifier(restriction)}
  <div class="bloc restriction" class:ferme role="note">
    <span class="icone" aria-hidden="true">{ferme ? '⛔' : restriction.r.type === 'autocars' ? '🚌' : '🔒'}</span>
    <div>
      <strong>{phraseRestriction(restriction.r, restriction.etat)}</strong>
      <div class="detail source">{sourceRestriction(restriction.r)}</div>
      {#if contreditParLeDirect(restriction, etat?.etat)}
        <div class="detail alerte">⚠ Le comptage en direct le dit pourtant ouvert{formatHeure(etat?.date) ? ` ${formatHeure(etat?.date)}` : ''}.</div>
      {/if}
    </div>
  </div>
{/snippet}

<div class="fiche">
  <!-- Fermé, réouverture à vérifier, réservé aux autocars : avant le verdict de hauteur ; autres restrictions : juste après -->
  {#if restriction && restrictionAvantVerdict(restriction)}{@render blocRestriction(restriction)}{/if}

  <VerdictParking parking={p} {acces} {vehiculeMm} {vehiculeNom} />

  {#if restriction && !restrictionAvantVerdict(restriction)}{@render blocRestriction(restriction)}{/if}

  {#if duree?.courte}
    <!-- Arrêt minute ou moins d'une heure : à savoir avant d'y aller, même si l'on passe -->
    <div class="bloc restriction" role="note">
      <span class="icone" aria-hidden="true">⏱️</span>
      <div>
        <strong>{duree.minutes != null ? `${duree.texte} maximum` : 'Arrêt minute'}</strong>
        <div class="detail">{duree.minutes != null ? 'Durée de stationnement limitée, selon OpenStreetMap' : 'Pour déposer ou prendre quelqu’un, pas pour se garer'}</div>
      </div>
    </div>
  {/if}

  {#if !restriction && p.accesNonPrecise}
    <!-- Parking connu d'OpenStreetMap seul, sans rien qui dise qu'il est public -->
    <div class="bloc restriction" role="note">
      <span class="icone"><IconeQuestion taille={22} /></span>
      <div>
        <strong>Accès non précisé</strong>
        <div class="detail">{CONSEIL_NON_PRECISE}</div>
        <div class="detail source">OpenStreetMap ne donne ni nom, ni exploitant, ni tarif, ni hauteur, ni accès.</div>
      </div>
    </div>
  {/if}

  <div class="bloc hauteur" class:inconnue={hf.inconnue}>
    <div class="etiquette">Hauteur max</div>
    <div class="valeur">{hf.valeur}</div>
    {#if hf.detail}
      {#each hf.detail as ligne (ligne)}
        <div class="detail">{ligne}</div>
      {/each}
    {:else if h?.max != null && ref != null && h.max > ref}
      <div class="detail">Zone haute jusqu’à {formatHauteur(h.max)}{h.zoneMax ? ` (${h.zoneMax})` : ''}</div>
    {/if}
    {#if h?.remarque}
      <div class="detail alerte">⚠ {h.remarque}</div>
    {/if}
    {#if h && !hf.detail}
      <div class="detail source">{h.source === 'indigo' ? selonHauteur(h.source).replace('selon', 'Selon') : `Source : ${LIBELLES_SOURCE[h.source]}`}</div>
    {/if}
  </div>

  <ItineraireParking parking={p} {acces} avecVehicule={vehiculeMm != null} />

  <ServicesParking parking={p} />

  {#if p.tempsReel}
    <div class="bloc">
      <div class="etiquette">Places disponibles</div>
      {#if etat}
        <PlacesDirect {etat} capacite={p.capacite} grand />
        <div class="detail">Mis à jour {formatHeure(etat.date)}</div>
      {:else if etatAncien}
        <!-- Comptage arrêté : aucun chiffre, il pourrait envoyer vers un parking plein -->
        <div class="detail alerte">
          Pas de comptage en direct : {formatHeure(etatAncien.date)
            ? `la dernière donnée date du ${formatDate(etatAncien.date)}.`
            : 'la donnée reçue n’est pas datée.'}
        </div>
      {:else}
        <div class="detail">Chargement des places en direct…</div>
      {/if}
    </div>
  {/if}

  <dl class="infos">
    <dt>Capacité</dt>
    <dd>
      {p.capacite != null ? `${p.capacite} places` : 'non renseignée'}
      {#if comptage != null}
        <div class="precision">Le comptage des places libres en direct porte sur {comptage} places.</div>
      {/if}
    </dd>
    <dt>Durée max</dt>
    <dd>{duree?.texte ?? (/^(no|none|unlimited|unrestricted)$/i.test(p.dureeMax ?? '') ? 'sans limite' : 'non renseignée')}</dd>
    {#if p.horaires}
      <dt>Horaires</dt>
      <!-- Traduits en français ; texte brut d'OpenStreetMap si le format est trop complexe -->
      {@const lignes = formatHoraires(p.horaires)}
      {#if lignes}
        <dd>{#each lignes as ligne, i (i)}<div>{ligne}</div>{/each}</dd>
      {:else}
        <dd class="code">{p.horaires}</dd>
      {/if}
    {/if}
    {#if p.adresse}
      <dt>Adresse</dt>
      <dd>{p.adresse}</dd>
    {/if}
    {#if p.exploitant}
      <dt>Exploitant</dt>
      <dd>{p.exploitant}</dd>
    {/if}
  </dl>

  <h3>Tarifs</h3>
  {#if p.prixNote}
    <!-- Prix notés par l'utilisateur : en tableau, avant ceux de la source -->
    {@const r = resumePrixNote(p.prixNote)}
    {@const gratuit = p.prixNote.tarifs.length === 1 && r?.prixHeure === 0}
    {@const etonnant = prixEtonnant(p.prixNote.tarifs)}
    {#if !p.prixNote.ancien}
      <p class="prix-note" class:titre={p.tarifs?.length}>
        {#if r}<span class="pastille-tarif" class:gratuit={r.prixHeure === 0}>{r.texte}</span>{/if}
        <span>{r ? 'noté' : 'Noté'} par toi le {formatDate(p.prixNote.le)}</span>
      </p>
    {:else}
      <!-- Trop ancien : plus de pastille nulle part, la source reprend la main -->
      <p class="a-verifier">
        ⚠ {gratuit ? 'Gratuit, noté' : 'Noté'} par toi le {formatDate(p.prixNote.le)} : plus de {MOIS_PRIX} mois. Vérifie si c’est toujours valable.
      </p>
    {/if}
    {#if p.prixNote.tarifs.length && !gratuit}
      <table class="tarifs">
        <tbody>
          {#each p.prixNote.tarifs as t (t.libelle)}<tr><th>{t.libelle}</th><td>{formatPrix(t.prix)}</td></tr>{/each}
        </tbody>
      </table>
    {/if}
    {#if etonnant}<p class="a-verifier">⚠ Prix à vérifier : {etonnant}.</p>{/if}
    {#if p.prixNote.remarque}<p class="note">📝 {p.prixNote.remarque}</p>{/if}
    {#if p.tarifs?.length && p.sourceTarifs}
      <!-- Deux tableaux : chacun son titre, et la pastille du côté qui donne le prix d'une heure -->
      {@const t = r && !p.prixNote.ancien ? null : resumeTarif(p)}
      <p class="prix-note titre source-titre">
        {#if t}<span class="pastille-tarif" class:gratuit={t.prixHeure === 0}>{t.texte}</span>{/if}
        <span>Prix de {LIBELLES_SOURCE[p.sourceTarifs]}</span>
      </p>
    {/if}
  {/if}
  {#if p.tarifsAVerifier}
    <!-- Incohérence de la source, repérée à la génération : rien n'est corrigé -->
    <p class="a-verifier">⚠ Tarif à vérifier : {p.tarifsAVerifier.raison}.</p>
  {/if}
  {#if p.gratuit && !p.tarifsAVerifier}
    {#if !prixAJour}<p>Gratuit</p>{/if}
  {:else if p.tarifs?.length}
    <table class="tarifs">
      <tbody>
        {#each p.tarifs as t (t.libelle)}
          {@const douteuse = p.tarifsAVerifier?.lignes.includes(t.libelle)}
          <tr class:douteuse>
            <th>{t.libelle}{#if douteuse}<span class="marque">⚠ à vérifier</span>{/if}</th>
            <td>{formatPrix(t.prix)}</td>
          </tr>
        {/each}
        {#if p.abonnementMois}
          <tr><th>Abonnement mensuel</th><td>{formatPrix(p.abonnementMois)}</td></tr>
        {/if}
      </tbody>
    </table>
  {:else if p.gratuit === false}
    {#if !prixAJour}<p class="payant">{#if payantSansPrix(p)}<span class="pastille-payant" aria-hidden="true">€</span>{/if} Payant, prix inconnu.</p>{/if}
  {:else if !p.prixNote?.tarifs.length}
    <p class="doux">Non renseignés.</p>
  {/if}
  {#if sourceTarifs}
    <p class="source-tarifs">{sourceTarifs}.</p>
  {/if}
  <!-- « Chercher » ou « Voir les tarifs », et « Noter » à côté. Un formulaire ouvert ne passe pas d'un parking à l'autre -->
  {#key p.id}<PrixParking parking={p} {correction} {onagrandir} />{/key}

  {#if p.infos}
    <!-- Liens bruts des données remplacés par des liens courts, chacun sur sa ligne : rien ne déborde -->
    {@const segments = segmentsRemarque(p.infos)}
    {@const texte = segments.filter((seg) => !seg.url).map((seg) => seg.texte).join(' ')}
    {#if texte}
      <h4 class="titre-remarque">Remarque de {LIBELLES_SOURCE[p.sources.find((s) => s.id !== 'osm')?.id ?? 'bordeaux-metropole']}</h4>
      <p class="note remarque">{texte}</p>
    {/if}
    {#each segments.filter((seg) => seg.url) as lien (lien.url)}
      <p><a href={lien.url} target="_blank" rel="noopener">{lien.texte} ↗</a></p>
    {/each}
  {/if}

  <h3>Sources</h3>
  <ul class="sources">
    {#each p.sources as s (s.id + s.ref)}
      {@const lien = lienSource(s.id, s.ref)}
      {@const libelle = libelleFicheSource(s, p.sources)}
      <li>
        {#if lien}<a href={lien} target="_blank" rel="noopener">{libelle}</a>{:else}{libelle}{/if}
        {#if s.date}· modifié le {formatDate(s.date)}{/if}
      </li>
    {/each}
  </ul>

  <p class="avertissement">
    Information indicative, issue de données ouvertes. Seule la signalisation à l’entrée du parking fait foi.
  </p>

  <div class="pied">
    {#key p.id}<CorrectionParking parking={p} {correction} {onmasque} {onagrandir} />{/key}
  </div>
</div>

<style>
  .fiche {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .bloc {
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--fond-doux);
  }
  .restriction {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    border: 1px solid var(--bordure);
  }
  .restriction.ferme {
    position: relative;
    overflow: hidden;
    padding-top: 18px;
    border-color: var(--texte-doux);
  }
  /* Fine bande de chantier en haut du bloc, comme le contour des marqueurs fermés (décorative) */
  .restriction.ferme::before {
    content: '';
    position: absolute;
    inset: 0 0 auto 0;
    height: 6px;
    background: repeating-linear-gradient(-45deg, var(--jaune-chantier) 0 8px, var(--noir-chantier) 8px 16px);
  }
  .restriction .icone {
    font-size: 20px;
    line-height: 1.2;
  }
  .etiquette {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--texte-doux);
  }
  .hauteur .valeur {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.2;
  }
  .hauteur.inconnue .valeur {
    color: var(--texte-doux);
  }
  .detail {
    font-size: 14px;
    margin-top: 2px;
  }
  .source {
    color: var(--texte-doux);
    font-size: 12px;
  }
  .alerte {
    color: #a35a00;
  }
  .infos {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 6px 16px;
    margin: 0;
  }
  dt {
    color: var(--texte-doux);
  }
  dd {
    margin: 0;
  }
  .pied {
    padding-top: 12px;
    border-top: 1px solid var(--bordure);
  }
  .precision {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .code {
    font-family: ui-monospace, monospace;
    font-size: 13px;
  }
  h3 {
    margin: 8px 0 0;
    font-size: 15px;
  }
  .tarifs {
    border-collapse: collapse;
    width: 100%;
  }
  .tarifs th,
  .tarifs td {
    padding: 5px 0;
    border-bottom: 1px solid var(--bordure);
    text-align: left;
    font-weight: normal;
  }
  .tarifs td {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .tarifs .douteuse th,
  .tarifs .douteuse td {
    color: #a35a00;
    background: #fff6e5;
  }
  .marque {
    margin-left: 8px;
    font-size: 13px;
  }
  .a-verifier {
    padding: 8px 10px;
    border-radius: 8px;
    background: #fff6e5;
    color: #a35a00;
    font-size: 14px;
  }
  .payant {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--texte-doux);
  }
  .prix-note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 14px;
  }
  .prix-note.titre {
    font-weight: 600;
  }
  .source-titre {
    margin-top: 8px;
  }
  .source-tarifs {
    color: var(--texte-doux);
    font-size: 12px;
  }
  p {
    margin: 0;
  }
  .doux,
  .note {
    color: var(--texte-doux);
  }
  .note {
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
  }
  .titre-remarque {
    margin: 14px 0 2px;
    font-size: 14px;
    font-weight: 600;
  }
  .remarque {
    margin-top: 0;
  }
  .sources {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
  }
  .avertissement {
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: 10px;
    background: #fff6e5;
    color: #6b4500;
    font-size: 13px;
  }
</style>

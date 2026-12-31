<script lang="ts">
  // Dans la fiche, sous les tarifs : chercher les tarifs (ou les voir sur le site du parking), et à côté noter soi-même le prix d'une heure ou « gratuit », et si l'on veut d'autres
  // durées et une note. Tout reste sur le téléphone (aussi dans Paramètres › Mes corrections).
  import { tick } from 'svelte';
  import type { Parking } from '../lib/model.ts';
  import { saisieDe, type Correction } from '../lib/corrections.ts';
  import { actionTarifs, MOTEUR, texteRecherche } from '../lib/liens.ts';
  import { resumeTarif } from '../lib/tarif.ts';
  import { noterPrix, retirerPrix } from '../lib/corrections.svelte.ts';
  import { empreinteDe } from '../lib/empreinte.ts';
  import { AUTRES_DUREES, lireFormulaire, prixEtonnant, REMARQUE_MAX, tarifsDe, UNE_HEURE, type SaisiePrix } from '../lib/prix.ts';

  interface Props {
    parking: Parking;
    correction: Correction | null;
    /** Le formulaire a besoin de place : la fiche passe en plein écran */
    onagrandir: () => void;
  }
  let { parking, correction, onagrandir }: Props = $props();

  let ouvert = $state(false);
  let textes = $state<Record<string, string>>({});
  let gratuit = $state(false);
  let remarque = $state('');
  let avecDurees = $state(false);
  let tentative = $state(false);
  let aConfirmer = $state(false);
  let formulaire = $state<HTMLFormElement>();

  /** « Voir les tarifs », « Site du parking » ou « Chercher les tarifs » */
  const action = $derived(actionTarifs(parking));
  const note = $derived(parking.prixNote);
  /** Plusieurs choses notées : « mes prix », et l'effacement demande confirmation */
  const plusieurs = $derived((note?.tarifs.length ?? 0) > 1 || (!!note?.tarifs.length && !!note.remarque));
  const lu = $derived(lireFormulaire({ textes, gratuit, remarque }));
  const erreurs = $derived(tentative ? lu.erreurs : {});
  /** Prix bizarre : signalé pendant la saisie, sans empêcher d'enregistrer */
  const etonnant = $derived(prixEtonnant(tarifsDe(lu.saisie)));
  /** Prix d'une heure de la source : il reste sur la carte si l'on n'en note pas */
  const heureSource = $derived(resumeTarif({ ...parking, prixNote: { tarifs: tarifsDe({ prixDurees: [{ libelle: 'Nuit', prix: 1 }] }), le: '' } }));
  const sansHeure = $derived(!gratuit && !!lu.saisie.prixDurees && lu.saisie.prixHeure == null && !Object.keys(lu.erreurs).length);

  function ouvrir() {
    const s = correction ? saisieDe(correction) : {};
    gratuit = s.prixHeure === 0 && !s.prixDurees;
    textes = gratuit ? {} : Object.fromEntries(tarifsDe(s).map((t) => [t.libelle, t.prix.toFixed(2).replace('.', ',')]));
    remarque = s.prixRemarque ?? '';
    avecDurees = !!s.prixDurees;
    tentative = false;
    aConfirmer = false;
    ouvert = true;
    onagrandir();
  }

  async function ajouterDurees() {
    avecDurees = true;
    await tick();
    formulaire?.querySelector<HTMLInputElement>('.durees input')?.focus();
  }

  const noter = (saisie: SaisiePrix) => noterPrix(parking.id, parking.nom, saisie, empreinteDe(parking));

  async function enregistrer(e: SubmitEvent) {
    e.preventDefault();
    tentative = true;
    if (Object.keys(lu.erreurs).length) {
      await tick();
      formulaire?.querySelector<HTMLInputElement>('[aria-invalid=true]')?.focus();
      return;
    }
    await noter(lu.saisie);
    ouvert = false;
  }
</script>

{#if action || !ouvert}
  <!-- Textes courts, sur une ligne à deux boutons ; complets pour les lecteurs d'écran -->
  <div class="duo" class:seul={!action || ouvert}>
    {#if action}
      <!-- noreferrer : le site ouvert ne sait pas d'où l'on vient -->
      <a class="bouton" href={action.url} target="_blank" rel="noopener noreferrer" aria-label={action.libelle}>
        {#if action.type === 'recherche'}<span aria-hidden="true">🔍</span> Chercher{:else}{action.libelle}{/if} <span aria-hidden="true">↗</span>
      </a>
    {/if}
    {#if !ouvert}
      <button class="bouton" onclick={ouvrir} aria-label={note ? `Modifier ${plusieurs ? 'mes' : 'mon'} prix` : 'Noter un prix'}>
        <span aria-hidden="true">✏️</span> {note ? 'Modifier' : action ? 'Noter' : 'Noter un prix'}
      </button>
    {/if}
  </div>
{/if}
{#if action?.type === 'recherche'}
  <p class="recherche">Recherche {MOTEUR.nom} : «&nbsp;{texteRecherche(parking)}&nbsp;».</p>
{/if}

{#if ouvert}
  <form bind:this={formulaire} onsubmit={enregistrer} novalidate>
    <p class="titre">Noter un prix <span>(pour toi seulement, sur ce téléphone)</span></p>
    <label class="champ heure">
      <span>Prix d’une heure, en euros</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        bind:value={() => textes[UNE_HEURE] ?? '', (v) => (textes[UNE_HEURE] = v)}
        inputmode="decimal"
        autocomplete="off"
        placeholder="ex. 2,40"
        disabled={gratuit}
        aria-invalid={!!erreurs[UNE_HEURE]}
        autofocus
      />
      {#if erreurs[UNE_HEURE]}<span class="erreur-champ">{erreurs[UNE_HEURE]}</span>{/if}
      {#if sansHeure}<span class="aide">{heureSource ? `Sans prix d’une heure, la carte garde celui de la source (${heureSource.texte}).` : 'Sans prix d’une heure, pas de prix sur la carte ni dans la Liste.'}</span>{/if}
    </label>
    <label class="case"><input type="checkbox" bind:checked={gratuit} /> Gratuit</label>
    {#if !gratuit}
      {#if avecDurees}
        <fieldset class="durees">
          <legend>Autres durées, en euros <span class="aide">(facultatif)</span></legend>
          {#each AUTRES_DUREES as libelle (libelle)}
            <label class="champ duree">
              <span>{libelle}</span>
              <input bind:value={() => textes[libelle] ?? '', (v) => (textes[libelle] = v)} inputmode="decimal" autocomplete="off" aria-invalid={!!erreurs[libelle]} />
              {#if erreurs[libelle]}<span class="erreur-champ">{erreurs[libelle]}</span>{/if}
            </label>
          {/each}
        </fieldset>
      {:else}
        <button type="button" class="bouton" onclick={ajouterDurees}>+ Ajouter d’autres durées</button>
      {/if}
    {/if}
    <label class="champ">
      <span>Note <span class="aide">(facultatif)</span></span>
      <textarea bind:value={remarque} rows="2" maxlength={REMARQUE_MAX} placeholder="ex. samedi : 1 h 30 gratuite"></textarea>
    </label>
    <!-- Reste visible au-dessus du clavier, quel que soit le champ -->
    <div class="pied">
      {#if etonnant}<p class="etonnant" role="status">⚠ Prix à vérifier : {etonnant}. Tu peux quand même enregistrer.</p>{/if}
      <div class="boutons">
        <button type="button" class="bouton" onclick={() => (ouvert = false)}>Annuler</button>
        <button type="submit" class="bouton bouton-principal">Enregistrer</button>
      </div>
    </div>
  </form>
{:else if aConfirmer}
  <div class="actions confirmer">
    <span>Effacer tes prix notés ?</span>
    <button class="bouton" onclick={() => (aConfirmer = false)}>Non</button>
    <button class="bouton bouton-danger" onclick={() => retirerPrix(parking.id).then(() => (aConfirmer = false))}>Oui, effacer</button>
  </div>
{:else if note && correction}
  <div class="actions">
    {#if note.ancien}<button class="lien" onclick={() => noter(saisieDe(correction))}>✓ Toujours valable</button>{/if}
    <button class="lien" onclick={() => (plusieurs ? (aConfirmer = true) : retirerPrix(parking.id))}>🗑️ Effacer {plusieurs ? 'mes' : 'mon'} prix</button>
  </div>
{/if}

<style>
  .duo {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .duo.seul {
    grid-template-columns: 1fr;
  }
  .duo .bouton {
    padding-inline: 8px;
    white-space: nowrap;
  }
  .recherche {
    margin: 0;
    color: var(--texte-doux);
    font-size: 12px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }
  .confirmer {
    align-items: center;
    gap: 8px;
  }
  .confirmer span {
    margin-right: auto;
    font-weight: 600;
  }
  .lien {
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--bleu);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .titre {
    margin: 0;
    font-weight: 700;
  }
  .titre span {
    font-weight: normal;
    font-size: 13px;
    color: var(--texte-doux);
  }
  .case {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
  }
  .durees {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 16px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 8px;
    padding: 0;
    font-weight: 600;
  }
  legend .aide,
  .champ .aide {
    font-weight: normal;
  }
  .duree {
    flex-flow: row wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .duree > span:first-child {
    width: 48px;
  }
  .duree input {
    flex: 1;
    width: 0;
  }
  .duree .erreur-champ {
    width: 100%;
  }
  textarea {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--bordure-forte);
    border-radius: 10px;
    font: inherit;
    background: var(--fond);
    color: var(--texte);
    resize: none;
  }
  /* Champ choisi : jamais caché derrière les boutons */
  input,
  textarea {
    scroll-margin: 40px 0 130px;
  }
  /* À l'ouverture : « Gratuit » et « + Ajouter d'autres durées » visibles aussi, au-dessus des boutons */
  .heure input {
    scroll-margin-bottom: 200px;
  }
  .pied {
    position: sticky;
    bottom: 0;
    padding: 8px 0;
    background: var(--fond);
    border-top: 1px solid var(--bordure);
  }
  .etonnant {
    margin: 0 0 8px;
    padding: 6px 10px;
    border-radius: 8px;
    background: #fff6e5;
    color: #a35a00;
    font-size: 14px;
  }
  .boutons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>

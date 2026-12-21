<script lang="ts">
  // Dans la fiche : corriger la hauteur max pour soi, ou masquer le parking.
  // Tout reste sur le téléphone (Paramètres › Mes corrections pour annuler).
  import type { Parking } from '../lib/model.ts';
  import type { Correction } from '../lib/corrections.ts';
  import { corrigerHauteur, masquer, retirerHauteur } from '../lib/corrections.svelte.ts';
  import { erreurHauteur, lireNombre } from '../lib/vehicule.ts';
  import { hauteurReference } from '../lib/hauteur.ts';
  import { empreinteDe } from '../lib/empreinte.ts';

  interface Props {
    parking: Parking;
    correction: Correction | null;
    /** Appelé après masquage (la fiche se ferme) */
    onmasque: () => void;
    /** Le formulaire a besoin de place : la fiche passe en plein écran */
    onagrandir: () => void;
  }
  let { parking, correction, onmasque, onagrandir }: Props = $props();

  let mode = $state<'repos' | 'hauteur' | 'masquer'>('repos');
  let saisie = $state('');
  let sansLimite = $state(false);
  let note = $state('');
  let tentative = $state(false);

  const cm = $derived(lireNombre(saisie));
  const erreur = $derived(sansLimite ? null : erreurHauteur(cm));
  const aHauteur = $derived(correction?.hauteurMm != null || !!correction?.sansLimite);

  function ouvrirHauteur() {
    const actuelle = correction?.hauteurMm ?? (hauteurReference(parking.hauteur) != null ? hauteurReference(parking.hauteur)! * 1000 : null);
    saisie = actuelle != null ? String(actuelle / 10).replace('.', ',') : '';
    sansLimite = !!correction?.sansLimite;
    note = correction?.note ?? '';
    tentative = false;
    mode = 'hauteur';
    onagrandir();
  }

  async function enregistrer(e: SubmitEvent) {
    e.preventDefault();
    tentative = true;
    if (erreur) return;
    await corrigerHauteur(parking.id, parking.nom, sansLimite ? null : Math.round(cm! * 10), sansLimite, note, empreinteDe(parking));
    mode = 'repos';
  }

  async function confirmerMasquage() {
    await masquer(parking.id, parking.nom, true, empreinteDe(parking));
    mode = 'repos';
    onmasque();
  }
</script>

<div class="correction">
  {#if mode === 'repos'}
    <div class="actions">
      <button class="lien" onclick={ouvrirHauteur}>✏️ {aHauteur ? 'Modifier ma correction' : 'Corriger la hauteur'}</button>
      {#if aHauteur}
        <button class="lien" onclick={() => retirerHauteur(parking.id, parking.nom)}>↺ Revenir à la donnée d’origine</button>
      {/if}
      <button
        class="lien"
        onclick={() => {
          mode = 'masquer';
          onagrandir();
        }}>🙈 Masquer ce parking</button
      >
    </div>
  {:else if mode === 'hauteur'}
    <form onsubmit={enregistrer} novalidate class="encart">
      <p class="titre">Corriger la hauteur max <span>(pour toi seulement, sur ce téléphone)</span></p>
      <label class="champ">
        <span>Hauteur indiquée à l’entrée, en cm</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          bind:value={saisie}
          inputmode="decimal"
          placeholder="ex. 190"
          disabled={sansLimite}
          aria-invalid={tentative && !!erreur}
          autofocus
        />
        {#if tentative && erreur}<span class="erreur-champ">{erreur}</span>{/if}
      </label>
      <label class="case"><input type="checkbox" bind:checked={sansLimite} /> Pas de limite de hauteur</label>
      <label class="champ">
        <span>Note <span class="aide">(facultatif)</span></span>
        <input bind:value={note} placeholder="ex. panneau vu le 20/12, entrée rue Lombard" />
      </label>
      <div class="boutons">
        <button type="button" class="bouton" onclick={() => (mode = 'repos')}>Annuler</button>
        <button type="submit" class="bouton bouton-principal">Enregistrer</button>
      </div>
    </form>
  {:else}
    <div class="encart encart-attention">
      <p>Masquer « {parking.nom} » de la carte et de la liste ?</p>
      <p class="aide">Tu pourras le réafficher dans Paramètres › Mes corrections.</p>
      <div class="boutons">
        <button class="bouton" onclick={() => (mode = 'repos')}>Annuler</button>
        <button class="bouton bouton-principal" onclick={confirmerMasquage}>Masquer</button>
      </div>
    </div>
  {/if}
  {#if correction && mode === 'repos' && correction.note}
    <p class="note">📝 {correction.note}</p>
  {/if}
</div>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }
  .lien {
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--bleu);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  form,
  .encart {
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
  }
  .boutons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  p {
    margin: 0;
  }
  .note {
    margin-top: 6px;
    font-size: 14px;
    color: var(--texte-doux);
  }
</style>

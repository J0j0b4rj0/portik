<script lang="ts">
  // Dans la fiche, sous les tarifs : noter soi-même le prix d'une heure, ou « gratuit ».
  // Tout reste sur le téléphone (aussi dans Paramètres › Mes corrections).
  import type { Parking } from '../lib/model.ts';
  import { noterPrix, retirerPrix } from '../lib/corrections.svelte.ts';
  import { empreinteDe } from '../lib/empreinte.ts';
  import { erreurPrix, lirePrix } from '../lib/prix.ts';

  interface Props {
    parking: Parking;
    /** Le formulaire a besoin de place : la fiche passe en plein écran */
    onagrandir: () => void;
  }
  let { parking, onagrandir }: Props = $props();

  let ouvert = $state(false);
  let saisie = $state('');
  let gratuit = $state(false);
  let tentative = $state(false);

  const note = $derived(parking.prixNote);
  const prix = $derived(lirePrix(saisie));
  const erreur = $derived(gratuit ? null : erreurPrix(prix));

  function ouvrir() {
    gratuit = note?.heure === 0;
    saisie = note?.heure ? note.heure.toFixed(2).replace('.', ',') : '';
    tentative = false;
    ouvert = true;
    onagrandir();
  }

  const noter = (heure: number) => noterPrix(parking.id, parking.nom, heure, empreinteDe(parking));

  async function enregistrer(e: SubmitEvent) {
    e.preventDefault();
    tentative = true;
    if (erreur) return;
    await noter(gratuit ? 0 : prix!);
    ouvert = false;
  }
</script>

{#if ouvert}
  <form onsubmit={enregistrer} novalidate>
    <p class="titre">Noter le prix d’une heure <span>(pour toi seulement, sur ce téléphone)</span></p>
    <label class="champ">
      <span>Prix d’une heure, en euros</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={saisie} inputmode="decimal" placeholder="ex. 2,40" disabled={gratuit} aria-invalid={tentative && !!erreur} autofocus />
      {#if tentative && erreur}<span class="erreur-champ">{erreur}</span>{/if}
    </label>
    <label class="case"><input type="checkbox" bind:checked={gratuit} /> Gratuit</label>
    <div class="boutons">
      <button type="button" class="bouton" onclick={() => (ouvert = false)}>Annuler</button>
      <button type="submit" class="bouton bouton-principal">Enregistrer</button>
    </div>
  </form>
{:else}
  <div class="actions">
    {#if note}
      {#if note.ancien}<button class="lien" onclick={() => noter(note.heure)}>✓ Toujours valable</button>{/if}
      <button class="lien" onclick={ouvrir}>✏️ Modifier mon prix</button>
      <button class="lien" onclick={() => retirerPrix(parking.id)}>🗑️ Effacer mon prix</button>
    {:else}
      <button class="lien" onclick={ouvrir}>✏️ Noter un prix</button>
    {/if}
  </div>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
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
  }
  .boutons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>

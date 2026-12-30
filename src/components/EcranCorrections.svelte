<script lang="ts">
  // Paramètres › Mes corrections : hauteurs corrigées et parkings masqués,
  // avec de quoi les retrouver sur la carte ou les annuler.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { annuler, corrections, masquer } from '../lib/corrections.svelte.ts';
  import { resumeCorrection } from '../lib/corrections.ts';
  import { formatDate } from '../lib/format.ts';
  import type { Point } from '../lib/geo.ts';

  interface Props {
    /** Identifiants des parkings présents dans les données (les autres ont disparu des sources) */
    connus: Set<string>;
    /** Les parkings autour de ce point sont-ils chargés ? Sinon, un parking inconnu n'a pas disparu */
    charge: (p: Point) => boolean;
    onvoir: (id: string) => void;
  }
  let { connus, charge, onvoir }: Props = $props();

  const liste = $derived([...corrections.liste].sort((a, b) => b.modifieLe.localeCompare(a.modifieLe)));
  let aConfirmer = $state<string | null>(null);
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Mes corrections" parent="parametres" />

    <p class="aide intro">
      Hauteurs que tu as corrigées et parkings que tu as masqués. Ces corrections restent sur ce téléphone et
      priment sur les données ouvertes.
    </p>

    {#if !liste.length}
      <p class="vide">
        Aucune correction pour l’instant. Depuis la fiche d’un parking, tu peux corriger sa hauteur ou le masquer.
      </p>
    {:else}
      <ul>
        {#each liste as c (c.id)}
          <li>
            <div class="infos">
              <strong>{c.nom}</strong>
              <span class="resume">{resumeCorrection(c)}</span>
              {#if c.note}<span class="note">📝 {c.note}</span>{/if}
              <span class="date">
                le {formatDate(c.modifieLe)}{connus.has(c.id)
                  ? ''
                  : !c.empreinte || charge(c.empreinte)
                    ? ' · parking absent des données actuelles'
                    : ' · parking pas encore chargé'}
              </span>
            </div>
            <div class="actions">
              {#if aConfirmer === c.id}
                <span class="question">Annuler cette correction ?</span>
                <button class="bouton" onclick={() => (aConfirmer = null)}>Non</button>
                <button class="bouton bouton-danger" onclick={() => annuler(c.id).then(() => (aConfirmer = null))}>
                  Oui, annuler
                </button>
              {:else}
                {#if c.masque}
                  <button class="bouton" onclick={() => masquer(c.id, c.nom, false)}>Réafficher</button>
                {:else if connus.has(c.id)}
                  <button class="bouton" onclick={() => onvoir(c.id)}>Voir sur la carte</button>
                {/if}
                <button class="bouton" onclick={() => (aConfirmer = c.id)}>Annuler la correction</button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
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
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  li {
    padding: 12px;
    border: 1px solid var(--bordure);
    border-radius: 14px;
  }
  .infos {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .resume {
    font-weight: 600;
  }
  .note,
  .date {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;
  }
  .actions .bouton {
    min-height: 38px;
    padding: 6px 12px;
  }
  .question {
    margin-right: auto;
    font-weight: 600;
  }
</style>

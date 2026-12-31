<script lang="ts">
  // Paramètres › Mes corrections : hauteurs corrigées, prix notés et parkings masqués,
  // avec de quoi les retrouver sur la carte ou les effacer.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { corrections, effacerHauteur, masquer, retirerPrix } from '../lib/corrections.svelte.ts';
  import { aPrix, corrigeAutreChose, corrigeHauteur, resumeCorrection, type Correction } from '../lib/corrections.ts';
  import { MOIS_PRIX, prixAncien } from '../lib/prix.ts';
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

  /** Dernier changement, prix compris */
  const derniere = (c: Correction) => (c.prixLe && c.prixLe > c.modifieLe ? c.prixLe : c.modifieLe);
  const liste = $derived([...corrections.liste].sort((a, b) => derniere(b).localeCompare(derniere(a))));
  /** Hauteur (avec sa note) et prix noté s'effacent à part ; « Réafficher » annule le masquage */
  let aConfirmer = $state<{ id: string; quoi: 'hauteur' | 'prix' } | null>(null);
  const demander = (id: string, quoi: 'hauteur' | 'prix') => (aConfirmer = { id, quoi });
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Mes corrections" parent="parametres" />

    <p class="aide intro">
      Hauteurs que tu as corrigées, prix que tu as notés et parkings que tu as masqués. Tout cela reste sur ce téléphone et
      passe avant les données ouvertes.
    </p>

    {#if !liste.length}
      <p class="vide">
        Aucune correction pour l’instant. Depuis la fiche d’un parking, tu peux corriger sa hauteur, noter son prix ou le masquer.
      </p>
    {:else}
      <ul>
        {#each liste as c (c.id)}
          <li>
            <div class="infos">
              <strong>{c.nom}</strong>
              <span class="resume">{resumeCorrection(c)}</span>
              {#if c.note}<span class="note">📝 {c.note}</span>{/if}
              {#if c.prixRemarque}<span class="note">📝 {c.prixDurees || c.prixHeure != null ? 'Prix : ' : ''}{c.prixRemarque}</span>{/if}
              <span class="date">
                {#if corrigeAutreChose(c)}le {formatDate(c.modifieLe)}{#if aPrix(c)}, prix noté le {formatDate(c.prixLe)}{/if}{:else}noté le {formatDate(c.prixLe)}{/if}{#if aPrix(c) && prixAncien(c.prixLe)}{` (plus de ${MOIS_PRIX} mois : à vérifier)`}{/if}{connus.has(c.id)
                  ? ''
                  : !c.empreinte || charge(c.empreinte)
                    ? ' · parking absent des données actuelles'
                    : ' · parking pas encore chargé'}
              </span>
            </div>
            <div class="actions">
              {#if aConfirmer?.id === c.id}
                {@const prix = aConfirmer.quoi === 'prix'}
                <span class="question">{prix ? (c.prixDurees || c.prixRemarque ? 'Effacer tout ce que tu as noté sur les prix ?' : 'Effacer ce prix ?') : !corrigeHauteur(c) ? 'Effacer cette note ?' : c.note ? 'Effacer cette hauteur et sa note ?' : 'Effacer cette hauteur ?'}</span>
                <button class="bouton" onclick={() => (aConfirmer = null)}>Non</button>
                <button class="bouton bouton-danger" onclick={() => (prix ? retirerPrix : effacerHauteur)(c.id).then(() => (aConfirmer = null))}>
                  Oui, effacer
                </button>
              {:else}
                {#if c.masque}
                  <button class="bouton" onclick={() => masquer(c.id, c.nom, false)}>Réafficher</button>
                {:else if connus.has(c.id)}
                  <button class="bouton" onclick={() => onvoir(c.id)}>Voir sur la carte</button>
                {/if}
                {#if corrigeHauteur(c) || c.note}<button class="bouton" onclick={() => demander(c.id, 'hauteur')}>{corrigeHauteur(c) ? 'Effacer la hauteur' : 'Effacer la note'}</button>{/if}
                {#if aPrix(c)}<button class="bouton" onclick={() => demander(c.id, 'prix')}>Effacer le prix</button>{/if}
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

<script lang="ts">
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { choisirActif, garage, supprimer } from '../lib/garage.svelte.ts';
  import { formatMetres, hauteurTotaleMm } from '../lib/vehicule.ts';
  import { naviguer } from '../lib/route.svelte.ts';

  /** Véhicule dont la suppression attend confirmation */
  let aConfirmer = $state<string | null>(null);
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Mon garage" parent="parametres" />

    {#if garage.erreur}
      <p class="encart encart-attention" role="alert">{garage.erreur}</p>
    {/if}

    {#if !garage.vehicules.length}
      <div class="vide">
        <p class="accroche">Ajoute ta voiture pour voir d’un coup d’œil les parkings où elle passe.</p>
        <p class="aide">Tes véhicules restent sur ce téléphone. Rien n’est envoyé à un serveur.</p>
      </div>
    {:else}
      <fieldset>
        <legend>Véhicule utilisé pour colorer les parkings</legend>
        <ul>
          {#each garage.vehicules as v (v.id)}
            {@const total = hauteurTotaleMm(v)}
            <li class:actif={v.id === garage.actifId}>
              <label class="choix">
                <input
                  type="radio"
                  name="vehicule-actif"
                  value={v.id}
                  checked={v.id === garage.actifId}
                  onchange={() => choisirActif(v.id)}
                />
                <span class="infos">
                  <strong>{v.nom}</strong>
                  <span class="hauteur">
                    {formatMetres(total)}
                    {#if v.accessoiresCm}<span class="detail">({formatMetres(v.hauteurMm)} + {v.accessoiresCm} cm sur le toit)</span>{/if}
                  </span>
                  <span class="source">{v.source === 'wikidata' ? 'Hauteur Wikidata' : 'Hauteur saisie'}</span>
                </span>
              </label>
              <div class="actions">
                {#if aConfirmer === v.id}
                  <span class="question">Supprimer ce véhicule ?</span>
                  <button class="bouton" onclick={() => (aConfirmer = null)}>Annuler</button>
                  <button class="bouton bouton-danger" onclick={() => supprimer(v.id).then(() => (aConfirmer = null))}>
                    Supprimer
                  </button>
                {:else}
                  <button class="bouton" onclick={() => naviguer(`parametres/garage/modifier/${v.id}`)}>Modifier</button>
                  <button class="bouton" onclick={() => (aConfirmer = v.id)} aria-label={`Supprimer ${v.nom}`}>🗑</button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      </fieldset>
    {/if}

    <button class="bouton bouton-principal bouton-large ajouter" onclick={() => naviguer('parametres/garage/ajouter')}>
      + Ajouter un véhicule
    </button>
  </div>
</div>

<style>
  .vide {
    text-align: center;
    padding: 24px 8px 8px;
  }
  .accroche {
    font-size: 17px;
    font-weight: 600;
    margin: 0 0 8px;
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
  }
  legend {
    margin-bottom: 8px;
    font-size: 13px;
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
    border: 2px solid var(--bordure);
    border-radius: 14px;
  }
  li.actif {
    border-color: var(--bleu);
    background: #f4f7ff;
  }
  .choix {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    cursor: pointer;
  }
  .choix input {
    width: 22px;
    height: 22px;
    margin-top: 2px;
    accent-color: var(--bleu);
    flex: none;
  }
  .infos {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .hauteur {
    font-size: 20px;
    font-weight: 700;
  }
  .detail {
    font-size: 13px;
    font-weight: normal;
    color: var(--texte-doux);
  }
  .source {
    font-size: 12px;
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
    color: #c0281c;
  }
  .ajouter {
    margin-top: 16px;
  }
</style>

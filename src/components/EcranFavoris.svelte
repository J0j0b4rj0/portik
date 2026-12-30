<script lang="ts">
  // Paramètres › Mes favoris : parkings étoilés, y compris masqués ou disparus des données.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { favoris, retirerFavori } from '../lib/favoris.svelte.ts';
  import { statutFavori, type Favori } from '../lib/favoris.ts';
  import type { Point } from '../lib/geo.ts';
  import type { Parking } from '../lib/model.ts';
  import { formatMarge, passePeutEtre, tresRisque } from '../lib/compatibilite.ts';
  import { evaluerAcces, hauteurAffichee } from '../lib/acces.ts';
  import { COULEURS_PASTILLE } from '../lib/marqueurs.ts';
  import { apparence, passeMaisAutocars, PHRASE_PASSE_MAIS_AUTOCARS } from '../lib/restriction.ts';

  interface Props {
    /** Tous les parkings des données, masqués compris, avec les corrections de l'utilisateur */
    tous: Parking[];
    /** Identifiants des parkings masqués par l'utilisateur */
    masques: Set<string>;
    vehiculeMm: number | null;
    onvoir: (id: string) => void;
    onreafficher: (id: string) => void;
    /** Les parkings autour de ce point sont-ils chargés ? Sinon, un favori introuvable n'a pas disparu */
    charge: (p: Point) => boolean;
    /** Favori disparu ou pas encore chargé : montrer sa dernière position connue */
    onrepere: (f: Favori) => void;
  }
  let { tous, masques, vehiculeMm, onvoir, onreafficher, onrepere, charge }: Props = $props();

  const parId = $derived(new Map(tous.map((p) => [p.id, p])));
  const connus = $derived(new Set(parId.keys()));
  const liste = $derived([...favoris.liste].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')));
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Mes favoris" parent="parametres" />

    <p class="aide intro">Parkings que tu as étoilés. Ils restent sur ce téléphone.</p>

    {#if !liste.length}
      <p class="vide">Aucun favori pour l’instant. Touche ☆ en haut de la fiche d’un parking pour l’ajouter.</p>
    {:else}
      <ul>
        {#each liste as f (f.id)}
          {@const statut = statutFavori(f, connus, masques, charge(f.empreinte))}
          {@const p = parId.get(f.id)}
          {@const v = p ? evaluerAcces(p, vehiculeMm) : null}
          <li class:disparu={statut === 'disparu'}>
            <div class="infos">
              <strong>⭐ {f.nom}</strong>
              {#if p && v}
                <span class="hauteur">
                  <span class="pastille" style:border-color={COULEURS_PASTILLE[apparence(p, v.statut)]}>
                    {hauteurAffichee(p, v) ?? 'hauteur ?'}
                  </span>
                  {#if vehiculeMm != null && passeMaisAutocars(p, v.statut)}
                    <!-- Passe en hauteur, mais réservé aux autocars : gris neutre, sans coche -->
                    <span class="verdict gris">{PHRASE_PASSE_MAIS_AUTOCARS.toLowerCase()}</span>
                  {:else if vehiculeMm != null && v.statut !== 'gris'}
                    <span class="verdict {v.statut}">
                      {v.statut === 'vert'
                        ? '✓ ça passe'
                        : v.ressortir === 'impossible'
                          ? '✕ trop bas à la sortie'
                        : passePeutEtre(v)
                          ? '! passe peut-être (hauteur à vérifier)'
                          : v.statut === 'orange'
                            ? `! ${tresRisque(v) ? 'très risqué' : 'de justesse'} (${formatMarge(v.margeMm!)})`
                            : `✕ trop bas (il manque ${formatMarge(v.margeMm!)})`}{v.selonEntree ? ' · selon l’entrée' : ''}
                    </span>
                  {/if}
                </span>
              {/if}
              {#if statut === 'masque'}
                <span class="etat">Masqué sur la carte et dans la liste</span>
              {:else if statut === 'non-charge'}
                <span class="etat">Pas encore chargé sur ce téléphone : il s’affichera avec une connexion</span>
              {:else if statut === 'disparu'}
                <span class="etat">Disparu des données ouvertes : il a peut-être fermé, ou changé dans les sources</span>
              {/if}
            </div>
            <div class="actions">
              {#if statut === 'visible'}
                <button class="bouton" onclick={() => onvoir(f.id)}>Voir sur la carte</button>
              {:else if statut === 'masque'}
                <button class="bouton" onclick={() => onreafficher(f.id)}>Réafficher et voir</button>
              {:else}
                <button class="bouton" onclick={() => onrepere(f)}>Voir sur la carte</button>
              {/if}
              <button class="bouton" onclick={() => retirerFavori(f.id)}>Retirer</button>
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
  li.disparu {
    border-style: dashed;
  }
  .infos {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .hauteur {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    font-size: 14px;
  }
  .pastille {
    padding: 0 8px;
    border: 3px solid;
    border-radius: 999px;
    background: #fff;
    font-weight: 700;
    white-space: nowrap;
  }
  .verdict {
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
  .etat {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;
  }
  .actions .bouton {
    min-height: 38px;
    padding: 6px 12px;
  }
</style>

<script lang="ts">
  // Choix entre des parkings superposés (même endroit, par exemple P3 Belcier, P3 Belcier Arrêt
  // Minute et P4 Belcier, qui partagent une entrée) : nom, hauteur et tarif de chacun.
  import type { Parking } from '../lib/model.ts';
  import { evaluerAcces, hauteurAffichee } from '../lib/acces.ts';
  import { COULEURS_PASTILLE } from '../lib/marqueurs.ts';
  import { apparence } from '../lib/restriction.ts';
  import { payantSansPrix, PHRASE_PAYANT_SANS_PRIX, resumeTarif } from '../lib/tarif.ts';

  interface Props {
    parkings: Parking[];
    /** Hauteur totale du véhicule actif (mm), null sans véhicule */
    vehiculeMm: number | null;
    favoris: Set<string>;
    onselect: (id: string) => void;
  }
  let { parkings, vehiculeMm, favoris, onselect }: Props = $props();
</script>

<p class="aide">Ces parkings sont au même endroit : choisis le tien.</p>
<ul>
  {#each parkings as p (p.id)}
    {@const v = evaluerAcces(p, vehiculeMm)}
    {@const t = resumeTarif(p)}
    <li>
      <button onclick={() => onselect(p.id)}>
        <!-- Hauteur, et tarif juste en dessous, comme sur la carte -->
        <span class="pastilles">
          <span class="pastille" style:border-color={COULEURS_PASTILLE[apparence(p, v.statut)]}>{hauteurAffichee(p, v) ?? '?'}</span>
          {#if t}<span class="pastille-tarif" class:gratuit={t.prixHeure === 0}>{t.texte}</span>
          {:else if payantSansPrix(p)}<span class="pastille-payant" role="img" aria-label={PHRASE_PAYANT_SANS_PRIX} title={PHRASE_PAYANT_SANS_PRIX}>€</span>{/if}
        </span>
        <span class="nom">
          {#if favoris.has(p.id)}<span class="etoile" aria-label="Favori">⭐</span>{/if}{p.nom}
          {#if !t && p.tarifsAVerifier?.heure}<span class="doux">tarif à vérifier</span>{/if}
        </span>
        <span class="fleche" aria-hidden="true">›</span>
      </button>
    </li>
  {/each}
</ul>

<style>
  .aide {
    margin: 0 0 8px;
    color: var(--texte-doux);
    font-size: 14px;
  }
  /* Une grille commune à toutes les lignes (sous-grilles) : les noms commencent tous au même endroit,
     que le parking ait une pastille de tarif ou non */
  ul {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    column-gap: 10px;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li,
  button {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: center;
  }
  button {
    width: 100%;
    min-height: 52px;
    padding: 10px 4px;
    border: 0;
    border-bottom: 1px solid var(--bordure);
    background: none;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    background: var(--fond-doux);
  }
  .pastilles {
    grid-column: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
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
  .nom {
    grid-column: 2;
    font-weight: 600;
  }
  .etoile {
    margin-right: 4px;
    font-size: 14px;
  }
  .doux {
    display: block;
    font-weight: normal;
    color: var(--texte-doux);
    font-size: 13px;
  }
  .fleche {
    grid-column: 3;
    color: var(--texte-doux);
    font-size: 20px;
  }
</style>

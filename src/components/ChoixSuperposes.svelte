<script lang="ts">
  // Choix entre des parkings superposés (même endroit, par exemple P3 Belcier, P3 Belcier Arrêt
  // Minute et P4 Belcier, qui partagent une entrée) : nom, hauteur et tarif de chacun.
  import type { Parking } from '../lib/model.ts';
  import { evaluerAcces, hauteurAffichee } from '../lib/acces.ts';
  import { COULEURS } from '../lib/marqueurs.ts';
  import { resumeTarif } from '../lib/tarif.ts';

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
        <span class="pastille" style:border-color={COULEURS[v.statut]}>{hauteurAffichee(p, v) ?? '?'}</span>
        <span class="nom">{#if favoris.has(p.id)}<span class="etoile" aria-label="Favori">⭐</span>{/if}{p.nom}</span>
        {#if t}
          <span class="tarif">{t.texte}</span>
        {:else if p.tarifsAVerifier?.heure}
          <span class="doux">tarif à vérifier</span>
        {/if}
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
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  button {
    display: flex;
    align-items: center;
    gap: 10px;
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
  .pastille {
    flex: none;
    padding: 1px 8px;
    border: 3px solid;
    border-radius: 999px;
    background: #fff;
    font-weight: 700;
    font-size: 14px;
    white-space: nowrap;
  }
  .nom {
    flex: 1;
    font-weight: 600;
  }
  .etoile {
    margin-right: 4px;
    font-size: 14px;
  }
  /* Même bulle neutre que sur la carte et dans la liste */
  .tarif {
    flex: none;
    padding: 0 6px;
    border: 1px solid #aab3c0;
    border-radius: 7px;
    background: #f2f4f8;
    color: #3d4757;
    font-size: 13px;
    white-space: nowrap;
  }
  .doux {
    flex: none;
    color: var(--texte-doux);
    font-size: 13px;
  }
  .fleche {
    flex: none;
    color: var(--texte-doux);
    font-size: 20px;
  }
</style>

<script lang="ts">
  // Menu Paramètres : garage, favoris, corrections, sauvegarde, À propos.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { garage, vehiculeActif } from '../lib/garage.svelte.ts';
  import { hauteurTotaleMm, formatMetres } from '../lib/vehicule.ts';
  import { naviguer } from '../lib/route.svelte.ts';
  import { corrections } from '../lib/corrections.svelte.ts';
  import { favoris } from '../lib/favoris.svelte.ts';
  import { villes } from '../lib/villes.svelte.ts';
  import { sauvegarde } from '../lib/sauvegarde.svelte.ts';
  import { formatDate } from '../lib/format.ts';
  import { VERSION } from '../lib/version.ts';

  const actif = $derived(vehiculeActif());
  const resumeGarage = $derived(
    actif
      ? `${actif.nom} · ${formatMetres(hauteurTotaleMm(actif))}`
      : garage.vehicules.length
        ? 'Aucun véhicule choisi'
        : 'Ajoute ta voiture',
  );

  const resumeFavoris = $derived(
    favoris.liste.length
      ? `${favoris.liste.length} parking${favoris.liste.length > 1 ? 's' : ''} favori${favoris.liste.length > 1 ? 's' : ''}`
      : 'Les parkings que tu as étoilés',
  );

  const resumeCorrections = $derived.by(() => {
    const n = corrections.liste.length;
    const masques = corrections.liste.filter((c) => c.masque).length;
    if (!n) return 'Hauteurs corrigées, prix notés, parkings masqués';
    return `${n} correction${n > 1 ? 's' : ''}` + (masques ? ` · ${masques} parking${masques > 1 ? 's' : ''} masqué${masques > 1 ? 's' : ''}` : '');
  });

  const entrees = $derived([
    { chemin: 'parametres/garage', icone: '🚗', titre: 'Mon garage', detail: resumeGarage },
    { chemin: 'parametres/favoris', icone: '⭐', titre: 'Mes favoris', detail: resumeFavoris },
    {
      chemin: 'parametres/villes',
      icone: '🏙️',
      titre: 'Mes villes',
      detail: villes.liste.length ? villes.liste.map((v) => v.nom).join(', ') : 'Les villes que tu as étoilées',
    },
    { chemin: 'parametres/corrections', icone: '✏️', titre: 'Mes corrections', detail: resumeCorrections },
    {
      chemin: 'parametres/sauvegarde',
      icone: '💾',
      titre: 'Sauvegarde',
      detail: sauvegarde.dernierExport ? `Dernier export le ${formatDate(sauvegarde.dernierExport)}` : 'Exporter ou importer tes données',
    },
    { chemin: 'parametres/apropos', icone: 'ⓘ', titre: 'À propos', detail: `Version ${VERSION}, sources, licences` },
  ]);
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Paramètres" />
    <ul>
      {#each entrees as e (e.chemin)}
        <li>
          <button onclick={() => naviguer(e.chemin)}>
            <span class="icone" aria-hidden="true">{e.icone}</span>
            <span class="textes">
              <strong>{e.titre}</strong>
              <span>{e.detail}</span>
            </span>
            <span class="chevron" aria-hidden="true">›</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-radius: 14px;
    overflow: hidden;
    border: 1px solid var(--bordure);
  }
  li + li {
    border-top: 1px solid var(--bordure);
  }
  button {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 64px;
    padding: 10px 14px;
    border: 0;
    background: var(--fond);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    background: var(--fond-doux);
  }
  .icone {
    font-size: 22px;
    width: 28px;
    text-align: center;
  }
  .textes {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }
  .textes span {
    font-size: 13px;
    color: var(--texte-doux);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chevron {
    font-size: 24px;
    color: var(--texte-doux);
  }
</style>

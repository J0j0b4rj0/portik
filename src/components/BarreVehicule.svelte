<script lang="ts">
  // Barre du haut : véhicule actif (et sa hauteur), avec un choix rapide.
  import { choisirActif, garage, vehiculeActif } from '../lib/garage.svelte.ts';
  import { formatMetres, hauteurTotaleMm } from '../lib/vehicule.ts';
  import { naviguer } from '../lib/route.svelte.ts';

  let { zone }: { zone: string } = $props();

  let ouvert = $state(false);
  const actif = $derived(vehiculeActif());

  function appui() {
    if (!garage.vehicules.length) naviguer('parametres/garage/ajouter');
    else ouvert = !ouvert;
  }

  async function choisir(id: string) {
    await choisirActif(id);
    ouvert = false;
  }

  function aller(chemin: string) {
    ouvert = false;
    naviguer(chemin);
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (ouvert = false)} />

<!-- data-bandeau-carte : la carte cadre le parking choisi sous ce bandeau -->
<header class="barre" data-bandeau-carte>
  <button class="vehicule" onclick={appui} aria-expanded={garage.vehicules.length ? ouvert : undefined} aria-haspopup="true">
    <img src="./icons/icon-192.png" alt="Portik" width="32" height="32" />
    <span class="textes">
      {#if actif}
        <strong>{actif.nom}</strong>
        <span><b>{formatMetres(hauteurTotaleMm(actif))}</b> · {zone}</span>
      {:else if garage.charge}
        <strong class="choisir">Choisir ma voiture</strong>
        <span>{zone}</span>
      {:else}
        <strong>Portik</strong>
        <span>{zone}</span>
      {/if}
    </span>
    {#if garage.vehicules.length}<span class="fleche" aria-hidden="true">▾</span>{/if}
  </button>

  {#if ouvert}
    <div class="selecteur" role="menu">
      {#each garage.vehicules as v (v.id)}
        <button role="menuitemradio" aria-checked={v.id === garage.actifId} onclick={() => choisir(v.id)}>
          <span class="coche" aria-hidden="true">{v.id === garage.actifId ? '●' : '○'}</span>
          <span class="nom">{v.nom}</span>
          <span class="h">{formatMetres(hauteurTotaleMm(v))}</span>
        </button>
      {/each}
      <hr />
      <button role="menuitem" class="lien" onclick={() => aller('parametres/garage/ajouter')}>+ Ajouter un véhicule</button>
      <button role="menuitem" class="lien" onclick={() => aller('parametres/garage')}>Gérer mon garage</button>
    </div>
  {/if}
</header>

{#if ouvert}
  <!-- Clic en dehors : fermeture -->
  <button class="voile" aria-label="Fermer" onclick={() => (ouvert = false)}></button>
{/if}

<style>
  .barre {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 10px);
    left: 12px;
    z-index: 16;
    max-width: calc(100vw - 80px);
  }
  .vehicule {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    padding: 6px 12px 6px 6px;
    border: 0;
    border-radius: 14px;
    background: rgb(255 255 255 / 0.97);
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.15);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .vehicule img {
    flex: none;
    border-radius: 8px;
  }
  .textes {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.15;
  }
  .textes strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .textes span {
    font-size: 12px;
    color: var(--texte-doux);
    white-space: nowrap;
  }
  .textes b {
    color: var(--texte);
  }
  .choisir {
    color: var(--bleu);
  }
  .fleche {
    color: var(--texte-doux);
  }
  .selecteur {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 2;
    min-width: 260px;
    max-width: calc(100vw - 24px);
    padding: 6px;
    border-radius: 14px;
    background: var(--fond);
    box-shadow: 0 8px 30px rgb(0 0 0 / 0.25);
  }
  .selecteur button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 44px;
    padding: 8px 10px;
    border: 0;
    border-radius: 10px;
    background: none;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .selecteur button:hover {
    background: var(--fond-doux);
  }
  .coche {
    color: var(--bleu);
  }
  .nom {
    flex: 1;
  }
  .h {
    font-weight: 700;
  }
  .lien {
    color: var(--bleu);
    font-weight: 600;
  }
  hr {
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--bordure);
  }
  .voile {
    position: fixed;
    inset: 0;
    z-index: 15;
    border: 0;
    background: transparent;
  }
</style>

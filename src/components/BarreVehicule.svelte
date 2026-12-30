<script lang="ts">
  // Barre du haut : véhicule actif (et sa hauteur) et endroit affiché, avec un choix rapide des deux.
  import { choisirActif, garage, vehiculeActif } from '../lib/garage.svelte.ts';
  import { formatMetres, hauteurTotaleMm } from '../lib/vehicule.ts';
  import { naviguer } from '../lib/route.svelte.ts';
  import type { Lieu } from '../lib/lieu.ts';
  import { idVille, lieuDeVille, premiers } from '../lib/villes.ts';
  import { villes } from '../lib/villes.svelte.ts';
  import EtoileVille from './EtoileVille.svelte';

  interface Props {
    /** Endroit affiché : ville choisie, « Bordeaux Métropole », « France » */
    zone: string;
    /** Ville choisie : un appui y ramène la carte */
    ville?: Lieu | null;
    onmoi: () => void;
    onville: (l: Lieu) => void;
  }
  let { zone, ville = null, onmoi, onville }: Props = $props();

  /** Au-delà, le menu ne montre que les premiers véhicules et villes (et les choisis) : il doit rester court */
  const MAX_VEHICULES = 3;
  const MAX_VILLES = 3;

  let ouvert = $state(false);
  const actif = $derived(vehiculeActif());
  const montres = $derived(premiers(garage.vehicules, actif, MAX_VEHICULES));

  /**
   * Villes du menu : les enregistrées, et la ville choisie même sans étoile. Fixées à l'ouverture : une ville
   * retirée reste là, étoile vide, tant que le menu est ouvert, de quoi se raviser.
   */
  let villesMenu = $state.raw<Lieu[]>([]);
  function basculerMenu() {
    ouvert = !ouvert;
    if (!ouvert) return;
    const toutes = villes.liste.map(lieuDeVille);
    const choisie = ville && toutes.find((v) => idVille(v) === idVille(ville));
    villesMenu = ville && !choisie ? [ville, ...toutes].slice(0, MAX_VILLES) : premiers(toutes, choisie, MAX_VILLES);
  }

  async function choisir(id: string) {
    await choisirActif(id);
    ouvert = false;
  }

  function fermerPuis(action: () => void) {
    ouvert = false;
    action();
  }

  function aller(chemin: string) {
    ouvert = false;
    naviguer(chemin);
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (ouvert = false)} />

<!-- data-bandeau-carte : la carte cadre le parking choisi sous ce bandeau -->
<header class="barre" data-bandeau-carte>
  <button class="vehicule" onclick={basculerMenu} aria-expanded={ouvert} aria-haspopup="true">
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
    <span class="fleche" aria-hidden="true">▾</span>
  </button>

  {#if ouvert}
    <div class="selecteur" role="menu">
      <div class="titre" role="presentation">Véhicule</div>
      {#each montres as v (v.id)}
        <button role="menuitemradio" aria-checked={v.id === garage.actifId} onclick={() => choisir(v.id)}>
          <span class="coche" aria-hidden="true">{v.id === garage.actifId ? '●' : '○'}</span>
          <span class="nom">{v.nom}</span>
          <span class="h">{formatMetres(hauteurTotaleMm(v))}</span>
        </button>
      {/each}
      <div class="liens" role="presentation">
        <button role="menuitem" class="lien" onclick={() => aller('parametres/garage/ajouter')}>+ Ajouter{garage.vehicules.length ? '' : ' un véhicule'}</button>
        {#if garage.vehicules.length}
          <button role="menuitem" class="lien" onclick={() => aller('parametres/garage')}
            >{montres.length < garage.vehicules.length ? `Tous mes véhicules (${garage.vehicules.length})` : 'Gérer mon garage'}</button
          >
        {/if}
      </div>
      <hr />
      <div class="titre" role="presentation">Où</div>
      <button role="menuitem" onclick={() => fermerPuis(onmoi)}><span class="icone" aria-hidden="true">📍</span>Autour de moi</button>
      <button role="menuitem" onclick={() => aller('liste/chercher')}><span class="icone" aria-hidden="true">🔍</span>Chercher une ville, une adresse…</button>
      {#each villesMenu as v (idVille(v))}
        {@const choisie = !!ville && idVille(v) === idVille(ville)}
        <div class="ville" role="presentation">
          <button role="menuitemradio" aria-checked={choisie} onclick={() => fermerPuis(() => onville(v))}>
            <span class="coche" aria-hidden="true">{choisie ? '●' : '○'}</span>
            <span class="nom">{v.nom}</span>
            <span class="detail">{v.detail?.match(/\((.+)\)/)?.[1] ?? ''}</span>
          </button>
          <EtoileVille lieu={v} />
        </div>
      {/each}
      {#if villes.liste.length > MAX_VILLES}
        <button role="menuitem" class="lien" onclick={() => aller('parametres/villes')}>Toutes mes villes ({villes.liste.length})</button>
      {/if}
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
    overflow: hidden;
    text-overflow: ellipsis;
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
    width: 300px;
    max-width: calc(100vw - 24px);
    /* Jamais sous la barre d'onglets : au-delà, le menu défile */
    max-height: calc(100dvh - 150px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 6px;
    border-radius: 14px;
    background: var(--fond);
    box-shadow: 0 8px 30px rgb(0 0 0 / 0.25);
  }
  .selecteur button:not(:global(.etoile-ville)) {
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
  .titre {
    padding: 6px 10px 2px;
    font-size: 12px;
    font-weight: 700;
    color: var(--texte-doux);
  }
  .ville {
    display: flex;
    align-items: center;
  }
  .selecteur .ville button {
    min-width: 0;
  }
  .liens {
    display: flex;
  }
  .selecteur .liens button {
    width: auto;
    white-space: nowrap;
  }
  .coche,
  .icone {
    flex: none;
    width: 20px;
    text-align: center;
  }
  .coche {
    color: var(--bleu);
  }
  .nom {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detail {
    font-size: 13px;
    color: var(--texte-doux);
    white-space: nowrap;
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

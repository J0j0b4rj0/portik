<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import Carte from './components/Carte.svelte';
  import BottomSheet from './components/BottomSheet.svelte';
  import FicheParking from './components/FicheParking.svelte';
  import ListeParkings from './components/ListeParkings.svelte';
  import APropos from './components/APropos.svelte';
  import Parametres from './components/Parametres.svelte';
  import EcranGarage from './components/EcranGarage.svelte';
  import FormulaireVehicule from './components/FormulaireVehicule.svelte';
  import DialogueNouveautes from './components/DialogueNouveautes.svelte';
  import BandeauMiseAJour from './components/BandeauMiseAJour.svelte';
  import BarreVehicule from './components/BarreVehicule.svelte';
  import type { Version } from './lib/changelog.ts';
  import { marquerVu, nouveautesAuDemarrage } from './lib/nouveautes.ts';
  import type { EtatDirect, ParkingDataset } from './lib/model.ts';
  import { chargerEtats, chargerZone, ZONES } from './lib/parkings.ts';
  import { LIBELLES_TYPE } from './lib/format.ts';
  import { chargerGarage, hauteurActiveMm, vehiculeActif } from './lib/garage.svelte.ts';
  import { COULEURS } from './lib/marqueurs.ts';
  import { naviguer, onglet, route, type Onglet } from './lib/route.svelte.ts';

  const zone = ZONES[0];
  const RAFRAICHISSEMENT_MS = 60_000;

  const vue = $derived(onglet());
  /** Écran affiché dans l'onglet Paramètres : « parametres/garage/modifier/<id> » → [garage, modifier, id] */
  const sousRoute = $derived(vue === 'parametres' ? route.segments.slice(1) : []);
  let dataset = $state<ParkingDataset | null>(null);
  let erreur = $state<string | null>(null);
  let etats = $state<Record<string, EtatDirect>>({});
  let selection = $state<string | null>(null);
  let hauteurFeuille = $state(0);
  let demarrage = $state(true);
  let carte: ReturnType<typeof Carte> | undefined = $state();
  /** Nouveautés à afficher une fois après une mise à jour */
  let nouveautes = $state<Version[]>(nouveautesAuDemarrage());

  const parkings = $derived(dataset?.parkings ?? []);
  const vehiculeMm = $derived(hauteurActiveMm());
  const vehiculeNom = $derived(vehiculeActif()?.nom ?? null);
  const choisi = $derived(parkings.find((p) => p.id === selection) ?? null);

  async function charger() {
    erreur = null;
    try {
      dataset = await chargerZone(zone.id);
      rafraichirEtats();
    } catch (e) {
      erreur = (e as Error).message;
    }
  }

  async function rafraichirEtats() {
    if (!dataset || document.hidden) return;
    try {
      etats = await chargerEtats(dataset.parkings);
    } catch {
      // Hors ligne ou API indisponible : on garde les derniers états connus
    }
  }

  onMount(() => {
    const debut = performance.now();
    chargerGarage();
    charger().finally(() => {
      // Écran de démarrage visible au moins 600 ms, pour éviter un flash
      setTimeout(() => (demarrage = false), Math.max(0, 600 - (performance.now() - debut)));
    });
    const minuterie = setInterval(rafraichirEtats, RAFRAICHISSEMENT_MS);
    const visibilite = () => !document.hidden && rafraichirEtats();
    document.addEventListener('visibilitychange', visibilite);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', visibilite);
    };
  });

  function choisirDepuisListe(id: string) {
    naviguer('carte');
    selection = id;
    requestAnimationFrame(() => carte?.redimensionner());
  }
</script>

{#if demarrage}
  <div class="demarrage" aria-hidden="true" out:fade={{ duration: 300 }}>
    <img src="./icons/logo-512.png" alt="" width="200" height="200" />
  </div>
{/if}

<BarreVehicule zone={zone.nom} />

<main>
  <Carte bind:this={carte} {parkings} {zone} {selection} {vehiculeMm} margeBas={hauteurFeuille} onselect={(id) => (selection = id)} />

  {#if vue === 'liste'}
    <div class="panneau"><ListeParkings {parkings} {etats} {vehiculeMm} onselect={choisirDepuisListe} /></div>
  {:else if vue === 'parametres'}
    <div class="panneau">
      {#if sousRoute[0] === 'garage' && sousRoute[1] === 'ajouter'}
        <FormulaireVehicule />
      {:else if sousRoute[0] === 'garage' && sousRoute[1] === 'modifier' && sousRoute[2]}
        {#key sousRoute[2]}<FormulaireVehicule idModifie={sousRoute[2]} />{/key}
      {:else if sousRoute[0] === 'garage'}
        <EcranGarage />
      {:else if sousRoute[0] === 'apropos'}
        <APropos sources={dataset?.sources} />
      {:else}
        <Parametres />
      {/if}
    </div>
  {/if}

  {#if vue === 'carte' && vehiculeMm != null}
    <ul class="legende" aria-label="Légende">
      <li><span style:background={COULEURS.vert}></span>ça passe</li>
      <li><span style:background={COULEURS.orange}></span>moins de 10 cm</li>
      <li><span style:background={COULEURS.rouge}></span>trop bas</li>
      <li><span style:background={COULEURS.gris}></span>inconnu</li>
    </ul>
  {/if}

  {#if erreur}
    <div class="erreur" role="alert">
      {erreur}
      <button onclick={charger}>Réessayer</button>
    </div>
  {/if}
</main>

<BottomSheet ouvert={!!choisi && vue === 'carte'} onclose={() => (selection = null)} bind:hauteurVisible={hauteurFeuille}>
  {#snippet entete()}
    {#if choisi}
      <div class="titre">
        <h2>{choisi.nom}</h2>
        <span>{LIBELLES_TYPE[choisi.type]}{choisi.adresse ? ` · ${choisi.adresse}` : ''}</span>
      </div>
    {/if}
  {/snippet}
  {#if choisi}
    <FicheParking parking={choisi} etat={etats[choisi.id]} {vehiculeMm} {vehiculeNom} />
  {/if}
</BottomSheet>

<nav class="onglets" aria-label="Navigation">
  {#each [['carte', '🗺️', 'Carte'], ['liste', '☰', 'Liste'], ['parametres', '⚙️', 'Paramètres']] as [cible, icone, libelle] (cible)}
    <button
      class:actif={vue === cible}
      onclick={() => naviguer(cible as Onglet)}
      aria-current={vue === cible ? 'page' : undefined}
    >
      <span aria-hidden="true">{icone}</span>{libelle}
    </button>
  {/each}
</nav>

<BandeauMiseAJour />

{#if !demarrage && nouveautes.length}
  <DialogueNouveautes
    versions={nouveautes}
    onclose={() => {
      nouveautes = [];
      marquerVu();
    }}
  />
{/if}

<style>
  .demarrage {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    background: var(--fond);
  }
  .legende {
    position: absolute;
    left: 8px;
    bottom: 26px;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    max-width: calc(100% - 16px);
    margin: 0;
    padding: 5px 10px;
    list-style: none;
    border-radius: 10px;
    background: rgb(255 255 255 / 0.92);
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.15);
    font-size: 12px;
  }
  .legende li {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .legende span {
    width: 10px;
    height: 10px;
    border-radius: 3px;
  }
  main {
    position: fixed;
    inset: 0 0 calc(56px + env(safe-area-inset-bottom, 0px));
  }
  .panneau {
    position: absolute;
    /* Sous la barre « Portik », pour que le contenu ne défile pas dessous */
    inset: calc(env(safe-area-inset-top, 0px) + 64px) 0 0;
    z-index: 5;
    background: var(--fond);
  }
  .erreur {
    position: absolute;
    left: 12px;
    right: 12px;
    top: calc(env(safe-area-inset-top, 0px) + 70px);
    z-index: 16;
    padding: 12px;
    border-radius: 12px;
    background: #fdecea;
    color: #8a1c13;
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .titre {
    min-width: 0;
  }
  .titre h2 {
    margin: 0;
    font-size: 19px;
    line-height: 1.25;
  }
  .titre span {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .onglets {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 10;
    display: flex;
    height: calc(56px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--fond);
    border-top: 1px solid var(--bordure);
  }
  .onglets button {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    border: 0;
    background: none;
    font: inherit;
    font-size: 12px;
    color: var(--texte-doux);
    cursor: pointer;
  }
  .onglets button span {
    font-size: 18px;
    line-height: 1;
  }
  .onglets button.actif {
    color: var(--bleu);
    font-weight: 600;
  }
</style>

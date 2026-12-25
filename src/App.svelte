<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Carte from './components/Carte.svelte';
  import BottomSheet from './components/BottomSheet.svelte';
  import FicheParking from './components/FicheParking.svelte';
  import ListeParkings from './components/ListeParkings.svelte';
  import APropos from './components/APropos.svelte';
  import Parametres from './components/Parametres.svelte';
  import EcranGarage from './components/EcranGarage.svelte';
  import FormulaireVehicule from './components/FormulaireVehicule.svelte';
  import EcranCorrections from './components/EcranCorrections.svelte';
  import EcranFavoris from './components/EcranFavoris.svelte';
  import EcranSauvegarde from './components/EcranSauvegarde.svelte';
  import ChoixSuperposes from './components/ChoixSuperposes.svelte';
  import { chargerDernierExport } from './lib/sauvegarde.svelte.ts';
  import { appliquerCorrections } from './lib/corrections.ts';
  import { chargerCorrections, correctionDe, corrections, masquer, reconcilierCorrections } from './lib/corrections.svelte.ts';
  import { basculerFavori, chargerFavoris, favoris, reconcilierFavoris } from './lib/favoris.svelte.ts';
  import DialogueNouveautes from './components/DialogueNouveautes.svelte';
  import BandeauMiseAJour from './components/BandeauMiseAJour.svelte';
  import BandeauModeTest from './components/BandeauModeTest.svelte';
  import BarreVehicule from './components/BarreVehicule.svelte';
  import FiltreCarte from './components/FiltreCarte.svelte';
  import { chargerFiltre, filtre } from './lib/filtre.svelte.ts';
  import { filtrerOuJePasse, masqueParDefaut } from './lib/filtre.ts';
  import type { Version } from './lib/changelog.ts';
  import { marquerVu, nouveautesAuDemarrage } from './lib/nouveautes.ts';
  import type { EtatDirect, ParkingDataset } from './lib/model.ts';
  import { chargerEtats, chargerZone, etatsFrais, ZONES } from './lib/parkings.ts';
  import { LIBELLES_TYPE } from './lib/format.ts';
  import { chargerGarage, garage, hauteurActiveMm, vehiculeActif } from './lib/garage.svelte.ts';
  import { COULEURS, COULEURS_PASTILLE } from './lib/marqueurs.ts';
  import { evaluerAcces, hauteurAffichee } from './lib/acces.ts';
  import { apparence, fermeDirectEnDoublon, restrictionAffichee } from './lib/restriction.ts';
  import PlacesDirect from './components/PlacesDirect.svelte';
  import { naviguer, onglet, route, type Onglet } from './lib/route.svelte.ts';
  import { entreeChoisie, ouvrirParking } from './lib/entree.svelte.ts';

  const zone = ZONES[0];
  const RAFRAICHISSEMENT_MS = 60_000;

  const vue = $derived(onglet());
  /** Écran affiché dans l'onglet Paramètres : « parametres/garage/modifier/<id> » → [garage, modifier, id] */
  const sousRoute = $derived(vue === 'parametres' ? route.segments.slice(1) : []);
  let dataset = $state<ParkingDataset | null>(null);
  let erreur = $state<string | null>(null);
  let etats = $state<Record<string, EtatDirect>>({});
  /**
   * Places libres affichées et triées : seulement les comptages encore en direct (recalculé
   * à chaque rafraîchissement, toutes les minutes, qui remplace « etats »)
   */
  const etatsEnDirect = $derived(etatsFrais(etats));
  let selection = $state<string | null>(null);
  /** Parkings superposés dont on choisit un (appui sur leur marqueur commun) */
  let choix = $state<string[] | null>(null);
  /** Fiche ouverte depuis ce choix : un lien permet d'y revenir */
  let retourChoix = $state<string[] | null>(null);
  /** Cran de la fiche du parking : mi-hauteur à l'ouverture, réduit quand on bouge la carte */
  let cranFiche = $state<'reduit' | 'mi' | 'plein'>('mi');
  let hauteurFeuille = $state(0);
  let demarrage = $state(true);
  let carte: ReturnType<typeof Carte> | undefined = $state();
  /** Nouveautés à afficher une fois après une mise à jour */
  let nouveautes = $state<Version[]>(nouveautesAuDemarrage());

  /** Parkings affichés : données ouvertes, corrigées par l'utilisateur (hauteurs, masqués) */
  const corriges = $derived(appliquerCorrections(dataset?.parkings ?? [], corrections.liste));
  const parkings = $derived(corriges.visibles);
  const idsMasques = $derived(new Set(corriges.masques.map((p) => p.id)));
  /** Tous les parkings, masqués compris, avec les corrections : les favoris en ont besoin */
  const tousCorriges = $derived([...corriges.visibles, ...corriges.masques]);
  const idsFavoris = $derived(new Set(favoris.liste.map((f) => f.id)));
  /** Favori disparu des données, signalé sur la carte à sa dernière position connue */
  let repere = $state<{ nom: string; lat: number; lon: number } | null>(null);
  const idsConnus = $derived(new Set((dataset?.parkings ?? []).map((p) => p.id)));
  const vehiculeMm = $derived(hauteurActiveMm());
  const vehiculeNom = $derived(vehiculeActif()?.nom ?? null);
  const choisi = $derived(parkings.find((p) => p.id === selection) ?? null);
  /** Parkings du choix encore présents dans les données */
  const parkingsChoix = $derived(choix ? parkings.filter((p) => choix!.includes(p.id)) : []);
  /** Verdict par l'entrée retenue dans la fiche (celle que montre la carte) */
  const verdictChoisi = $derived(
    choisi ? evaluerAcces(choisi, vehiculeMm, entreeChoisie.parkingId === choisi.id ? entreeChoisie.libelle : null) : null,
  );
  /** Parkings de la carte : sans ceux réservés aux autocars, sauf en favori */
  const parkingsCarte = $derived(parkings.filter((p) => !masqueParDefaut(p, idsFavoris)));
  /** Filtre « Où je passe » de la carte, sur toute la zone */
  const resultatFiltre = $derived(filtrerOuJePasse(parkingsCarte, vehiculeMm, filtre));
  /**
   * Parkings dessinés sur la carte, null : tous. Un parking masqué dont la fiche est ouverte (depuis la
   * recherche de la liste, un lien) est dessiné seul, comme un parking écarté par le filtre.
   */
  const idsAffiches = $derived(
    resultatFiltre.actif || parkingsCarte.length < parkings.length ? new Set(resultatFiltre.affiches.map((p) => p.id)) : null,
  );

  /** Ouvre la fiche d'un parking (ou ferme la fiche) : depuis la carte, la liste, les favoris, un lien */
  function selectionner(id: string | null) {
    if (id) ouvrirParking(id);
    selection = id;
    choix = null;
    retourChoix = null;
    repere = null;
    if (id) cranFiche = 'mi';
  }

  /** Appui sur le marqueur de parkings superposés : la fiche du bas propose de choisir */
  function proposerChoix(ids: string[]) {
    selectionner(null);
    choix = ids;
    cranFiche = 'mi';
  }

  /** Parking choisi parmi les superposés : sa fiche, avec un lien pour revenir au choix */
  function choisirSuperpose(id: string) {
    const ids = choix;
    selectionner(id);
    retourChoix = ids;
  }

  function revenirAuChoix() {
    const ids = retourChoix;
    if (ids) proposerChoix(ids);
  }

  function fermerFiche() {
    selection = null;
    choix = null;
    retourChoix = null;
  }

  /** La carte bouge sous les doigts de l'utilisateur : la fiche se replie pour la dégager */
  function carteDeplacee() {
    if ((selection || choix) && cranFiche !== 'reduit') cranFiche = 'reduit';
  }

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

  /** Fait disparaître en fondu l'écran de chargement posé dans index.html */
  function masquerDemarrage() {
    demarrage = false;
    const ecran = document.getElementById('demarrage');
    if (!ecran) return;
    ecran.classList.add('fini');
    ecran.addEventListener('transitionend', () => ecran.remove(), { once: true });
    // Filet de sécurité si la transition n'a pas lieu (onglet en arrière-plan)
    setTimeout(() => ecran.remove(), 1000);
  }

  // Données chargées : favoris et corrections rattachés aux parkings actuels, même si
  // un parking a changé d'identifiant (une fois par jeu de données)
  let reconcilie: ParkingDataset | null = null;
  $effect(() => {
    if (!dataset || !corrections.charge || !favoris.charge || reconcilie === dataset) return;
    reconcilie = dataset;
    const tous = dataset.parkings;
    untrack(() => {
      reconcilierFavoris(tous);
      reconcilierCorrections(tous);
    });
  });

  onMount(() => {
    chargerGarage();
    chargerFiltre();
    chargerCorrections();
    chargerFavoris();
    chargerDernierExport();
    charger().finally(() => {
      // Écran de chargement visible au moins 600 ms depuis l'ouverture, pour éviter un flash
      setTimeout(masquerDemarrage, Math.max(0, 600 - performance.now()));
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
    selectionner(id);
    requestAnimationFrame(() => carte?.redimensionner());
  }
</script>

<BarreVehicule zone={zone.nom} />

<main>
  <Carte
    bind:this={carte}
    {parkings}
    affiches={idsAffiches}
    {zone}
    {selection}
    favoris={idsFavoris}
    {repere}
    {vehiculeMm}
    margeBas={hauteurFeuille}
    onselect={selectionner}
    onchoix={proposerChoix}
    {choix}
    ondeplacement={carteDeplacee}
  />

  {#if vue === 'carte' && garage.charge}
    <FiltreCarte resultat={resultatFiltre} {vehiculeMm} />
  {/if}

  {#if vue === 'liste'}
    <div class="panneau"><ListeParkings {parkings} etats={etatsEnDirect} {vehiculeMm} favoris={idsFavoris} onselect={choisirDepuisListe} /></div>
  {:else if vue === 'parametres'}
    <div class="panneau">
      {#if sousRoute[0] === 'garage' && sousRoute[1] === 'ajouter'}
        <FormulaireVehicule />
      {:else if sousRoute[0] === 'garage' && sousRoute[1] === 'modifier' && sousRoute[2]}
        {#key sousRoute[2]}<FormulaireVehicule idModifie={sousRoute[2]} />{/key}
      {:else if sousRoute[0] === 'garage'}
        <EcranGarage />
      {:else if sousRoute[0] === 'favoris'}
        <EcranFavoris
          tous={tousCorriges}
          masques={idsMasques}
          {vehiculeMm}
          onvoir={choisirDepuisListe}
          onreafficher={async (id) => {
            const c = correctionDe(id);
            await masquer(id, c?.nom ?? '', false);
            choisirDepuisListe(id);
          }}
          onrepere={(f) => {
            naviguer('carte');
            selectionner(null);
            repere = { nom: f.nom, lat: f.empreinte.lat, lon: f.empreinte.lon };
            requestAnimationFrame(() => carte?.redimensionner());
          }}
        />
      {:else if sousRoute[0] === 'sauvegarde'}
        <EcranSauvegarde tous={dataset?.parkings ?? []} />
      {:else if sousRoute[0] === 'corrections'}
        <EcranCorrections
          connus={idsConnus}
          onvoir={(id) => {
            naviguer('carte');
            selectionner(id);
          }}
        />
      {:else if sousRoute[0] === 'apropos'}
        <APropos sources={dataset?.sources} />
      {:else}
        <Parametres />
      {/if}
    </div>
  {/if}

  {#if vue === 'carte' && vehiculeMm != null && !choisi && !parkingsChoix.length}
    <ul class="legende" aria-label="Légende">
      <li><span style:background={COULEURS.vert}></span>ça passe</li>
      <li><span style:background={COULEURS.orange}></span>moins de 10 cm</li>
      <!-- Filtre actif : seulement les couleurs encore présentes sur la carte -->
      {#if !resultatFiltre.actif}<li><span style:background={COULEURS.rouge}></span>trop bas</li>{/if}
      {#if !resultatFiltre.actif || filtre.afficherInconnus}<li><span style:background={COULEURS.gris}></span>inconnu</li>{/if}
    </ul>
  {/if}

  {#if erreur}
    <div class="erreur" role="alert">
      {erreur}
      <button onclick={charger}>Réessayer</button>
    </div>
  {/if}
</main>

<BottomSheet
  ouvert={(!!choisi || parkingsChoix.length > 0) && vue === 'carte'}
  onclose={fermerFiche}
  bind:cran={cranFiche}
  bind:hauteurVisible={hauteurFeuille}
>
  {#snippet entete()}
    {#if choisi}
      <!-- En-tête toujours visible, y compris en barre réduite : l'essentiel d'un coup d'œil -->
      <div class="titre">
        <h2>{choisi.nom}</h2>
        <div class="resume">
          <span class="pastille" style:border-color={COULEURS_PASTILLE[apparence(choisi, verdictChoisi!.statut)]}>
            {hauteurAffichee(choisi, verdictChoisi!) ?? 'hauteur ?'}
          </span>
          <!-- « Fermé » du direct en doublon de l'étiquette « fermé » de la fiche : masqué -->
          {#if etatsEnDirect[choisi.id] && !fermeDirectEnDoublon(restrictionAffichee(choisi), etatsEnDirect[choisi.id].etat)}
            <PlacesDirect etat={etatsEnDirect[choisi.id]} capacite={choisi.capacite} />
          {/if}
          <span class="type">{LIBELLES_TYPE[choisi.type]}</span>
          <!-- Ouvert depuis le choix entre parkings superposés : on y revient sans agrandir la fiche -->
          {#if retourChoix}
            <button class="retour-choix" onclick={revenirAuChoix}>← {retourChoix.length} parkings ici</button>
          {/if}
        </div>
      </div>
      {@const favori = idsFavoris.has(choisi.id)}
      <button
        class="etoile"
        class:active={favori}
        onclick={() => basculerFavori(choisi)}
        aria-pressed={favori}
        aria-label={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        title={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      >
        {favori ? '⭐' : '☆'}
      </button>
    {:else if parkingsChoix.length}
      <div class="titre">
        <h2>{parkingsChoix.length} parkings à cet endroit</h2>
      </div>
    {/if}
  {/snippet}
  {#if choisi}
    <FicheParking
      parking={choisi}
      etat={etatsEnDirect[choisi.id]}
      etatAncien={etats[choisi.id]}
      {vehiculeMm}
      {vehiculeNom}
      correction={correctionDe(choisi.id)}
      onmasque={fermerFiche}
      onagrandir={() => (cranFiche = 'plein')}
    />
  {:else if parkingsChoix.length}
    <ChoixSuperposes parkings={parkingsChoix} {vehiculeMm} favoris={idsFavoris} onselect={choisirSuperpose} />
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
<BandeauModeTest />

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
    flex: 1;
    min-width: 0;
  }
  .etoile {
    flex: none;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--fond-doux);
    color: var(--texte-doux);
    font-size: 19px;
    line-height: 1;
    cursor: pointer;
  }
  .etoile.active {
    background: #fff4d1;
    font-size: 17px;
  }
  .titre h2 {
    margin: 0;
    font-size: 19px;
    line-height: 1.25;
  }
  .resume {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin-top: 4px;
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
  .titre .type {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .retour-choix {
    margin: -6px 0;
    padding: 6px 0;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 600;
    color: var(--bleu);
    cursor: pointer;
  }
  .onglets {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    /* Devant la fiche du parking, qui se pose dessus */
    z-index: 18;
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

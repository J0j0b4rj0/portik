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
  import EcranVilles from './components/EcranVilles.svelte';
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
  import { aBordeaux, carreauxDeVue, carreauxDuLieu, carreauxSuivis, departARetenir, endroitCharge, idCarreau, lireDepart, parkingsAutour, ZOOM_CARREAUX, type Depart, type Vue } from './lib/carreaux.ts';
  import { chargerIndexFrance, demanderCarreaux, france, garderCarreaux } from './lib/france.svelte.ts';
  import { distance, type Point } from './lib/geo.ts';
  import { position, positionRecente } from './lib/position.svelte.ts';
  import { lieuDeVille } from './lib/villes.ts';
  import type { Commune } from './lib/communes.ts';
  import { lieuDAdresse, type Adresse } from './lib/adresses.ts';
  import { chargerVilles, villes } from './lib/villes.svelte.ts';
  import { autourDuLieu, lieuDeVue, loinDe, nomDuLieu, type Lieu } from './lib/lieu.ts';
  import { changerLieu, chargerLieu, choisirVilleActuelle, lieu, lieuDeCommune } from './lib/lieu.svelte.ts';
  import { ecrireReglage, lireReglage } from './lib/stockage.ts';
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
  const CLE_DERNIERE_VUE = 'derniereVue';
  /** Zoom d'une ville choisie : son centre, et déjà des parkings séparés */
  const ZOOM_VILLE = 13;
  /** Adresse choisie : le kilomètre autour */
  const ZOOM_ADRESSE = 14.5;

  const vue = $derived(onglet());
  /** Écran affiché dans l'onglet Paramètres : « parametres/garage/modifier/<id> » → [garage, modifier, id] */
  const sousRoute = $derived(vue === 'parametres' ? route.segments.slice(1) : []);
  /** « Chercher une ville… », depuis le menu du haut */
  const chercherVille = $derived(vue === 'liste' && route.segments[1] === 'chercher');
  let dataset = $state<ParkingDataset | null>(null);
  let erreur = $state<string | null>(null);
  /** Vue à l'ouverture : la dernière zone vue, Bordeaux la première fois ; null le temps de la lire */
  let depart = $state.raw<Depart | null>(null);
  let vueCarte = $state.raw<Vue | null>(null);
  /** Dernière vue assez proche pour montrer des parkings : c'est elle que suivent la Liste et les compteurs */
  let vueProche = $state.raw<Vue | null>(null);
  /** Vue de loin : des bulles par carreau, sans verdict */
  const deLoin = $derived(!!vueCarte && vueCarte.zoom < ZOOM_CARREAUX);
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
  /** Bordeaux, toujours chargé, et les carreaux de France chargés */
  const bruts = $derived([...(dataset?.parkings ?? []), ...[...france.carreaux.values()].flat()]);
  const corriges = $derived(appliquerCorrections(bruts, corrections.liste));
  const parkings = $derived(corriges.visibles);
  const idsMasques = $derived(new Set(corriges.masques.map((p) => p.id)));
  /** Tous les parkings, masqués compris, avec les corrections : les favoris en ont besoin */
  const tousCorriges = $derived([...corriges.visibles, ...corriges.masques]);
  const idsFavoris = $derived(new Set(favoris.liste.map((f) => f.id)));
  /** Favori disparu des données ou pas encore chargé, signalé sur la carte à sa dernière position connue */
  let repere = $state<{ id: string; texte: string; lat: number; lon: number } | null>(null);
  const idsConnus = $derived(new Set(bruts.map((p) => p.id)));
  const carreauxCharges = $derived(new Set(france.carreaux.keys()));
  /** Les parkings autour de ce point sont chargés : un favori introuvable y a vraiment disparu */
  const estCharge = (p: Point) => endroitCharge(p, france.index, carreauxCharges);
  /** Carreaux des favoris et des corrections : toujours chargés, où que soit la carte */
  const suivis = $derived(
    france.index
      ? carreauxSuivis(france.index, [...favoris.liste, ...corrections.liste].flatMap((x) => (x.empreinte ? [{ lat: x.empreinte.lat, lon: x.empreinte.lon }] : [])))
      : [],
  );
  /** Bulles de la vue de loin : une par carreau, et Bordeaux */
  const bulles = $derived.by(() => {
    const parCarreau = new Map<string, number>();
    let aBx = 0;
    for (const { empreinte: e } of favoris.liste) {
      if (aBordeaux(e)) aBx++;
      else parCarreau.set(idCarreau(e.lat, e.lon), (parCarreau.get(idCarreau(e.lat, e.lon)) ?? 0) + 1);
    }
    const [lon, lat] = zone.centre;
    return [
      ...(dataset ? [{ lon, lat, nb: dataset.parkings.length, favoris: aBx }] : []),
      ...(france.index?.carreaux ?? []).map((c) => ({ lon: c.centre[0], lat: c.centre[1], nb: c.nb, favoris: parCarreau.get(c.id) ?? 0 })),
    ];
  });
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
  /** Carte hors de Bordeaux : la Liste et les compteurs portent sur les parkings autour de son centre */
  const autour = $derived(!!vueProche && !aBordeaux(vueProche));
  const idsBordeaux = $derived(new Set((dataset?.parkings ?? []).map((p) => p.id)));
  /** Lieu choisi : ses parkings, plutôt que ceux du centre de la carte */
  const duLieu = $derived(lieu.actuel ? autourDuLieu(parkings, lieu.actuel, (p) => !masqueParDefaut(p, idsFavoris)) : null);
  const etatLieu = $derived.by(() => {
    if (!lieu.actuel) return 'charge';
    if (france.index && carreauxDuLieu(france.index, lieu.actuel).every((id) => carreauxCharges.has(id))) return 'charge';
    return france.echec || (!france.index && essai > 0) ? 'echec' : 'chargement';
  });
  /** Bandeau : le même lieu que la Liste (accorderLieu) */
  const zoneAffichee = $derived(lieu.actuel ? nomDuLieu(lieu.actuel, vueCarte) : autour || deLoin ? 'France' : zone.nom);
  const parkingsListe = $derived(duLieu ? duLieu.parkings : autour ? parkingsAutour(parkings, vueProche!) : parkings.filter((p) => idsBordeaux.has(p.id)));
  /** Filtre « Où je passe » : le compte du bouton, le même que celui de la Liste */
  const resultatFiltre = $derived(filtrerOuJePasse(parkingsListe.filter((p) => !masqueParDefaut(p, idsFavoris)), vehiculeMm, filtre));
  /** Le même filtre sur tous les parkings chargés, pour les dessiner */
  const filtreCarte = $derived(filtrerOuJePasse(parkingsCarte, vehiculeMm, filtre));
  /**
   * Parkings dessinés sur la carte, null : tous. Un parking masqué dont la fiche est ouverte (depuis la
   * recherche de la liste, un lien) est dessiné seul, comme un parking écarté par le filtre.
   */
  const idsAffiches = $derived(
    filtreCarte.actif || parkingsCarte.length < parkings.length ? new Set(filtreCarte.affiches.map((p) => p.id)) : null,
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
    chargerFrance();
  }

  /** Index de la France (une fois lu, il n'est plus redemandé), puis les carreaux qui servent */
  async function chargerFrance() {
    await chargerIndexFrance(dataset?.parkings ?? []);
    essai++;
  }
  /** Change pour redemander les carreaux qui manquent (retour du réseau) */
  let essai = $state(0);
  $effect(() => {
    void essai;
    if (!france.index) return;
    const ids = [...new Set([...(lieu.actuel ? carreauxDuLieu(france.index, lieu.actuel) : []), ...(vueCarte ? carreauxDeVue(france.index, vueCarte) : []), ...suivis])];
    untrack(() => demanderCarreaux(ids));
  });

  /** Villes enregistrées (étoile, sauvegarde importée) : leurs parkings restent sur le téléphone, pour servir hors ligne */
  $effect(() => {
    void essai;
    const { index } = france;
    if (!index || !villes.liste.length) return;
    const ids = [...new Set(villes.liste.flatMap((v) => carreauxDuLieu(index, v)))];
    untrack(() => garderCarreaux(ids));
  });

  /** Endroit où l'utilisateur a fermé le lieu (✕) : il n'y revient pas tout seul, tant que la carte y reste */
  let lieuFerme = $state.raw<Point | null>(null);
  /**
   * « Autour de moi » ou adresse, si c'est le dernier lieu demandé : repris lui aussi (la position, tant qu'elle est
   * récente). En mémoire seulement : oublié à la fermeture de l'appli.
   */
  let demande = $state.raw<Lieu | null>(null);
  /** Repère de l'adresse sur la carte, jusqu'à ce qu'un autre lieu soit choisi ou l'adresse fermée */
  const repereAdresse = $derived(demande?.type === 'adresse' ? demande : null);
  /** Endroits à ne pas retenir exactement dans la dernière zone vue : adresses cherchées, dernière position */
  const adressesVues: Point[] = [];
  /**
   * Accorde le lieu à la carte : oublié quand elle est ailleurs, repris quand elle revient sur la dernière ville
   * choisie ou sur une ville enregistrée. Le bandeau et la Liste le suivent tous les deux.
   */
  function accorderLieu() {
    if (!vueCarte) return;
    if (lieuFerme && (deLoin || loinDe(lieuFerme, vueCarte))) lieuFerme = null;
    const connus = [...(demande && (demande.type === 'adresse' || positionRecente()) ? [demande] : []), ...(lieu.derniereVille ? [lieu.derniereVille] : []), ...villes.liste.map(lieuDeVille)];
    const l = lieuDeVue(lieu.actuel, connus, { centre: vueCarte, deLoin, fiche: !!selection, rayon: duLieu?.rayon ?? 0 }, lieuFerme);
    if (l !== lieu.actuel) changerLieu(l);
  }
  // Villes lues du téléphone ou importées après l'arrivée de la carte
  $effect(() => {
    void villes.liste;
    void lieu.derniereVille;
    untrack(accorderLieu);
  });

  let minuterieVue: ReturnType<typeof setTimeout> | undefined;
  function vueChangee(v: Vue) {
    vueCarte = v;
    if (v.zoom >= ZOOM_CARREAUX) vueProche = v;
    accorderLieu();
    // Retenue sur le téléphone pour la prochaine ouverture, une fois la carte posée
    clearTimeout(minuterieVue);
    minuterieVue = setTimeout(() => {
      const discrets = position.derniere ? [...adressesVues, position.derniere] : adressesVues;
      ecrireReglage(CLE_DERNIERE_VUE, departARetenir(v, discrets)).catch(() => {});
    }, 500);
  }

  async function lireDerniereVue() {
    await chargerLieu();
    const lue = lireDepart(await lireReglage(CLE_DERNIERE_VUE).catch(() => null));
    depart = lue ?? { centre: zone.centre, zoom: zone.zoom };
    // Sans attendre que la carte soit dessinée : les carreaux se chargent, et la Liste montre la bonne zone
    const [lon, lat] = depart.centre;
    vueCarte ??= { boite: [lat, lon, lat, lon], lat, lon, zoom: depart.zoom };
    if (vueCarte.zoom >= ZOOM_CARREAUX) vueProche = vueCarte;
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

  // Données chargées : favoris et corrections rattachés aux parkings actuels, même si un parking a changé
  // d'identifiant (une fois par jeu de données : Bordeaux, puis à chaque carreau). Ceux dont l'endroit n'est
  // pas chargé ne sont pas touchés.
  $effect(() => {
    if (!dataset || !corrections.charge || !favoris.charge) return;
    void france.carreaux;
    void france.index;
    untrack(() => {
      reconcilierFavoris(bruts, estCharge);
      reconcilierCorrections(bruts, estCharge);
    });
  });

  // Favori qui n'était pas encore chargé : sa fiche s'ouvre dès que son carreau arrive
  $effect(() => {
    if (repere && parkings.some((p) => p.id === repere!.id)) selectionner(repere.id);
  });

  onMount(() => {
    lireDerniereVue();
    chargerGarage();
    chargerFiltre();
    chargerCorrections();
    chargerFavoris();
    chargerVilles();
    chargerDernierExport();
    charger().finally(() => {
      // Écran de chargement visible au moins 600 ms depuis l'ouverture, pour éviter un flash
      setTimeout(masquerDemarrage, Math.max(0, 600 - performance.now()));
    });
    const minuterie = setInterval(rafraichirEtats, RAFRAICHISSEMENT_MS);
    const visibilite = () => !document.hidden && rafraichirEtats();
    document.addEventListener('visibilitychange', visibilite);
    addEventListener('online', chargerFrance);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', visibilite);
      removeEventListener('online', chargerFrance);
    };
  });

  /** La carte se place sur la ville et la Liste montre les parkings autour */
  function allerAuLieu(l: Lieu) {
    fermerFiche();
    repere = null;
    lieuFerme = null;
    demande = null;
    choisirVilleActuelle(l);
    carte?.allerA(l, ZOOM_VILLE);
  }

  function voirVille(l: Lieu) {
    naviguer('carte');
    allerAuLieu(l);
  }

  function choisirVille(c: Commune) {
    // Venu du menu de la carte : on y retourne ; depuis la Liste, on y reste
    if (chercherVille) naviguer('carte', true);
    allerAuLieu(lieuDeCommune(c));
  }

  /** Ville où chercher une adresse d'abord : celle choisie, même si une adresse y a été cherchée depuis */
  const villeDesAdresses = $derived(lieu.actuel?.type === 'ville' ? lieu.actuel : (lieu.actuel?.ville ?? null));

  /** Adresse choisie : la carte s'y place avec un repère, la Liste montre les parkings autour. Rien n'est enregistré. */
  function choisirAdresse(a: Adresse) {
    const l = lieuDAdresse(a, villeDesAdresses);
    adressesVues.push({ lat: l.lat, lon: l.lon });
    if (chercherVille) naviguer('carte', true);
    fermerFiche();
    repere = null;
    lieuFerme = null;
    demande = l;
    changerLieu(l);
    carte?.allerA(l, ZOOM_ADRESSE);
  }

  /** La carte suit la position (« Autour de moi », ou bouton rond de la carte) : le lieu la suit, par pas de 200 m */
  function positionSuivie(p: Point) {
    if (lieu.actuel?.type === 'moi' && distance(lieu.actuel.lat, lieu.actuel.lon, p.lat, p.lon) < 200) return;
    lieuFerme = null;
    demande = { type: 'moi', nom: 'Autour de moi', lat: p.lat, lon: p.lon };
    changerLieu(demande);
  }

  /** Position introuvable ou refusée, dite sur la carte quelques secondes */
  let avisPosition = $state<string | null>(null);
  async function autourDeMoi() {
    naviguer('carte');
    fermerFiche();
    repere = null;
    avisPosition = 'Recherche de ta position…';
    try {
      positionSuivie(await carte!.localiser());
      avisPosition = null;
    } catch {
      avisPosition = 'Position introuvable : autorise la localisation pour Portik';
      setTimeout(() => (avisPosition = null), 6000);
    }
  }

  function choisirDepuisListe(id: string) {
    naviguer('carte');
    selectionner(id);
    requestAnimationFrame(() => carte?.redimensionner());
  }
</script>

<BarreVehicule
  zone={zoneAffichee}
  ville={lieu.actuel?.type === 'ville' ? lieu.actuel : null}
  onmoi={autourDeMoi}
  onville={voirVille}
/>

<main>
  {#if depart}
    <Carte
      bind:this={carte}
      {parkings}
      affiches={idsAffiches}
      {depart}
      {bulles}
      onvue={vueChangee}
      onposition={positionSuivie}
      {selection}
      favoris={idsFavoris}
      {repere}
      adresse={repereAdresse}
      {vehiculeMm}
      margeBas={hauteurFeuille}
      onselect={selectionner}
      onchoix={proposerChoix}
      {choix}
      ondeplacement={carteDeplacee}
    />
  {/if}

  {#if vue === 'carte' && garage.charge}
    <FiltreCarte resultat={resultatFiltre} {vehiculeMm} sansNombres={deLoin} />
  {/if}

  {#if vue === 'liste'}
    <div class="panneau">{#key chercherVille}<ListeParkings
        parkings={parkingsListe}
        {autour}
        lieu={lieu.actuel}
        rayon={duLieu?.rayon}
        {etatLieu}
        {chercherVille}
        onville={choisirVille}
        ville={villeDesAdresses}
        onadresse={choisirAdresse}
        onquitterlieu={() => {
          // Adresse fermée : retour à la ville où elle a été cherchée
          const ville = lieu.actuel?.ville ?? null;
          lieuFerme = ville ? null : vueCarte;
          demande = null;
          changerLieu(ville);
        }}
        etats={etatsEnDirect} {vehiculeMm} favoris={idsFavoris} onselect={choisirDepuisListe}
      />{/key}</div>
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
          charge={estCharge}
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
            const { lat, lon } = f.empreinte;
            repere = { id: f.id, texte: `${f.nom} · ${estCharge({ lat, lon }) ? 'disparu des données' : 'pas encore chargé'}`, lat, lon };
            requestAnimationFrame(() => carte?.redimensionner());
          }}
        />
      {:else if sousRoute[0] === 'villes'}
        <EcranVilles onville={voirVille} />
      {:else if sousRoute[0] === 'sauvegarde'}
        <EcranSauvegarde tous={bruts} charge={estCharge} />
      {:else if sousRoute[0] === 'corrections'}
        <EcranCorrections
          connus={idsConnus}
          charge={estCharge}
          onvoir={(id) => {
            naviguer('carte');
            selectionner(id);
          }}
        />
      {:else if sousRoute[0] === 'apropos'}
        <APropos sources={[...(dataset?.sources ?? []), ...(france.index?.sources.map((s) => ({ ...s, nom: `France hors Bordeaux : ${s.nom}` })) ?? [])]} />
      {:else}
        <Parametres />
      {/if}
    </div>
  {/if}

  {#if vue === 'carte' && !choisi && !parkingsChoix.length && (avisPosition || deLoin || france.echec)}
    <p class="legende" role="status">
      {avisPosition ? avisPosition : deLoin ? 'Tous les parkings · zoome pour voir les hauteurs' : 'Certains parkings ne sont pas chargés : vérifie ta connexion'}
    </p>
  {:else if vue === 'carte' && vehiculeMm != null && !choisi && !parkingsChoix.length}
    <ul class="legende" aria-label="Légende">
      <li><span style:background={COULEURS.vert}></span>ça passe</li>
      <li><span style:background={COULEURS.orange}></span>juste ou à vérifier</li>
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

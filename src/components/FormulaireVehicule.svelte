<script lang="ts">
  // Ajout ou modification d'un véhicule, en deux temps :
  // 1. recherche du modèle dans la liste Wikidata (ou saisie manuelle, toujours visible) ;
  // 2. hauteur, accessoires de toit et nom.
  import { onMount, tick } from 'svelte';
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { chargerCatalogue, qidWikidata, rechercher, type ModeleCatalogue } from '../lib/catalogue.ts';
  import { enregistrer, garage } from '../lib/garage.svelte.ts';
  import {
    ACCESSOIRES,
    erreurAccessoires,
    erreurHauteur,
    formatMetres,
    lireNombre,
    nouvelId,
    type Vehicule,
  } from '../lib/vehicule.ts';
  import { retour } from '../lib/route.svelte.ts';

  let { idModifie = null }: { idModifie?: string | null } = $props();

  const existant = $derived(idModifie ? (garage.vehicules.find((v) => v.id === idModifie) ?? null) : null);

  let etape = $state<'recherche' | 'saisie'>('recherche');
  let catalogue = $state<ModeleCatalogue[] | null>(null);
  let erreurCatalogue = $state<string | null>(null);
  let saisieRecherche = $state('');
  const resultats = $derived(catalogue ? rechercher(catalogue, saisieRecherche) : []);

  /** Modèle choisi dans la liste (null : saisie manuelle) */
  let modele = $state<ModeleCatalogue | null>(null);
  let nom = $state('');
  let hauteurCm = $state('');
  let accessoiresCm = $state('0');
  let rendreActif = $state(true);
  let tentative = $state(false);
  let enCours = $state(false);
  let champHauteur = $state<HTMLInputElement>();

  const hauteurLue = $derived(lireNombre(hauteurCm));
  const accessoiresLus = $derived(lireNombre(accessoiresCm));
  const erreurH = $derived(erreurHauteur(hauteurLue));
  const erreurA = $derived(erreurAccessoires(accessoiresLus));
  const erreurNom = $derived(nom.trim() ? null : 'Donne un nom à ce véhicule.');
  const valide = $derived(!erreurH && !erreurA && !erreurNom);
  const totalMm = $derived(
    !erreurH && !erreurA ? Math.round(hauteurLue! * 10) + Math.round(accessoiresLus! * 10) : null,
  );
  /** La hauteur saisie est-elle encore celle du catalogue (Wikidata ou fiche constructeur) ? */
  const hauteurCatalogue = $derived(
    modele?.hauteurMm != null && hauteurLue != null && Math.round(hauteurLue * 10) === modele.hauteurMm,
  );

  const versCm = (mm: number) => String(mm / 10).replace('.', ',');

  onMount(() => {
    if (existant) {
      nom = existant.nom;
      hauteurCm = versCm(existant.hauteurMm);
      accessoiresCm = String(existant.accessoiresCm).replace('.', ',');
      rendreActif = existant.id === garage.actifId;
      etape = 'saisie';
    }
    chargerCatalogue()
      .then((c) => {
        catalogue = c;
        if (existant?.wikidata) modele = c.find((m) => m.id === existant.wikidata) ?? null;
      })
      .catch((e) => (erreurCatalogue = (e as Error).message));
  });

  async function choisir(m: ModeleCatalogue | null) {
    modele = m;
    nom = m?.nom ?? (existant?.nom || '');
    hauteurCm = m?.hauteurMm != null ? versCm(m.hauteurMm) : '';
    tentative = false;
    etape = 'saisie';
    await tick();
    if (m?.hauteurMm == null) champHauteur?.focus();
  }

  async function valider(e: SubmitEvent) {
    e.preventDefault();
    tentative = true;
    if (!valide || enCours) return;
    enCours = true;
    const v: Vehicule = {
      id: existant?.id ?? nouvelId(),
      nom: nom.trim(),
      hauteurMm: Math.round(hauteurLue! * 10),
      source: hauteurCatalogue ? (modele!.complement ? 'complement' : 'wikidata') : 'manuel',
      wikidata: modele?.id ?? null,
      accessoiresCm: accessoiresLus!,
      ajouteLe: existant?.ajouteLe ?? new Date().toISOString(),
    };
    try {
      await enregistrer(v, rendreActif);
      retour('parametres/garage');
    } finally {
      enCours = false;
    }
  }
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre={existant ? 'Modifier le véhicule' : 'Ajouter un véhicule'} parent="parametres/garage" />

    {#if etape === 'recherche'}
      <label class="champ">
        <span>Marque et modèle</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="search"
          bind:value={saisieRecherche}
          placeholder="ex. Clio 4, Kangoo 2, Model Y…"
          autocomplete="off"
          autofocus
        />
      </label>

      <button class="manuel" onclick={() => choisir(null)}>
        <span class="manuel-icone" aria-hidden="true">✏️</span>
        <span>
          <strong>Saisir la hauteur moi-même</strong>
          <span>Mon véhicule n’est pas dans la liste, ou je connais sa hauteur exacte</span>
        </span>
      </button>

      {#if erreurCatalogue}
        <p class="encart encart-attention" role="alert">{erreurCatalogue}. La saisie manuelle reste possible.</p>
      {:else if !catalogue}
        <p class="aide">Chargement de la liste des modèles…</p>
      {:else if saisieRecherche.trim()}
        {#if resultats.length}
          <ul class="resultats" aria-label="Modèles trouvés">
            {#each resultats as m (m.id)}
              <li>
                <button onclick={() => choisir(m)}>
                  <span class="nom-modele">{m.nom}</span>
                  {#if m.hauteurMm != null}
                    <span class="h">{formatMetres(m.hauteurMm)}</span>
                  {:else}
                    <span class="h inconnue">hauteur à saisir</span>
                  {/if}
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="aide">Aucun modèle trouvé. Utilise la saisie manuelle ci-dessus.</p>
        {/if}
      {:else}
        <p class="aide">
          La liste vient de Wikidata. Environ 3 modèles sur 10 y ont une hauteur ; pour les autres, tu pourras la saisir
          toi-même.
        </p>
      {/if}
    {:else}
      <form onsubmit={valider} novalidate>
        {#if modele}
          <div class="modele-choisi">
            <span>Modèle : <strong>{modele.nom}</strong></span>
            <button type="button" class="lien" onclick={() => (etape = 'recherche')}>Changer</button>
          </div>
        {:else if !existant}
          <div class="modele-choisi">
            <span>Saisie manuelle</span>
            <button type="button" class="lien" onclick={() => (etape = 'recherche')}>Chercher dans la liste</button>
          </div>
        {/if}

        {#if modele && modele.hauteurMm == null}
          <div class="encart encart-attention">
            <p>Wikidata ne connaît pas encore la hauteur de ce modèle.</p>
            <p class="aide">
              Tu la trouveras dans la notice ou sur la fiche technique du constructeur (« hauteur hors tout »).
              <a href={`https://www.wikidata.org/wiki/${qidWikidata(modele.id)}`} target="_blank" rel="noopener">
                Tu peux aussi l’ajouter sur Wikidata
              </a>
              pour en faire profiter tout le monde.
            </p>
          </div>
        {/if}

        <label class="champ">
          <span>Hauteur du véhicule, en cm</span>
          <input
            bind:this={champHauteur}
            bind:value={hauteurCm}
            inputmode="decimal"
            placeholder="ex. 182"
            aria-invalid={tentative && !!erreurH}
            aria-describedby="aide-hauteur"
          />
          {#if tentative && erreurH}<span class="erreur-champ">{erreurH}</span>{/if}
          <span id="aide-hauteur" class="aide">
            {#if hauteurCatalogue}
              {modele?.complement ? 'Valeur de la fiche constructeur.' : 'Valeur Wikidata pour ce modèle.'} Elle peut varier selon la version : vérifie dans ta notice en cas de doute.
            {:else}
              Hauteur à vide, sans rien sur le toit. Exemple : 1,82 m → 182.
            {/if}
          </span>
        </label>

        <fieldset class="champ">
          <legend>Sur le toit</legend>
          <div class="pastilles">
            {#each ACCESSOIRES as a (a.libelle)}
              <button
                type="button"
                class="pastille"
                class:active={accessoiresLus === a.cm}
                onclick={() => (accessoiresCm = String(a.cm))}
              >
                {a.libelle}{a.cm ? ` · ${a.cm} cm` : ''}
              </button>
            {/each}
          </div>
          <label class="accessoires">
            <span>Hauteur ajoutée, en cm</span>
            <input bind:value={accessoiresCm} inputmode="decimal" aria-invalid={tentative && !!erreurA} />
          </label>
          {#if tentative && erreurA}<span class="erreur-champ">{erreurA}</span>{/if}
          <span class="aide">Valeurs indicatives : mesure ton équipement pour plus de précision.</span>
        </fieldset>

        <div class="total" aria-live="polite">
          <span>Hauteur totale</span>
          <strong>{totalMm != null ? formatMetres(totalMm) : '—'}</strong>
        </div>

        <label class="champ">
          <span>Nom</span>
          <input bind:value={nom} placeholder="ex. Kangoo de Léa" aria-invalid={tentative && !!erreurNom} />
          {#if tentative && erreurNom}<span class="erreur-champ">{erreurNom}</span>{/if}
        </label>

        {#if garage.vehicules.length && !(existant && existant.id === garage.actifId)}
          <label class="case">
            <input type="checkbox" bind:checked={rendreActif} />
            Utiliser ce véhicule pour colorer les parkings
          </label>
        {/if}

        <div class="boutons">
          <button type="button" class="bouton" onclick={() => retour('parametres/garage')}>Annuler</button>
          <button type="submit" class="bouton bouton-principal" disabled={enCours}>Enregistrer</button>
        </div>
      </form>
    {/if}
  </div>
</div>

<style>
  .manuel {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    margin: 14px 0;
    padding: 14px;
    border: 2px dashed var(--bleu);
    border-radius: 14px;
    background: #f4f7ff;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .manuel > span:last-child {
    display: flex;
    flex-direction: column;
  }
  .manuel strong {
    color: var(--bleu);
  }
  .manuel span span {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .manuel-icone {
    font-size: 22px;
  }
  .resultats {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--bordure);
    border-radius: 12px;
    overflow: hidden;
  }
  .resultats li + li {
    border-top: 1px solid var(--bordure);
  }
  .resultats button {
    display: flex;
    align-items: baseline;
    gap: 12px;
    width: 100%;
    min-height: 48px;
    padding: 10px 14px;
    border: 0;
    background: var(--fond);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .resultats button:hover {
    background: var(--fond-doux);
  }
  .nom-modele {
    flex: 1;
  }
  .h {
    font-weight: 700;
    white-space: nowrap;
  }
  .h.inconnue {
    font-weight: 600;
    font-size: 13px;
    color: #a35a00;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .modele-choisi {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
  }
  .lien {
    border: 0;
    background: none;
    padding: 0;
    color: var(--bleu);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .encart p {
    margin: 0 0 4px;
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
  }
  legend {
    font-weight: 600;
    margin-bottom: 6px;
  }
  .pastilles {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pastille {
    padding: 8px 12px;
    border: 1px solid var(--bordure-forte);
    border-radius: 999px;
    background: var(--fond);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  .pastille.active {
    border-color: var(--bleu);
    background: var(--bleu);
    color: #fff;
  }
  .accessoires {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
  }
  .accessoires span {
    font-weight: normal;
  }
  .accessoires input {
    width: 100px;
  }
  .total {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 14px;
    border-radius: 12px;
    background: var(--fond-doux);
  }
  .total strong {
    font-size: 26px;
  }
  .case {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .case input {
    width: 20px;
    height: 20px;
    accent-color: var(--bleu);
  }
  .boutons {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
</style>

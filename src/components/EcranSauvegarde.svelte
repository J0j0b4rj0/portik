<script lang="ts">
  // Paramètres › Sauvegarde : exporter les données du téléphone dans un fichier, ou les importer.
  import EnTeteEcran from './EnTeteEcran.svelte';
  import { garage } from '../lib/garage.svelte.ts';
  import { favoris } from '../lib/favoris.svelte.ts';
  import { corrections } from '../lib/corrections.svelte.ts';
  import { villes } from '../lib/villes.svelte.ts';
  import { fichierSauvegarde, importerSauvegarde, noterExport, sauvegarde } from '../lib/sauvegarde.svelte.ts';
  import { lireSauvegarde, resumeBilan, resumeContenu, TAILLE_MAX, type Lecture, type ModeImport } from '../lib/sauvegarde.ts';
  import { estMobile, partagerFichier, peutPartagerFichier, telechargerFichier } from '../lib/platform.ts';
  import { formatDate } from '../lib/format.ts';
  import type { Point } from '../lib/geo.ts';
  import type { Parking } from '../lib/model.ts';

  let { tous, charge }: { tous: Parking[]; charge: (p: Point) => boolean } = $props();

  const actuel = $derived({ vehicules: garage.vehicules, favoris: favoris.liste, corrections: corrections.liste, villes: villes.liste });
  const contenuActuel = $derived(resumeContenu(actuel));
  const vide = $derived(!garage.vehicules.length && !favoris.liste.length && !corrections.liste.length && !villes.liste.length);
  const mobile = estMobile();

  let messageExport = $state<{ ok: boolean; texte: string } | null>(null);
  let enCours = $state(false);

  async function exporter(maniere: 'partage' | 'telechargement') {
    messageExport = null;
    enCours = true;
    try {
      // Partage en .txt (Chrome Android refuse les .json), enregistrement en .json
      const aPartager = maniere === 'partage' ? await fichierSauvegarde('txt') : null;
      const partage = aPartager && peutPartagerFichier(aPartager) ? await partagerFichier(aPartager, 'Sauvegarde Portik') : null;
      if (partage === 'annule') return;
      if (partage === 'partage') {
        messageExport = { ok: true, texte: `Fichier ${aPartager!.name} partagé.` };
      } else {
        // Partage impossible ou refusé par le navigateur : repli sur le téléchargement
        const fichier = await fichierSauvegarde('json');
        telechargerFichier(fichier);
        messageExport = {
          ok: true,
          texte:
            maniere === 'partage'
              ? `Ce navigateur ne permet pas de partager le fichier\u00a0: ${fichier.name} a été enregistré dans les téléchargements.`
              : `Fichier ${fichier.name} enregistré dans les téléchargements.`,
        };
      }
      await noterExport();
    } catch (e) {
      messageExport = { ok: false, texte: `L’export a échoué (${(e as Error).message}).` };
    } finally {
      enCours = false;
    }
  }

  // ——— Import ———
  let champFichier = $state<HTMLInputElement>();
  let lecture = $state<Lecture | null>(null);
  /** Une sauvegarde d'avant les villes n'efface pas celles du téléphone */
  const contenuEfface = $derived(lecture?.ok && !lecture.sauvegarde.villes ? resumeContenu({ ...actuel, villes: [] }) : contenuActuel);
  let nomLu = $state('');
  let mode = $state<ModeImport>('fusion');
  let bilan = $state<string[] | null>(null);
  let erreurImport = $state<string | null>(null);
  /** « Tout remplacer » efface les données : une seconde question avant d'agir */
  let aConfirmer = $state(false);

  // Changer de mode ou de fichier fait repartir de la question initiale
  $effect(() => {
    void mode;
    void lecture;
    aConfirmer = false;
  });

  async function fichierChoisi(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    lecture = null;
    bilan = null;
    erreurImport = null;
    mode = 'fusion';
    if (!f) return;
    nomLu = f.name;
    if (f.size > TAILLE_MAX) {
      lecture = { ok: false, erreur: 'Ce fichier est trop gros pour être une sauvegarde Portik.' };
      return;
    }
    lecture = lireSauvegarde(await f.text());
  }

  function annulerImport() {
    lecture = null;
    if (champFichier) champFichier.value = '';
  }

  async function confirmerImport() {
    if (!lecture?.ok) return;
    enCours = true;
    erreurImport = null;
    try {
      bilan = resumeBilan(await importerSauvegarde($state.snapshot(lecture.sauvegarde), mode, tous, charge));
      annulerImport();
    } catch (e) {
      erreurImport = `L’import a échoué, rien n’a été modifié (${(e as Error).message}).`;
    } finally {
      enCours = false;
    }
  }
</script>

<div class="ecran">
  <div class="ecran-contenu">
    <EnTeteEcran titre="Sauvegarde" parent="parametres" />

    <p class="aide intro">
      Tes véhicules, favoris, corrections, prix notés et villes ne sont enregistrés que sur ce téléphone. Exporte-les dans un fichier
      pour les garder en lieu sûr ou les retrouver sur un autre appareil.
    </p>

    <section>
      <h2>Exporter</h2>
      <p>Sur ce téléphone : {contenuActuel}.</p>
      <div class="boutons export">
        {#if mobile}
          <button class="bouton bouton-principal" disabled={enCours || vide} onclick={() => exporter('partage')}>
            Partager le fichier
          </button>
          <button class="bouton" disabled={enCours || vide} onclick={() => exporter('telechargement')}>
            Enregistrer sur l’appareil
          </button>
        {:else}
          <button class="bouton bouton-principal" disabled={enCours || vide} onclick={() => exporter('telechargement')}>
            Télécharger le fichier
          </button>
        {/if}
      </div>
      {#if messageExport}
        <p class="encart" class:encart-info={messageExport.ok} class:encart-attention={!messageExport.ok} role="status">
          {messageExport.texte}
        </p>
      {/if}
      <p class="aide">
        {sauvegarde.dernierExport ? `Dernier export le ${formatDate(sauvegarde.dernierExport)}.` : 'Aucun export pour l’instant.'}
      </p>
    </section>

    <section>
      <h2>Importer</h2>
      {#if !lecture}
        <label class="bouton choisir">
          Choisir un fichier de sauvegarde…
          <input bind:this={champFichier} type="file" accept="application/json,.json,text/plain,.txt" onchange={fichierChoisi} />
        </label>
      {:else if !lecture.ok}
        <p class="encart encart-attention" role="alert"><strong>{nomLu}</strong><br />{lecture.erreur}</p>
        <div class="boutons"><button class="bouton" onclick={annulerImport}>Choisir un autre fichier</button></div>
      {:else}
        {@const s = lecture.sauvegarde}
        <div class="encart">
          <strong>{nomLu}</strong><br />
          Sauvegarde{s.exporteLe ? ` du ${formatDate(s.exporteLe)}` : ''}{s.appli ? ` (Portik ${s.appli})` : ''} :
          {resumeContenu(s)}.
          {#if lecture.ignores}
            <br /><span class="aide">{lecture.ignores} élément{lecture.ignores > 1 ? 's abîmés seront ignorés' : ' abîmé sera ignoré'}.</span>
          {/if}
        </div>
        {#if !vide}
        <fieldset>
          <legend>Que faire de tes données actuelles ?</legend>
          <label class="choix">
            <input type="radio" bind:group={mode} value="fusion" />
            <span>
              <strong>Les compléter</strong> (recommandé)<br />
              <span class="aide">
                Ajoute ce qui manque. Tes véhicules sont gardés tels quels ; pour une même correction, la plus récente
                l’emporte.
              </span>
            </span>
          </label>
          <label class="choix">
            <input type="radio" bind:group={mode} value="remplacement" />
            <span>
              <strong>Tout remplacer</strong><br />
              <span class="aide">Efface d’abord ce qui est sur ce téléphone : {contenuEfface}.</span>
            </span>
          </label>
        </fieldset>
        {/if}
        {#if erreurImport}<p class="encart encart-attention" role="alert">{erreurImport}</p>{/if}
        {#if mode === 'remplacement' && aConfirmer}
          <div class="boutons confirmation" role="alertdialog" aria-label="Confirmer le remplacement">
            <span class="question">Effacer {contenuEfface} de ce téléphone et les remplacer par la sauvegarde ?</span>
            <button class="bouton" disabled={enCours} onclick={() => (aConfirmer = false)}>Non</button>
            <button class="bouton bouton-danger" disabled={enCours} onclick={confirmerImport}>Oui, remplacer</button>
          </div>
        {:else}
          <div class="boutons">
            <button class="bouton" disabled={enCours} onclick={annulerImport}>Annuler</button>
            <button
              class="bouton"
              class:bouton-principal={mode === 'fusion'}
              class:bouton-danger={mode === 'remplacement'}
              disabled={enCours}
              onclick={() => (mode === 'remplacement' ? (aConfirmer = true) : confirmerImport())}
            >
              {mode === 'fusion' ? 'Importer' : 'Tout remplacer…'}
            </button>
          </div>
        {/if}
      {/if}
      {#if bilan}
        <div class="encart encart-info" role="status">
          <strong>Import terminé</strong>
          <ul>
            {#each bilan as ligne (ligne)}<li>{ligne}</li>{/each}
          </ul>
        </div>
      {/if}
    </section>
  </div>
</div>

<style>
  .intro {
    margin: 0 0 8px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 0;
    border-bottom: 1px solid var(--bordure);
  }
  section:last-child {
    border-bottom: 0;
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  p {
    margin: 0;
  }
  .boutons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }
  .boutons.export {
    flex-direction: column;
    align-items: stretch;
  }
  .confirmation {
    align-items: center;
  }
  .question {
    margin-right: auto;
    font-weight: 600;
  }
  .choisir {
    position: relative;
    align-self: flex-start;
  }
  .choisir input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 8px;
    font-weight: 600;
  }
  .choix {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid var(--bordure);
    border-radius: 12px;
  }
  .choix input {
    margin-top: 3px;
  }
  .encart ul {
    margin: 6px 0 0;
    padding-left: 18px;
  }
</style>

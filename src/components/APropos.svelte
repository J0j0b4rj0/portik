<script lang="ts">
  import type { DatasetSource } from '../lib/model.ts';
  import { formatDate } from '../lib/format.ts';
  import { COMMIT, DATE_BUILD, DATE_COMMUNES, DEPOT, VERSION } from '../lib/version.ts';
  import { MOTEUR } from '../lib/liens.ts';
  import { historique } from '../lib/nouveautes.ts';
  import ListeNouveautes from './ListeNouveautes.svelte';
  import EnTeteEcran from './EnTeteEcran.svelte';

  let { sources = [] }: { sources?: DatasetSource[] } = $props();
  const [derniere, ...precedentes] = historique;
</script>

<div class="apropos">
  <EnTeteEcran titre="À propos" parent="parametres" />
  <img src="./icons/icon-512.png" alt="Portik" width="140" height="140" />
  <p class="version">Version {VERSION} <span>({COMMIT} · {formatDate(DATE_BUILD)})</span></p>
  <p>
    Portik t’aide à trouver un parking où ta voiture passe, selon sa hauteur. Sans compte ni serveur : tes réglages
    restent sur ton téléphone.
  </p>

  <p class="avertissement">
    Les hauteurs proviennent de données ouvertes et peuvent être fausses ou périmées. Seule la signalisation à l’entrée
    du parking fait foi.
  </p>

  {#if derniere}
    <h2 id="nouveautes">Nouveautés</h2>
    <ListeNouveautes versions={[derniere]} />
    {#if precedentes.length}
      <details>
        <summary>Versions précédentes</summary>
        <ListeNouveautes versions={precedentes} />
      </details>
    {/if}
  {/if}

  <h2>Vie privée</h2>
  <p>
    Ta position reste sur ton téléphone. Elle n’est lue que si tu le demandes, et n’est jamais enregistrée.
    Pour se rouvrir au même endroit, Portik retient la dernière zone vue, seulement à 1 km près quand tu es près de ta
    position ou d’une adresse cherchée.
  </p>
  <p>
    Une adresse n’est envoyée que si tu appuies sur « Chercher cette adresse » ou sur la touche Entrée (🔍) du clavier, jamais
    pendant que tu tapes. Si tu as tapé le nom exact d’une ville ou d’un parking proposé, Entrée le choisit sans rien
    envoyer. L’adresse part
    vers le service public d’adresses (IGN), avec la ville choisie s’il y en a une, pour chercher là d’abord. Comme tout
    site, ce service voit l’adresse internet de ton téléphone. Portik n’enregistre aucune adresse cherchée, ni sur ton
    téléphone ni dans la sauvegarde.
  </p>
  <p>
    « Chercher les tarifs » ouvre une recherche {MOTEUR.nom} avec le nom du parking et sa ville, seulement quand tu appuies.
    Ta position n’est jamais envoyée.
  </p>

  <h2>Données</h2>
  <ul>
    {#each sources as s (s.nom)}
      <li>
        <a href={s.url} target="_blank" rel="noopener">{s.nom}</a><br />
        <small>{s.licence} · récupéré le {formatDate(s.recupere)}</small>
      </li>
    {/each}
    <li>
      <a href="https://geo.api.gouv.fr/decoupage-administratif" target="_blank" rel="noopener">Villes : API Découpage administratif</a><br />
      <small>Noms : INSEE ; positions : IGN (ADMIN EXPRESS) · Licence Ouverte 2.0 · récupéré le {formatDate(DATE_COMMUNES)}</small>
    </li>
    <li>
      <a href="https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/" target="_blank" rel="noopener">Adresses : service de géocodage de la Géoplateforme (IGN)</a><br />
      <small>Base Adresse Nationale · Licence Ouverte 2.0 · en direct, sur demande ; aussi pour la ville de chaque parking</small>
    </li>
    <li>
      Fond de carte : <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>,
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>,
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© contributeurs OpenStreetMap</a>
    </li>
  </ul>

  <h2>Code source</h2>
  <p>
    Logiciel libre sous licence MIT :
    <a href={DEPOT} target="_blank" rel="noopener">{DEPOT.replace('https://', '')}</a>. Signale une erreur de hauteur
    ou propose une amélioration sur GitHub, ou corrige directement la donnée sur OpenStreetMap.
  </p>
</div>

<style>
  .apropos {
    height: 100%;
    overflow-y: auto;
    padding: 0 16px calc(40px + env(safe-area-inset-bottom, 0px));
    max-width: 640px;
    margin: 0 auto;
    line-height: 1.5;
  }
  img {
    display: block;
    margin: 0 auto 8px;
  }
  .version {
    text-align: center;
    font-weight: 600;
  }
  .version span {
    font-weight: normal;
    color: var(--texte-doux);
    font-size: 13px;
  }
  h2 {
    font-size: 17px;
    margin: 24px 0 8px;
  }
  ul {
    padding-left: 18px;
  }
  li {
    margin-bottom: 8px;
  }
  small {
    color: var(--texte-doux);
  }
  details {
    margin-top: 12px;
  }
  summary {
    cursor: pointer;
    color: var(--bleu);
  }
  .avertissement {
    padding: 10px 12px;
    border-radius: 10px;
    background: #fff6e5;
    color: #6b4500;
    font-size: 14px;
  }
</style>

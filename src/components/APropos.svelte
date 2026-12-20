<script lang="ts">
  import type { DatasetSource } from '../lib/model.ts';
  import { formatDate } from '../lib/format.ts';
  import { COMMIT, DATE_BUILD, DEPOT, VERSION } from '../lib/version.ts';

  let { sources = [] }: { sources?: DatasetSource[] } = $props();
</script>

<div class="apropos">
  <img src="./icons/logo-512.png" alt="Portik" width="140" height="140" />
  <p class="version">Version {VERSION} <span>({COMMIT} · {formatDate(DATE_BUILD)})</span></p>
  <p>
    Portik t’aide à trouver un parking où ta voiture passe, selon sa hauteur. Sans compte ni serveur : tes réglages
    restent sur ton téléphone.
  </p>

  <p class="avertissement">
    Les hauteurs proviennent de données ouvertes et peuvent être fausses ou périmées. Seule la signalisation à l’entrée
    du parking fait foi.
  </p>

  <h2>Données</h2>
  <ul>
    {#each sources as s (s.id)}
      <li>
        <a href={s.url} target="_blank" rel="noopener">{s.nom}</a><br />
        <small>{s.licence} · récupéré le {formatDate(s.recupere)}</small>
      </li>
    {/each}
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
    padding: calc(env(safe-area-inset-top, 0px) + 72px) 20px calc(96px + env(safe-area-inset-bottom, 0px));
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
  .avertissement {
    padding: 10px 12px;
    border-radius: 10px;
    background: #fff6e5;
    color: #6b4500;
    font-size: 14px;
  }
</style>

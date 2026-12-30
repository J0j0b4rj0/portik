<script lang="ts">
  // Villes proposées sous un champ de recherche. La liste des communes est téléchargée à la première recherche.
  import { chercherCommunes, MIN_LETTRES, normaliserVille, type Commune } from '../lib/communes.ts';
  import { chargerCommunes, communes } from '../lib/communes.svelte.ts';

  interface Props {
    texte: string;
    /** Nombre de propositions au plus */
    max: number;
    /** Dire aussi que rien n'est trouvé (inutile quand des parkings correspondent) */
    bavard?: boolean;
    onchoix: (c: Commune) => void;
  }
  let { texte, max, bavard = false, onchoix }: Props = $props();

  const cherche = $derived(normaliserVille(texte).length >= MIN_LETTRES);
  $effect(() => {
    void texte;
    if (cherche) chargerCommunes();
  });
  const villes = $derived(cherche && communes.liste ? chercherCommunes(communes.liste, texte, max) : []);
</script>

{#if villes.length}
  <ul class="villes" aria-label="Villes">
    {#each villes as c (c.nom + c.dep + c.lat)}
      <li>
        <button onclick={() => onchoix(c)}>
          <span aria-hidden="true">🏙️</span>
          <span class="nom">{c.nom}</span>
          <span class="dep">{c.departement} ({c.dep})</span>
        </button>
      </li>
    {/each}
  </ul>
{:else if cherche && communes.echec}
  <p role="status">Liste des villes pas encore téléchargée : vérifie ta connexion, puis réessaie.</p>
{:else if cherche && !communes.liste}
  <p role="status">Téléchargement de la liste des villes…</p>
{:else if cherche && bavard && !/\d/.test(texte)}
  <p role="status">Aucune ville de France métropolitaine ne correspond.</p>
{/if}

<style>
  ul {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
    border: 1px solid var(--bordure);
    border-radius: 10px;
    overflow: hidden;
  }
  li + li {
    border-top: 1px solid var(--bordure);
  }
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 6px 10px;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    background: var(--fond-doux);
  }
  .nom {
    font-weight: 600;
  }
  .dep {
    margin-left: auto;
    font-size: 13px;
    color: var(--texte-doux);
    text-align: right;
  }
  p {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--texte-doux);
  }
</style>

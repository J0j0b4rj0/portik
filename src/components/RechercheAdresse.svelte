<script lang="ts">
  // « Chercher cette adresse » : le texte ne part vers le service public qu'à l'appui sur ce bouton, ou sur la touche
  // Entrée (`chercher`, appelée par la Liste).
  import { adresseEvidente, chercherAdresses, texteCherchable, type Adresse, type ResultatAdresses } from '../lib/adresses.ts';
  import type { Lieu } from '../lib/lieu.ts';

  interface Props {
    texte: string;
    /** Ville choisie : ses adresses d'abord */
    ville: Lieu | null;
    onchoix: (a: Adresse) => void;
  }
  let { texte, ville, onchoix }: Props = $props();

  const q = $derived(texteCherchable(texte));
  let enCours = $state(false);
  let resultat = $state.raw<ResultatAdresses | null>(null);
  /** Texte modifié entre-temps : la réponse ne vaut plus */
  let numero = 0;
  $effect(() => {
    void texte;
    enCours = false;
    resultat = null;
    // Aussi quand la Liste se ferme : une réponse tardive ne doit pas déplacer la carte
    return () => numero++;
  });

  /** Un double appui n'envoie qu'une recherche ; après un échec, on peut réessayer au bout d'une seconde */
  const DELAI_DOUBLE_APPUI = 1_000;
  let derniere = { q: '', le: 0 };

  export async function chercher() {
    if (!q || enCours || resultat?.ok) return;
    if (derniere.q === q && Date.now() - derniere.le < DELAI_DOUBLE_APPUI) return;
    derniere = { q, le: Date.now() };
    const n = ++numero;
    enCours = true;
    resultat = null;
    const r = await chercherAdresses(q, ville);
    if (n !== numero) return;
    enCours = false;
    const seule = r.ok ? adresseEvidente(r.adresses) : null;
    if (seule) onchoix(seule);
    else resultat = r;
  }
</script>

{#if q}
  {#if resultat?.ok && resultat.adresses.length}
    <ul aria-label="Adresses">
      {#each resultat.adresses as a (a.nom + a.detail)}
        <li>
          <button onclick={() => onchoix(a)}>
            <span aria-hidden="true">📮</span>
            <span class="adresse"><strong>{a.nom}</strong><span>{a.detail}{a.sansNumero ? ' · numéro introuvable, la rue seule' : ''}</span></span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <button class="chercher" disabled={enCours} onclick={chercher}>
      <span aria-hidden="true">📮</span>
      <span class="adresse"
        ><strong>{enCours ? 'Recherche de l’adresse…' : 'Chercher cette adresse'}</strong><span>envoie ce texte au service public d’adresses</span></span
      >
    </button>
    <div role="status">
      {#if resultat?.ok}
        <p>Aucune adresse trouvée{ville ? '' : ' : ajoute le nom de la ville'}.</p>
      {:else if resultat?.raison === 'reseau'}
        <p>Pas de connexion : impossible de chercher une adresse. Le reste de Portik marche toujours.</p>
      {:else if resultat}
        <p>Le service d’adresses ne répond pas. Réessaie dans un moment, ou cherche la ville : le reste de Portik marche toujours.</p>
      {/if}
    </div>
  {/if}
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
    min-height: 48px;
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
  .chercher {
    margin-top: 6px;
    border: 1px solid var(--bordure);
    border-radius: 10px;
  }
  .chercher strong {
    color: var(--bleu);
  }
  .adresse {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }
  .adresse span {
    font-size: 13px;
    color: var(--texte-doux);
  }
  p {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--texte-doux);
  }
</style>

<script lang="ts">
  // Point d'interrogation gris foncé, dessiné : « accès non précisé ». Jamais en rouge (le rouge veut dire
  // « trop bas ») ni en emoji, dont la couleur change d'un téléphone à l'autre. Décoratif : le texte voisin
  // dit tout.
  interface Props {
    /** Côté en pixels */
    taille?: number;
  }
  let { taille = 16 }: Props = $props();
</script>

<svg class="question" viewBox="0 0 24 24" width={taille} height={taille} aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="2" />
  <path
    d="M9 9.2a3 3 0 0 1 5.9.7c0 2-3 2.6-3 4.6"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <circle cx="11.9" cy="17.8" r="1.5" fill="currentColor" />
</svg>

<style>
  .question {
    flex: none;
    display: inline-block;
    vertical-align: -0.15em;
    color: #3d4452;
  }
</style>

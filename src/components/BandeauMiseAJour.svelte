<script lang="ts">
  import { fly } from 'svelte/transition';
  import { miseAJour, mettreAJour, plusTard } from '../lib/miseAJour.svelte.ts';
</script>

{#if miseAJour.disponible}
  <div class="bandeau" role="status" aria-live="polite" transition:fly={{ y: 40, duration: 250 }}>
    <span>Nouvelle version disponible</span>
    <div class="actions">
      <button class="secondaire" onclick={plusTard} disabled={miseAJour.enCours}>Plus tard</button>
      <button class="principal" onclick={mettreAJour} disabled={miseAJour.enCours}>
        {miseAJour.enCours ? 'Mise à jour…' : 'Mettre à jour'}
      </button>
    </div>
  </div>
{/if}

<style>
  .bandeau {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: calc(56px + env(safe-area-inset-bottom, 0px) + 10px);
    z-index: 30;
    max-width: 520px;
    margin: 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 10px 10px 10px 16px;
    border-radius: 14px;
    background: #1c2433;
    color: #fff;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
  }
  span {
    font-weight: 600;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }
  button {
    padding: 8px 12px;
    border: 0;
    border-radius: 9px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.7;
    cursor: default;
  }
  .principal {
    background: #fff;
    color: var(--bleu);
  }
  .secondaire {
    background: transparent;
    color: #cfd6e2;
  }
</style>

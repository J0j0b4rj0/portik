<script lang="ts">
  import {
    compteOsm,
    connecter,
    deconnecter,
    effacerMessage,
    quitterModeTest,
  } from '../lib/osm/compteOsm.svelte.ts';
</script>

{#if compteOsm.modeTest}
  <section class="bandeau" aria-label="Mode test OpenStreetMap">
    <div class="ligne">
      <strong class="etiquette" title="Serveur de test d’OpenStreetMap">MODE TEST</strong>
      <span class="etat" role="status" aria-live="polite">
        {#if compteOsm.enCours}
          Un instant…
        {:else if compteOsm.connecte}
          Connecté{compteOsm.pseudo ? ` : ${compteOsm.pseudo}` : ''}
        {:else}
          Non connecté
        {/if}
      </span>
      <div class="actions">
        {#if compteOsm.connecte}
          <button onclick={deconnecter} disabled={compteOsm.enCours}>Se déconnecter</button>
        {:else}
          <button onclick={connecter} disabled={compteOsm.enCours}>Se connecter</button>
          <button class="discret" onclick={quitterModeTest} disabled={compteOsm.enCours}>Quitter</button>
        {/if}
      </div>
    </div>
    {#if compteOsm.message}
      <p class="message" class:erreur={compteOsm.erreur}>
        {compteOsm.message}
        {#if compteOsm.lienRevocation}
          <a href={compteOsm.lienRevocation} target="_blank" rel="noopener">Applications autorisées</a>
        {/if}
        <button class="fermer" onclick={effacerMessage} aria-label="Fermer le message">×</button>
      </p>
    {/if}
  </section>
{/if}

<style>
  .bandeau {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(56px + env(safe-area-inset-bottom, 0px));
    z-index: 40;
    padding: 6px 10px;
    border-top: 4px solid transparent;
    border-image: repeating-linear-gradient(
        -45deg,
        var(--jaune-chantier) 0 10px,
        var(--noir-chantier) 10px 20px
      )
      4;
    background: #fff8d6;
    color: var(--noir-chantier);
    font-size: 13px;
    box-shadow: 0 -2px 10px rgb(0 0 0 / 0.2);
  }
  .ligne {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }
  .etiquette {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--noir-chantier);
    color: var(--jaune-chantier);
    letter-spacing: 0.04em;
  }
  .etat {
    flex: 1;
    min-width: 0;
  }
  .actions {
    display: flex;
    gap: 6px;
  }
  button {
    padding: 6px 10px;
    border: 1px solid var(--noir-chantier);
    border-radius: 8px;
    background: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .discret {
    border-color: transparent;
    background: transparent;
  }
  .message {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 6px 0 0;
  }
  .message.erreur {
    color: #a3130b;
    font-weight: 600;
  }
  .fermer {
    margin-left: auto;
    padding: 0 8px;
    border: 0;
    background: transparent;
    font-size: 18px;
    line-height: 1.4;
  }
</style>

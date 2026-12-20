<script lang="ts">
  import { onMount } from 'svelte';
  import type { Version } from '../lib/changelog.ts';
  import ListeNouveautes from './ListeNouveautes.svelte';

  let { versions, onclose }: { versions: Version[]; onclose: () => void } = $props();
  let dialogue: HTMLDialogElement;

  onMount(() => dialogue.showModal());
</script>

<dialog bind:this={dialogue} onclose={onclose} aria-labelledby="titre-nouveautes">
  <h2 id="titre-nouveautes">Quoi de neuf dans Portik ?</h2>
  <div class="contenu">
    <ListeNouveautes {versions} />
  </div>
  <form method="dialog">
    <button>C’est noté</button>
  </form>
</dialog>

<style>
  dialog {
    width: min(92vw, 480px);
    max-height: 80dvh;
    padding: 0;
    border: 0;
    border-radius: 16px;
    box-shadow: 0 10px 40px rgb(0 0 0 / 0.3);
    display: flex;
    flex-direction: column;
    color: var(--texte);
  }
  dialog:not([open]) {
    display: none;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
  }
  h2 {
    margin: 0;
    padding: 18px 20px 8px;
    font-size: 19px;
  }
  .contenu {
    overflow-y: auto;
    padding: 0 20px 8px;
  }
  form {
    padding: 12px 20px 18px;
  }
  button {
    width: 100%;
    padding: 12px;
    border: 0;
    border-radius: 10px;
    background: var(--bleu);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>

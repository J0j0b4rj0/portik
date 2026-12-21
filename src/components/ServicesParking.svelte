<script lang="ts">
  // Rangée d'icônes des services du parking ; un appui sur une icône affiche son libellé.
  import type { Parking } from '../lib/model.ts';
  import { servicesDe } from '../lib/services.ts';

  let { parking }: { parking: Parking } = $props();

  const services = $derived(servicesDe(parking));
  let choisi = $state<string | null>(null);
  const libelle = $derived(services.find((s) => s.id === choisi)?.libelle ?? null);

  // Autre parking : on referme le libellé
  $effect(() => {
    void parking.id;
    choisi = null;
  });
</script>

{#if services.length}
  <div class="services">
    <ul aria-label="Services">
      {#each services as s (s.id)}
        <li>
          <button
            class:actif={choisi === s.id}
            aria-label={s.libelle}
            aria-pressed={choisi === s.id}
            title={s.libelle}
            onclick={() => (choisi = choisi === s.id ? null : s.id)}
          >
            <span aria-hidden="true">{s.icone}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if libelle}
      <p class="libelle" aria-live="polite">{libelle}</p>
    {/if}
  </div>
{/if}

<style>
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1px solid var(--bordure);
    border-radius: 12px;
    background: var(--fond-doux);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }
  button.actif {
    border-color: var(--bleu);
    background: #eaf1ff;
  }
  .libelle {
    margin: 6px 0 0;
    font-size: 14px;
  }
</style>

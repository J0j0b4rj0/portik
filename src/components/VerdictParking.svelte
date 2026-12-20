<script lang="ts">
  // « Ça passe ? » : le verdict pour le véhicule actif, en tête de la fiche.
  import type { Parking } from '../lib/model.ts';
  import { evaluer, formatMarge } from '../lib/compatibilite.ts';
  import { formatHauteur } from '../lib/hauteur.ts';
  import { naviguer } from '../lib/route.svelte.ts';
  import { formatMetres } from '../lib/vehicule.ts';

  interface Props {
    parking: Parking;
    vehiculeMm: number | null;
    vehiculeNom: string | null;
  }
  let { parking, vehiculeMm, vehiculeNom }: Props = $props();

  const v = $derived(evaluer(parking.hauteur, vehiculeMm));
</script>

{#if vehiculeMm == null}
  <button class="verdict gris invite" onclick={() => naviguer('parametres/garage')}>
    <span class="icone" aria-hidden="true">🚗</span>
    <span>
      <strong>Choisis ta voiture</strong>
      <span class="detail">pour savoir si elle passe dans ce parking</span>
    </span>
  </button>
{:else}
  <div class="verdict {v.statut}" role="status">
    <span class="icone" aria-hidden="true">{{ vert: '✓', orange: '!', rouge: '✕', gris: '?' }[v.statut]}</span>
    <span>
      {#if v.statut === 'vert'}
        <strong>Ça passe</strong>
        <span class="detail">
          {#if v.margeMm != null}marge de {formatMarge(v.margeMm)}{:else}pas de limite de hauteur{/if}
        </span>
      {:else if v.statut === 'orange'}
        <strong>Ça passe de justesse</strong>
        <span class="detail">marge de {formatMarge(v.margeMm!)} seulement : roule doucement à l’entrée</span>
      {:else if v.statut === 'rouge'}
        <strong>Ça ne passe pas</strong>
        <span class="detail">il manque {formatMarge(v.margeMm!)}</span>
      {:else}
        <strong>Hauteur limite inconnue</strong>
        <span class="detail">vérifie le panneau à l’entrée du parking</span>
      {/if}
      <span class="vehicule">{vehiculeNom} · {formatMetres(vehiculeMm)}</span>
    </span>
  </div>
  {#if v.zoneHaute}
    <p class="zone-haute">
      Ton véhicule passe peut-être en zone haute (jusqu’à {formatHauteur(parking.hauteur!.max)}) : vérifie l’accès
      avant d’entrer.
    </p>
  {/if}
{/if}

<style>
  .verdict {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 12px 14px;
    border: 0;
    border-radius: 12px;
    font: inherit;
    text-align: left;
    color: #fff;
  }
  .verdict > span:last-child {
    display: flex;
    flex-direction: column;
  }
  .vert {
    background: #1a9e4b;
  }
  .orange {
    background: #fff3e0;
    color: #6b3a00;
    box-shadow: inset 0 0 0 3px #e8890c;
  }
  .rouge {
    background: #d62d20;
  }
  .gris {
    background: var(--fond-doux);
    color: var(--texte);
  }
  .invite {
    cursor: pointer;
    box-shadow: inset 0 0 0 2px var(--bleu);
  }
  .invite strong {
    color: var(--bleu);
  }
  .icone {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.22);
    font-size: 20px;
    font-weight: 800;
  }
  .orange .icone {
    background: #e8890c;
    color: #fff;
  }
  .gris .icone {
    background: #fff;
  }
  strong {
    font-size: 18px;
  }
  .detail {
    font-size: 14px;
  }
  .vehicule {
    margin-top: 2px;
    font-size: 12px;
    opacity: 0.85;
  }
  .zone-haute {
    margin: 0;
    padding: 10px 12px;
    border-radius: 10px;
    background: #fff6e5;
    color: #6b4500;
    font-size: 14px;
  }
</style>

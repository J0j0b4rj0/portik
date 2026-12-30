<script lang="ts">
  // « Ça passe ? » : le verdict pour le véhicule actif, par l'entrée retenue, en tête de la fiche,
  // avec ce qu'il faut savoir des entrées et des sorties.
  import type { Parking } from '../lib/model.ts';
  import { formatMarge, passePeutEtre, tresRisque } from '../lib/compatibilite.ts';
  import { phraseEntreeTropBasse, phraseInterieurInconnu, phrasePrudence, phraseRessortir, type VerdictAcces } from '../lib/acces.ts';
  import { choisirEntree } from '../lib/entree.svelte.ts';
  import { formatHauteur } from '../lib/hauteur.ts';
  import { naviguer } from '../lib/route.svelte.ts';
  import { formatMetres } from '../lib/vehicule.ts';
  import { passeMaisAutocars, PHRASE_PASSE_MAIS_AUTOCARS } from '../lib/restriction.ts';

  interface Props {
    parking: Parking;
    /** Verdict par l'entrée retenue */
    acces: VerdictAcces;
    vehiculeMm: number | null;
    vehiculeNom: string | null;
  }
  let { parking, acces: v, vehiculeMm, vehiculeNom }: Props = $props();
</script>

{#if vehiculeMm == null}
  <button class="verdict gris invite" onclick={() => naviguer('parametres/garage')}>
    <span class="icone" aria-hidden="true">🚗</span>
    <span>
      <strong>Choisis ta voiture</strong>
      <span class="detail">pour savoir si elle passe dans ce parking</span>
    </span>
  </button>
{:else if passeMaisAutocars(parking, v.statut)}
  <!-- Passe en hauteur, mais réservé aux autocars : gris neutre, sans coche, la marge en petit -->
  <div class="verdict gris attenue" role="status">
    <span>
      <strong>{PHRASE_PASSE_MAIS_AUTOCARS}</strong>
      <span class="detail">
        {#if passePeutEtre(v)}{phrasePrudence(v)}{:else if v.margeMm != null}marge de {formatMarge(v.margeMm)}{:else}pas de limite de hauteur{/if}
      </span>
      <span class="vehicule">{vehiculeNom} · {formatMetres(vehiculeMm)}</span>
    </span>
  </div>
{:else}
  <div class="verdict {v.statut}" role="status">
    <span class="icone" aria-hidden="true">{{ vert: '✓', orange: '!', rouge: '✕', gris: '?' }[v.statut]}</span>
    <span>
      {#if v.statut === 'vert'}
        <strong>Ça passe</strong>
        <span class="detail">
          {#if v.margeMm != null}marge de {formatMarge(v.margeMm)}{:else}pas de limite de hauteur{/if}
        </span>
      {:else if v.statut === 'orange' && v.entree?.plafonnee}
        <strong>Ça passe peut-être</strong>
        <span class="detail">marge de {formatMarge(v.margeMm!)} d’après la hauteur du parking</span>
      {:else if passePeutEtre(v)}
        <strong>Ça passe peut-être</strong>
        <span class="detail">{phrasePrudence(v)}</span>
      {:else if tresRisque(v)}
        <strong>Très risqué</strong>
        {#if v.interieurInconnu}<span class="detail">{phraseInterieurInconnu(v)}</span>{/if}
        <span class="detail">marge de {formatMarge(v.margeMm!)}, vérifie la hauteur réelle de ta voiture</span>
      {:else if v.statut === 'orange'}
        <strong>{v.interieurInconnu ? 'De justesse à l’entrée' : 'Ça passe de justesse'}</strong>
        {#if v.interieurInconnu}<span class="detail">{phraseInterieurInconnu(v)}</span>{/if}
        <span class="detail">marge de {formatMarge(v.margeMm!)} seulement : roule doucement à l’entrée</span>
      {:else if v.statut === 'rouge'}
        <!-- « par cette entrée » seulement si une autre entrée passe : sinon, ce serait laisser espérer -->
        <strong>Ça ne passe pas{v.alternative ? ' par cette entrée' : ''}</strong>
        <span class="detail">{v.ressortir === 'impossible' ? phraseRessortir(v) : `il manque ${formatMarge(v.margeMm!)}`}</span>
      {:else}
        <strong>Hauteur limite inconnue</strong>
        <span class="detail">{v.entreeConnueTropBasse != null ? `${phraseEntreeTropBasse(v.entreeConnueTropBasse)} : ` : ''}vérifie le panneau à l’entrée du parking</span>
      {/if}
      <span class="vehicule">{vehiculeNom} · {formatMetres(vehiculeMm)}</span>
    </span>
  </div>
  {#if v.alternative}
    <button class="alternative" onclick={() => choisirEntree(parking.id, v.alternative!.destination.libelle)}>
      Par <strong>{v.alternative.destination.libelle}</strong>, ça passe{v.alternative.interieurInconnu || v.alternative.ressortir ? ' peut-être' : ''} : prendre cette entrée
    </button>
  {/if}
  {#if v.zoneHaute}
    <p class="zone-haute">
      Ton véhicule passe peut-être en zone haute (jusqu’à {formatHauteur(parking.hauteur!.max)}{parking.hauteur!.zoneMax ? `, ${parking.hauteur!.zoneMax}` : ''}) : vérifie l’accès
      avant d’entrer.
    </p>
  {/if}
{/if}
{#each v.notes as n (n.texte)}
  <p class="note {n.ton}">{n.ton === 'attention' ? '⚠ ' : ''}{n.texte}</p>
{/each}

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
  .attenue strong {
    font-size: 16px;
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
  .alternative {
    padding: 10px 12px;
    border: 2px solid #1a9e4b;
    border-radius: 10px;
    background: #eaf7ef;
    font: inherit;
    font-size: 14px;
    color: #0f5f2d;
    text-align: left;
    cursor: pointer;
  }
  .alternative strong {
    font-size: inherit;
  }
  .note {
    margin: 0;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--fond-doux);
    font-size: 14px;
  }
  .note.attention {
    background: #fff6e5;
    color: #6b4500;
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

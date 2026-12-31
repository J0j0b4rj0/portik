<script lang="ts">
  // Fenêtre qui monte du bas, façon Uber, à trois crans :
  //  - réduit : seulement l'en-tête (nom, hauteur, places libres) ;
  //  - mi-hauteur : cran d'ouverture, assez haut pour montrer le contenu jusqu'à
  //    l'élément marqué « data-fin-mi » (pastilles d'entrées et bouton « Y aller ») ;
  //  - plein écran : le contenu défile.
  // On glisse vers le haut pour agrandir, vers le bas pour réduire ; vers le bas
  // depuis le cran réduit, la fenêtre se ferme. Elle s'arrête au-dessus de la barre
  // d'onglets, qui reste utilisable.
  import { tick, type Snippet } from 'svelte';

  type Cran = 'reduit' | 'mi' | 'plein';
  interface Props {
    ouvert: boolean;
    onclose: () => void;
    /** Cran courant, piloté aussi par l'appli (ouverture à mi-hauteur, repli quand la carte bouge) */
    cran?: Cran;
    /** Hauteur visible (px) au cran courant, pour que la carte se recentre au-dessus */
    hauteurVisible?: number;
    entete: Snippet;
    children: Snippet;
  }
  let { ouvert, onclose, cran = $bindable('mi'), hauteurVisible = $bindable(0), entete, children }: Props = $props();

  /** Hauteur de la barre d'onglets, au-dessus de laquelle la fenêtre s'arrête */
  const BARRE_ONGLETS = 56;

  let hFenetre = $state(typeof window !== 'undefined' ? window.innerHeight : 800);
  let margeSure = $state(0); // env(safe-area-inset-bottom), mesurée par une sonde
  let hTete = $state(72);
  let decalageDrag = $state<number | null>(null);
  let feuille = $state<HTMLElement>();
  let contenu = $state<HTMLDivElement>();
  let interne = $state<HTMLDivElement>();
  /** Hauteur (depuis le haut de la fenêtre) à montrer au cran du milieu, 0 sans repère */
  let hFinMi = $state(0);

  function mesurerMi() {
    const repere = interne?.querySelector('[data-fin-mi]');
    if (!repere || !feuille || !contenu) {
      hFinMi = 0;
      return;
    }
    // Les deux rectangles subissent la même translation : leur écart ne dépend pas du cran
    hFinMi = Math.ceil(repere.getBoundingClientRect().bottom - feuille.getBoundingClientRect().top + contenu.scrollTop) + 12;
  }

  // Le contenu change de taille (autre parking, pastilles, verdict) : on remesure
  $effect(() => {
    if (!interne) return;
    const observateur = new ResizeObserver(mesurerMi);
    observateur.observe(interne);
    return () => observateur.disconnect();
  });
  $effect(() => {
    void hTete;
    void hFenetre;
    mesurerMi();
  });
  // Hors plein écran le contenu ne défile pas : on le ramène en haut
  $effect(() => {
    if (cran !== 'plein' && contenu) contenu.scrollTop = 0;
  });

  /**
   * Clavier du téléphone ouvert par un champ de la fiche : il recouvre le bas de la page sans la rétrécir (Android comme
   * iOS). La fiche en plein écran occupe alors juste la partie visible, au-dessus de lui. Null : pas de clavier.
   */
  let auDessusDuClavier = $state<{ bas: number; hauteur: number } | null>(null);
  /** Moins que ça (px) : barre d'adresse du navigateur, pas un clavier */
  const CLAVIER_MIN = 150;

  function mesurerClavier() {
    const v = window.visualViewport;
    const champ = document.activeElement;
    // Page agrandie avec deux doigts : la partie visible rétrécit aussi, sans clavier
    const ouvertIci = !!v && v.scale < 1.05 && window.innerHeight - v.height > CLAVIER_MIN && !!champ?.matches('input, textarea') && !!contenu?.contains(champ);
    if (!ouvertIci) {
      auDessusDuClavier = null;
      return;
    }
    const avant = auDessusDuClavier;
    auDessusDuClavier = { bas: Math.max(0, Math.round(window.innerHeight - v.offsetTop - v.height)), hauteur: Math.round(v.height) - 8 };
    if (avant?.hauteur !== auDessusDuClavier.hauteur) montrerChamp();
  }
  /** Le champ choisi reste visible quand on passe à lui ou que le clavier change la place disponible (scroll-margin du champ) */
  async function montrerChamp() {
    await tick();
    const champ = document.activeElement;
    if (auDessusDuClavier && champ && contenu?.contains(champ)) champ.scrollIntoView({ block: 'nearest' });
  }
  $effect(() => {
    const v = window.visualViewport;
    if (!v) return;
    v.addEventListener('resize', mesurerClavier);
    v.addEventListener('scroll', mesurerClavier);
    return () => {
      v.removeEventListener('resize', mesurerClavier);
      v.removeEventListener('scroll', mesurerClavier);
    };
  });
  const clavierOuvert = $derived(cran === 'plein' && decalageDrag == null ? auDessusDuClavier : null);

  // Hauteur disponible, hauteur totale de la fenêtre et décalage (translateY) de chaque cran
  const hDispo = $derived(hFenetre - BARRE_ONGLETS - margeSure);
  const hTotal = $derived(Math.round(hDispo * 0.94));
  const decalages = $derived({
    plein: 0,
    // Au moins la moitié de l'écran, au plus 80 % pour rester en dessous du plein écran
    mi: Math.max(0, hTotal - Math.round(Math.min(Math.max(hFinMi, hDispo * 0.5), hDispo * 0.8))),
    reduit: Math.max(0, hTotal - hTete),
    ferme: hTotal + 24,
  });
  const decalage = $derived(decalageDrag ?? (ouvert ? decalages[cran] : decalages.ferme));
  const ORDRE = ['plein', 'mi', 'reduit', 'ferme'] as const;

  $effect(() => {
    hauteurVisible = ouvert ? hTotal - decalages[cran] : 0;
  });

  let y0 = 0, d0 = 0, t0 = 0, derniers: [number, number][] = [];
  /** Le geste a commencé sur la poignée */
  let surPoignee = false;

  function debut(e: PointerEvent) {
    if (e.button !== 0) return;
    const cible = e.target as HTMLElement;
    // Éléments interactifs, et lignes qui défilent horizontalement (pastilles d'entrées)
    if (cible.closest('a, button:not(.poignee), input, textarea, select, label, [data-defilement-horizontal]')) return;
    if (cran === 'plein' && !cible.closest('.tete')) return;
    surPoignee = !!cible.closest('.poignee');
    y0 = e.clientY;
    d0 = decalage;
    t0 = performance.now();
    derniers = [[t0, y0]];
    decalageDrag = d0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function mouvement(e: PointerEvent) {
    if (decalageDrag == null) return;
    const dy = e.clientY - y0;
    // Résistance au-delà du plein écran
    decalageDrag = d0 + dy < 0 ? (d0 + dy) / 4 : d0 + dy;
    derniers.push([performance.now(), e.clientY]);
    if (derniers.length > 5) derniers.shift();
  }

  function fin(e: PointerEvent) {
    if (decalageDrag == null) return;
    const [ta, ya] = derniers[0], [tb, yb] = derniers[derniers.length - 1];
    const vitesse = tb > ta ? (yb - ya) / (tb - ta) : 0; // px/ms, > 0 vers le bas
    const pos = decalageDrag;
    decalageDrag = null;
    const immobile = Math.abs(pos - d0) < 6;
    // Appui sur la poignée, au doigt comme à la souris : traité ici, car la capture du pointeur
    // par la fenêtre détourne le clic de la poignée (à la souris, son bouton ne le recevait pas)
    if (immobile && surPoignee && e.type === 'pointerup') {
      basculer();
      return;
    }
    if (immobile && performance.now() - t0 < 300) {
      // Une tape sur la barre réduite la rouvre à mi-hauteur
      if (cran === 'reduit') cran = 'mi';
      return;
    }
    let cible: (typeof ORDRE)[number];
    if (vitesse > 0.5) {
      // Geste rapide vers le bas : premier cran sous la position actuelle
      cible = ORDRE.find((c) => decalages[c] > pos + 1) ?? 'ferme';
    } else if (vitesse < -0.5) {
      // Vers le haut : premier cran au-dessus
      cible = [...ORDRE].reverse().find((c) => c !== 'ferme' && decalages[c] < pos - 1) ?? 'plein';
    } else {
      cible = [...ORDRE].sort((a, b) => Math.abs(decalages[a] - pos) - Math.abs(decalages[b] - pos))[0];
    }
    if (cible === 'ferme') onclose();
    else cran = cible;
  }

  function basculer() {
    cran = cran === 'reduit' ? 'mi' : cran === 'mi' ? 'plein' : 'mi';
  }

  function clavier(e: KeyboardEvent) {
    if (ouvert && e.key === 'Escape') onclose();
  }
</script>

<svelte:window bind:innerHeight={hFenetre} onkeydown={clavier} />

<div class="sonde" bind:clientHeight={margeSure} aria-hidden="true"></div>

<section
  bind:this={feuille}
  class="feuille"
  class:glisse={decalageDrag != null}
  class:plein={cran === 'plein' && decalageDrag == null}
  data-cran={ouvert ? cran : 'ferme'}
  class:clavier={!!clavierOuvert}
  style:height="{clavierOuvert?.hauteur ?? hTotal}px"
  style:bottom={clavierOuvert ? `${clavierOuvert.bas}px` : null}
  style:transform="translateY({decalage}px)"
  aria-hidden={!ouvert}
  inert={!ouvert}
  aria-label="Détails du parking"
  onpointerdown={debut}
  onpointermove={mouvement}
  onpointerup={fin}
  onpointercancel={fin}
>
  <div class="tete" bind:clientHeight={hTete}>
    <!-- Clic sans pointeur (Entrée, Espace) : au doigt et à la souris, voir fin() -->
    <button
      class="poignee"
      onclick={(e) => e.detail === 0 && basculer()}
      aria-label={cran === 'plein' ? 'Réduire' : 'Agrandir'}
    >
      <span></span>
    </button>
    <div class="entete">
      {@render entete()}
      <button class="fermer" onclick={onclose} aria-label="Fermer">✕</button>
    </div>
  </div>
  <div class="contenu" bind:this={contenu} onfocusin={() => (mesurerClavier(), montrerChamp())}>
    <div bind:this={interne}>
      {@render children()}
    </div>
  </div>
</section>

<style>
  .sonde {
    position: fixed;
    bottom: 0;
    height: env(safe-area-inset-bottom, 0px);
    visibility: hidden;
    pointer-events: none;
  }
  .feuille {
    position: fixed;
    left: 0;
    right: 0;
    /* Posée sur la barre d'onglets (56 px + zone sûre), qui reste devant elle */
    bottom: calc(56px + env(safe-area-inset-bottom, 0px));
    margin: 0 auto;
    max-width: 640px;
    z-index: 17;
    display: flex;
    flex-direction: column;
    background: var(--fond);
    border-radius: 18px 18px 0 0;
    box-shadow: 0 -4px 24px rgb(0 0 0 / 0.18);
    transition: transform 0.32s cubic-bezier(0.2, 0.9, 0.3, 1);
    touch-action: none;
    will-change: transform;
  }
  .feuille.glisse {
    transition: none;
  }
  .tete {
    flex: none;
    padding: 0 16px 10px;
    border-bottom: 1px solid var(--bordure);
  }
  .poignee {
    display: block;
    width: 100%;
    padding: 10px 0 6px;
    background: none;
    border: 0;
    cursor: grab;
  }
  .poignee span {
    display: block;
    width: 40px;
    height: 5px;
    margin: 0 auto;
    border-radius: 3px;
    background: var(--bordure-forte);
  }
  .entete {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .fermer {
    flex: none;
    margin-left: auto;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 0;
    background: var(--fond-doux);
    color: var(--texte-doux);
    font-size: 15px;
    cursor: pointer;
  }
  .contenu {
    flex: 1;
    overflow: hidden;
    padding: 12px 16px 24px;
  }
  .plein .contenu {
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }
  /* Le bas du formulaire touche le clavier : pas de marge perdue */
  .clavier .contenu {
    padding-bottom: 0;
  }
</style>

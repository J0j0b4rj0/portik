<script lang="ts">
  // Fenêtre qui monte du bas, façon Uber : deux crans (mi-hauteur, plein écran),
  // on glisse vers le haut pour agrandir, vers le bas pour réduire ou fermer.
  // À mi-hauteur toute la fenêtre se glisse ; en plein écran le contenu défile
  // et on glisse par la poignée / l'en-tête.
  import type { Snippet } from 'svelte';

  type Cran = 'mi' | 'plein';
  interface Props {
    ouvert: boolean;
    onclose: () => void;
    /** Hauteur visible (px) au cran courant, pour que la carte se recentre au-dessus */
    hauteurVisible?: number;
    entete: Snippet;
    children: Snippet;
  }
  let { ouvert, onclose, hauteurVisible = $bindable(0), entete, children }: Props = $props();

  let cran = $state<Cran>('mi');
  let hFenetre = $state(typeof window !== 'undefined' ? window.innerHeight : 800);
  let decalageDrag = $state<number | null>(null);

  // Hauteur totale de la fenêtre et décalage (translateY) de chaque cran
  const hTotal = $derived(Math.round(hFenetre * 0.92));
  const decalages = $derived({ plein: 0, mi: hTotal - Math.round(hFenetre * 0.45), ferme: hTotal + 24 });
  const decalage = $derived(decalageDrag ?? (ouvert ? decalages[cran] : decalages.ferme));

  $effect(() => {
    hauteurVisible = ouvert ? hTotal - decalages[cran] : 0;
  });
  $effect(() => {
    if (ouvert) cran = 'mi';
  });

  let y0 = 0, d0 = 0, t0 = 0, derniers: [number, number][] = [];

  function debut(e: PointerEvent) {
    if (e.button !== 0) return;
    const cible = e.target as HTMLElement;
    if (cible.closest('a, button:not(.poignee), input, select')) return;
    if (cran === 'plein' && !cible.closest('.tete')) return;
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

  function fin() {
    if (decalageDrag == null) return;
    const [ta, ya] = derniers[0], [tb, yb] = derniers[derniers.length - 1];
    const vitesse = tb > ta ? (yb - ya) / (tb - ta) : 0; // px/ms, > 0 vers le bas
    const pos = decalageDrag;
    decalageDrag = null;
    if (Math.abs(pos - d0) < 4 && performance.now() - t0 < 300) return; // simple tape
    let cible: Cran | 'ferme';
    if (vitesse > 0.5) cible = cran === 'plein' && pos < decalages.mi ? 'mi' : 'ferme';
    else if (vitesse < -0.5) cible = 'plein';
    else {
      const options = (['plein', 'mi', 'ferme'] as const).map((c) => [c, Math.abs(decalages[c] - pos)] as const);
      cible = options.sort((a, b) => a[1] - b[1])[0][0];
    }
    if (cible === 'ferme') onclose();
    else cran = cible;
  }

  function basculer() {
    cran = cran === 'mi' ? 'plein' : 'mi';
  }

  function clavier(e: KeyboardEvent) {
    if (ouvert && e.key === 'Escape') onclose();
  }
</script>

<svelte:window bind:innerHeight={hFenetre} onkeydown={clavier} />

<section
  class="feuille"
  class:glisse={decalageDrag != null}
  class:plein={cran === 'plein' && decalageDrag == null}
  style:height="{hTotal}px"
  style:transform="translateY({decalage}px)"
  aria-hidden={!ouvert}
  inert={!ouvert}
  aria-label="Détails du parking"
  onpointerdown={debut}
  onpointermove={mouvement}
  onpointerup={fin}
  onpointercancel={fin}
>
  <div class="tete">
    <button class="poignee" onclick={basculer} aria-label={cran === 'mi' ? 'Agrandir' : 'Réduire'}>
      <span></span>
    </button>
    <div class="entete">
      {@render entete()}
      <button class="fermer" onclick={onclose} aria-label="Fermer">✕</button>
    </div>
  </div>
  <div class="contenu">
    {@render children()}
  </div>
</section>

<style>
  .feuille {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    margin: 0 auto;
    max-width: 640px;
    z-index: 20;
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
    padding: 0 16px 8px;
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
    padding: 12px 16px calc(24px + env(safe-area-inset-bottom, 0px));
  }
  .plein .contenu {
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }
</style>

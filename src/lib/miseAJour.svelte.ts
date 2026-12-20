// Mises à jour de l'appli (service worker, mode « prompt » de vite-plugin-pwa).
//
// Une nouvelle version est cherchée :
//  - au lancement (le navigateur vérifie le service worker à chaque ouverture) ;
//  - au retour sur l'appli, au plus une fois toutes les 5 minutes ;
//  - toutes les heures tant que l'appli reste au premier plan.
// Quand elle est prête, un bandeau propose de l'installer : l'appli ne se
// recharge jamais d'elle-même en cours d'utilisation.
import { registerSW } from 'virtual:pwa-register';

export const INTERVALLE_RETOUR_MS = 5 * 60_000;
export const INTERVALLE_PERIODIQUE_MS = 60 * 60_000;

export const miseAJour = $state({ disponible: false, enCours: false });

let appliquer: ((recharger?: boolean) => Promise<void>) | undefined;

export function initialiserMisesAJour(): void {
  if (!('serviceWorker' in navigator)) return;
  appliquer = registerSW({
    immediate: true,
    onNeedRefresh() {
      miseAJour.disponible = true;
    },
    onRegisteredSW(urlSw, enregistrement) {
      if (enregistrement) surveiller(urlSw, enregistrement);
    },
  });
}

function surveiller(urlSw: string, enregistrement: ServiceWorkerRegistration): void {
  let derniere = Date.now();

  const verifier = async () => {
    if (!navigator.onLine || enregistrement.installing) return;
    derniere = Date.now();
    try {
      // On s'assure que le serveur répond avant de demander la mise à jour :
      // sinon une connexion instable ferait échouer update() bruyamment.
      const rep = await fetch(urlSw, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
      if (rep.ok) await enregistrement.update();
    } catch {
      /* hors ligne : on réessaiera plus tard */
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - derniere >= INTERVALLE_RETOUR_MS) verifier();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') verifier();
  }, INTERVALLE_PERIODIQUE_MS);
}

/** Active la nouvelle version et recharge l'appli (le dialogue « Nouveautés » suit si une version a été publiée) */
export async function mettreAJour(): Promise<void> {
  miseAJour.enCours = true;
  const enregistrement = await navigator.serviceWorker.getRegistration();
  // Première visite : la page n'est pas pilotée par le service worker, la nouvelle
  // version s'est donc activée sans attendre. Il suffit de recharger.
  if (!navigator.serviceWorker.controller || !enregistrement?.waiting) {
    location.reload();
    return;
  }
  // Cas normal : on active la version en attente ; vite-plugin-pwa recharge
  // la page dès qu'elle prend le contrôle. Filet de sécurité si ce n'est pas le cas.
  await appliquer?.(true);
  setTimeout(() => location.reload(), 4000);
}

export function plusTard(): void {
  miseAJour.disponible = false;
}

// Petit pilote de Chrome sans interface, par le protocole DevTools (WebSocket natif de Node 24),
// pour les captures d'écran du README (scripts/captures.ts). Aucune dépendance à installer :
// il suffit de Chrome ou Chromium sur la machine (variable CHROME pour en donner le chemin).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

export const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Chemins habituels de Chrome / Chromium, la variable CHROME passant en premier */
function cheminChrome(): string {
  const candidats = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((c): c is string => !!c);
  const trouve = candidats.find((c) => existsSync(c));
  if (!trouve) throw new Error('Chrome introuvable : indique son chemin dans la variable CHROME.');
  return trouve;
}

interface Message {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: unknown;
}

export interface Page {
  /** Évalue une expression dans la page (promesses attendues) et renvoie sa valeur */
  eval<T = unknown>(expression: string): Promise<T>;
  aller(url: string): Promise<void>;
  recharger(): Promise<void>;
  /** Capture de l'écran, en PNG */
  capture(): Promise<Buffer>;
  /** Appui de souris en (x, y), en pixels CSS */
  appui(x: number, y: number): Promise<void>;
  /** Erreurs et exceptions de la page */
  erreurs: string[];
  fermer(): void;
}

/** Lance Chrome sans interface, avec un profil vide, à la taille d'un téléphone (pixels CSS, écran ×2) */
export async function lancerChrome(options: { profil: string; port: number; largeur: number; hauteur: number }): Promise<Page> {
  const { profil, port, largeur, hauteur } = options;
  const chrome = spawn(
    cheminChrome(),
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profil}`,
      // Rendu WebGL logiciel, pour la carte sans carte graphique
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-first-run',
      '--hide-scrollbars',
      `--window-size=${largeur},${hauteur}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let cibles: { type: string; webSocketDebuggerUrl: string }[] = [];
  for (let i = 0; i < 50 && !cibles.some((c) => c.type === 'page'); i++) {
    try {
      cibles = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    } catch {
      await pause(200);
    }
  }
  const cible = cibles.find((c) => c.type === 'page');
  if (!cible) throw new Error('Chrome ne répond pas.');
  const ws = new WebSocket(cible.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));
  let n = 0;
  const attente = new Map<number, { ok: (r: unknown) => void; ko: (e: Error) => void }>();
  const erreurs: string[] = [];
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(String(m.data)) as Message;
    if (d.id && attente.has(d.id)) {
      const { ok, ko } = attente.get(d.id)!;
      attente.delete(d.id);
      if (d.error) ko(new Error(JSON.stringify(d.error)));
      else ok(d.result);
    } else if (d.method === 'Runtime.exceptionThrown') {
      erreurs.push(JSON.stringify(d.params));
    }
  });
  const envoyer = <T>(method: string, params: Record<string, unknown> = {}) =>
    new Promise<T>((ok, ko) => {
      const id = ++n;
      attente.set(id, { ok: ok as (r: unknown) => void, ko });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await envoyer('Page.enable');
  await envoyer('Runtime.enable');
  await envoyer('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: 2, mobile: true });
  return {
    erreurs,
    async eval<T>(expression: string) {
      const r = await envoyer<{ result: { value: T }; exceptionDetails?: { text: string } }>('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    },
    async aller(url: string) {
      await envoyer('Page.navigate', { url });
    },
    async recharger() {
      await envoyer('Page.reload');
    },
    async capture() {
      const r = await envoyer<{ data: string }>('Page.captureScreenshot', { format: 'png' });
      return Buffer.from(r.data, 'base64');
    },
    async appui(x: number, y: number) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await envoyer('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
      // Souris écartée ensuite : pas de survol resté sur un élément dans les captures suivantes
      await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
    },
    fermer() {
      ws.close();
      chrome.kill();
    },
  };
}

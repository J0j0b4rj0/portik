// Données ouvertes d'Indigo (NeTEx, ODbL), publiées chaque jour sur transport.data.gouv.fr : la hauteur de ses parkings,
// sans date. Mesures et décisions : docs/etape-4d.md.
// - 2 m ou moins seulement : au-dessus, c'est souvent celle du premier niveau, ou une valeur par défaut (3,70 m).
// - Aucun champ ne dit « réservé aux abonnés ». Sans moyen de paiement, il l'est sans doute : la hauteur n'est pas prise.
import { inflateRawSync } from 'node:zlib';
import { fetchJson, fetchOctets } from '../../lib/http.ts';
import type { DatasetSource, Parking } from '../../../src/lib/model.ts';

/** Au-dessus, une hauteur d'Indigo n'est jamais utilisée ni affichée (m) */
export const HAUTEUR_MAX_INDIGO = 2;

/** Parking d'Indigo, avant d'être rapproché de ceux de Portik (rapprocher-indigo.ts) */
export type FicheIndigo = Parking & {
  /** Pourquoi sa hauteur n'est pas prise. La fiche reste utile : elle évite de donner à son parking la hauteur du voisin */
  ecartee: string | null;
};

export const SOURCE_INDIGO: Omit<DatasetSource, 'recupere'> = {
  id: 'indigo',
  nom: 'Indigo, parkings (transport.data.gouv.fr)',
  licence: 'ODbL, conditions particulières de transport.data.gouv.fr — Indigo Group',
  url: 'https://transport.data.gouv.fr/datasets/indigo-open-data-parkings',
};

// ---------------------------------------------------------------------------------------------
// Lecture

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const texteXml = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (tout, dec, hex, nom) => (dec ? String.fromCodePoint(+dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITES[nom] ?? tout)));
const balise = (bloc: string, nom: string) => {
  const v = bloc.match(new RegExp(`<${nom}>([^<]*)</${nom}>`))?.[1];
  return v == null ? null : texteXml(v).trim() || null;
};
const nombre = (v: string | null) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);

/** « Parking Centre Commercial Ginko » → « Centre Commercial Ginko » ; « œ » mal encodé par l'export, ou écrit « oe » */
export const nomIndigo = (nom: string) =>
  nom.replace(/\x9c/g, 'œ').replace(/\bCoeur\b/g, 'Cœur').replace(/\s+/g, ' ').trim().replace(/^parking\s+(?=\S)/i, '').replace(/'/g, '’').replace(/^\p{Ll}/u, (c) => c.toUpperCase());

export function lireNetex(xml: string): FicheIndigo[] {
  const fiches: FicheIndigo[] = [];
  for (const [bloc, id] of xml.matchAll(/<Parking id="([^"]+)"[\s\S]*?<\/Parking>/g)) {
    // Le premier <Name> peut être celui des conditions de validité
    const corps = bloc.replace(/<validityConditions>[\s\S]*?<\/validityConditions>/, '');
    const ref = id.match(/Parking:([^:]+)/)?.[1];
    const nom = balise(corps, 'Name'), lat = nombre(balise(corps, 'Latitude')), lon = nombre(balise(corps, 'Longitude'));
    if (!ref || !nom || lat == null || lon == null) continue;
    const lue = nombre(balise(corps, 'MaximumHeight'));
    const ecartee =
      lue == null || lue < 1.4 ? 'hauteur inconnue'
      : lue > HAUTEUR_MAX_INDIGO ? 'hauteur de plus de 2 m'
      : !balise(corps, 'PaymentMethods') ? 'aucun moyen de paiement, sans doute réservé aux abonnés'
      : null;
    fiches.push({
      id: `indigo:${ref}`,
      nom: nomIndigo(nom),
      lat,
      lon,
      type: 'couvert',
      hauteur: ecartee ? null : { std: Math.round(lue! * 100) / 100, max: null, source: 'indigo' },
      capacite: nombre(balise(corps, 'TotalCapacity')) || null,
      exploitant: 'Indigo',
      entrees: [],
      sources: [{ id: 'indigo', ref, date: null }],
      ecartee,
    });
  }
  return fiches.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Fichier d'une archive ZIP, sans dépendance : la génération de la France tourne sans `npm ci` */
export function extraireZip(zip: Buffer, nom: string): Buffer {
  let fin = zip.length - 22;
  while (fin >= 0 && zip.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('archive ZIP illisible');
  let i = zip.readUInt32LE(fin + 16);
  for (let n = zip.readUInt16LE(fin + 10); n > 0; n--) {
    if (zip.readUInt32LE(i) !== 0x02014b50) throw new Error('archive ZIP illisible');
    const methode = zip.readUInt16LE(i + 10), taille = zip.readUInt32LE(i + 20), debut = zip.readUInt32LE(i + 42);
    const long = zip.readUInt16LE(i + 28);
    if (zip.toString('utf8', i + 46, i + 46 + long).split('/').at(-1) === nom) {
      const contenu = debut + 30 + zip.readUInt16LE(debut + 26) + zip.readUInt16LE(debut + 28);
      const octets = zip.subarray(contenu, contenu + taille);
      if (methode === 0) return octets;
      if (methode === 8) return inflateRawSync(octets, { maxOutputLength: 200_000_000 });
      throw new Error(`compression ZIP inconnue (${methode})`);
    }
    i += 46 + long + zip.readUInt16LE(i + 30) + zip.readUInt16LE(i + 32);
  }
  throw new Error(`${nom} absent de l’archive`);
}

export const lireArchive = (zip: Buffer) => lireNetex(extraireZip(zip, 'parking.xml').toString('utf8'));

// ---------------------------------------------------------------------------------------------
// Téléchargement

/** L'adresse du fichier change chaque jour : data.gouv.fr donne celle du jour */
const JEU = 'https://www.data.gouv.fr/api/1/datasets/indigo-open-data-parkings/';

export async function telechargerIndigo(): Promise<FicheIndigo[]> {
  const jeu = await fetchJson<{ resources?: { title?: string; url?: string }[] }>(JEU, { essais: 4 });
  const url = jeu.resources?.find((r) => /netex\.zip$/i.test(r.title ?? ''))?.url;
  if (!url) throw new Error('fichier NeTEx introuvable sur data.gouv.fr');
  return lireArchive(await fetchOctets(url, { essais: 4 }));
}

/** Raison de garder les fiches précédentes (format changé, forte baisse), ou null */
export function refusIndigo(fiches: FicheIndigo[], anciennes: FicheIndigo[] | null): string | null {
  const utiles = (l: FicheIndigo[]) => l.filter((f) => f.hauteur).length;
  if (utiles(fiches) < 200) return `${utiles(fiches)} hauteurs seulement`;
  if (anciennes && utiles(fiches) < 0.8 * utiles(anciennes)) return `${utiles(fiches)} hauteurs au lieu de ${utiles(anciennes)}`;
  // Le champ a sans doute changé, et des parkings réservés aux abonnés passeraient pour publics
  if (!fiches.some((f) => f.ecartee?.startsWith('aucun moyen'))) return 'plus aucun parking sans moyen de paiement, champ sans doute changé';
  return null;
}

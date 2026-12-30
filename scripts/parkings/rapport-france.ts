// Rapport de la génération France, en Markdown : à relire en local, ou dans le résumé de GitHub Actions.
import { distance } from '../../src/lib/geo.ts';
import type { Parking, ParkingDataset } from '../../src/lib/model.ts';
import { memeNom } from './merge.ts';
import type { ResumeCarreau } from '../../src/lib/carreaux.ts';
import { hauteurConnue, type ResultatFrance } from './france.ts';

const cellule = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const ko = (n: number) => `${(n / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Ko`;
/** « osm:way/123 » en lien ; l'identifiant vient d'OSM (type et numéro seulement) */
const lien = (id: string) => `[${id.slice(4)}](https://www.openstreetmap.org/${id.slice(4)})`;

export function rapportFrance(
  r: ResultatFrance,
  carreaux: ResumeCarreau[],
  poids: { nom: string; brut: number; gzip: number }[],
  bordeaux: ParkingDataset | null,
  ancien: { nb: number; nbHauteur: number; genere: string } | null,
): string {
  const ps = r.parkings;
  const nb = (f: (p: Parking) => boolean) => ps.filter(f).length;
  const l: string[] = ['# Données France', ''];
  l.push(
    '| | Nombre |', '|---|---|',
    `| Parkings (hors rectangle de Bordeaux) | ${ps.length}${ancien ? ` (avant : ${ancien.nb})` : ''} |`,
    `| Avec une hauteur connue | ${nb(hauteurConnue)}${ancien ? ` (avant : ${ancien.nbHauteur})` : ''} |`,
    `| dont hauteur du parking | ${nb((p) => !!p.hauteur)} |`,
    `| dont seulement à une entrée | ${nb((p) => !p.hauteur && hauteurConnue(p))} |`,
    `| Parking et entrée de hauteurs différentes | ${nb((p) => p.hauteur?.std != null && p.entrees.some((e) => e.hauteur != null && e.hauteur !== p.hauteur!.std))} |`,
    `| Avec une entrée | ${nb((p) => !!p.entrees.length)} |`,
    `| Accès restreint | ${nb((p) => !!p.restriction)} |`,
    `| Accès non précisé | ${nb((p) => !!p.accesNonPrecise)} |`,
    `| Entrées avec hauteur sans parking dans les données | ${r.entreesLibres.filter((e) => e.hauteur != null).length} |`,
    '',
  );

  const total = poids.reduce((s, p) => ({ brut: s.brut + p.brut, gzip: s.gzip + p.gzip }), { brut: 0, gzip: 0 });
  l.push('## Taille des fichiers', '', `${carreaux.length} carreaux et un index : ${ko(total.gzip)} compressés, ${ko(total.brut)} sur le disque.`, '');
  l.push('| Fichier | Parkings | Avec hauteur | Compressé | Brut |', '|---|---|---|---|---|');
  const parId = new Map(carreaux.map((c) => [`${c.id}.json`, c]));
  for (const p of [...poids].sort((a, b) => b.gzip - a.gzip)) {
    const c = parId.get(p.nom);
    l.push(`| ${p.nom} | ${c?.nb ?? ''} | ${c?.nbHauteur ?? ''} | ${ko(p.gzip)} | ${ko(p.brut)} |`);
  }

  l.push('', '## Limites', '');
  const dans = new Set(ps.map((p) => p.id));
  l.push(`- Identifiants uniques : ${dans.size === ps.length ? 'oui' : `NON (${ps.length - dans.size} en double)`}.`);
  l.push(`- Total des carreaux égal au total des parkings : ${carreaux.reduce((s, c) => s + c.nb, 0) === ps.length ? 'oui' : 'NON'}.`);
  if (bordeaux) {
    const refsB = new Set(bordeaux.parkings.flatMap((p) => p.sources.filter((s) => s.id === 'osm').map((s) => s.ref)));
    const doubles = ps.filter((p) => p.sources.some((s) => refsB.has(s.ref)));
    const trous = r.refsBordeaux.filter((ref) => !refsB.has(ref));
    const proches = ps.filter((p) => bordeaux.parkings.some((b) => distance(p.lat, p.lon, b.lat, b.lon) < 150 && memeNom(p.nom, b.nom)));
    l.push(`- Parkings à la fois dans Bordeaux et dans la France : ${doubles.length}${doubles.length ? ` (${doubles.map((p) => p.id).join(', ')})` : ''}.`);
    l.push(`- Même nom à moins de 150 m de part et d'autre de la limite : ${proches.length}${proches.length ? ` (${proches.map((p) => cellule(p.nom)).join(', ')})` : ''}.`);
    l.push(`- Parkings du rectangle absents du fichier de Bordeaux (${bordeaux.genere.slice(0, 10)}) : ${trous.length}${trous.length ? ` (${trous.join(', ')})` : ''}.`);
  }

  l.push('', `## Fusions (${r.fusions.length})`, '', '| Motif | Gardé | Réuni avec | Distance | Nom et hauteur retenus |', '|---|---|---|---|---|');
  const fiche = (f: { id: string; nom: string; hauteur: string }) => `${cellule(f.nom)} (${lien(f.id)}, ${f.hauteur})`;
  for (const f of [...r.fusions].sort((a, b) => a.motif.localeCompare(b.motif, 'fr') || a.garde.nom.localeCompare(b.garde.nom, 'fr')))
    l.push(`| ${f.motif} | ${fiche(f.garde)} | ${f.absorbes.map(fiche).join(' ; ')} | ${f.distanceM} m | ${cellule(f.nom)}, ${f.hauteur} |`);

  l.push('', `## Entrées rattachées d'après leur nom (${r.deplacements.length})`, '', '| Entrée | Avant | Parking | Distance |', '|---|---|---|---|');
  for (const d of r.deplacements)
    l.push(`| ${cellule(d.entree.nom)} (${lien(`osm:${d.entree.ref}`)}) | ${d.de ? cellule(d.de.nom) : 'sans parking'} | ${cellule(d.vers.nom)} (${lien(d.vers.id)}) | ${d.distanceM} m |`);
  return l.join('\n') + '\n';
}

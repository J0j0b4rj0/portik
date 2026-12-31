// Rapport de la génération France, en Markdown : à relire en local, ou dans le résumé de GitHub Actions.
import { distance } from '../../src/lib/geo.ts';
import type { Hauteur, Parking, ParkingDataset } from '../../src/lib/model.ts';
import { formatHauteur, hauteurReference } from '../../src/lib/hauteur.ts';
import { lienSource } from '../../src/lib/format.ts';
import { memeNom } from './merge.ts';
import type { ResumeCarreau } from '../../src/lib/carreaux.ts';
import { hauteurConnue, type ResultatFrance } from './france.ts';
import type { ResultatVilles } from './rapprocher.ts';
import type { CompletIndigo, ResultatIndigo } from './rapprocher-indigo.ts';

const cellule = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const ko = (n: number) => `${(n / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Ko`;
/** « osm:way/123 » en lien ; l'identifiant vient d'OSM (type et numéro seulement) */
const lien = (id: string) => `[${id.slice(4)}](https://www.openstreetmap.org/${id.slice(4)})`;

export function rapportFrance(
  r: ResultatFrance,
  v: ResultatVilles,
  indigo: ResultatIndigo,
  carreaux: ResumeCarreau[],
  poids: { nom: string; brut: number; gzip: number }[],
  bordeaux: ParkingDataset | null,
  ancien: { nb: number; nbHauteur: number; genere: string } | null,
): string {
  const ps = indigo.parkings;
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
  l.push(...rapportVilles(v), ...rapportIndigo(indigo));
  return l.join('\n') + '\n';
}

/** « osm:node/1 » ou « paris:75104-P-010 » en lien vers sa source */
const lienId = (id: string) => {
  const [source, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  return `[${cellule(ref)}](${lienSource(source, ref)})`;
};
const dite = (h: Hauteur | null) => (!h ? 'inconnue' : h.sansLimite ? 'sans limite' : formatHauteur(hauteurReference(h)));
const ecart = (a: Hauteur | null, b: Hauteur | null) => (hauteurReference(b) ?? 0) - (hauteurReference(a) ?? 0);

const fiche = (f: Parking) => `${cellule(f.nom)} (${f.sources.map((s) => lienId(`${s.id}:${s.ref}`)).join(', ')}, ${dite(f.hauteur)})`;
const parking = (p: { id: string; nom: string }) => `${cellule(p.nom)} (${lienId(p.id)})`;
const tableauDans = (l: string[]) => (titre: string, entetes: string[], lignes: string[][]) => {
  l.push('', `### ${titre} (${lignes.length})`, '');
  if (lignes.length) l.push(`| ${entetes.join(' | ')} |`, `|${entetes.map(() => '---').join('|')}|`, ...lignes.map((c) => `| ${c.join(' | ')} |`));
};

function rapportIndigo(r: ResultatIndigo): string[] {
  const l: string[] = ['', '## Indigo : hauteurs de 2 m ou moins, non datées'];
  const tableau = tableauDans(l);
  const entetes = ['Fiche', 'Parking', 'Motif', 'Distance', 'Avant', 'Après'];
  const ligne = (x: CompletIndigo) => [fiche(x.fiche), parking(x.parking), x.motif, `${x.distanceM} m`, x.entreeConnue ? 'à une entrée seulement' : dite(x.parking.hauteur), dite(x.apres)];
  tableau('Hauteurs qui baissent', entetes, r.abaisses.map(ligne));
  tableau('Hauteur ajoutée à un parking gris', entetes, r.completes.map(ligne));
  tableau('Douteux : rien ne change', ['Fiche', 'Raison', 'Parking voisin', 'Distance', 'Sa hauteur'], r.douteux.map((x) => [fiche(x.fiche), x.raison, parking(x.voisin), `${x.voisin.distanceM} m`, dite(x.voisin.hauteur)]));
  tableau('Parking gris reconnu, hauteur d’Indigo pas prise', ['Fiche', 'Raison', 'Parking'], r.ecartes.map((x) => [fiche(x.fiche), x.raison, parking(x.parking)]));
  tableau('Hauteur égale, ou plus haute chez Indigo : rien ne change', entetes, r.inchanges.map((x) => [...ligne(x).slice(0, 5), dite(x.apres)]));
  tableau('Absents de Portik, pas encore ajoutés', ['Fiche', 'Parking le plus proche'], r.absents.map((x) => [fiche(x.fiche), x.voisin ? `${parking(x.voisin)}, ${x.voisin.distanceM} m` : 'aucun à moins de 200 m']));
  return l;
}

/** Rapprochement avec les données des villes : les cas à relire d'abord */
function rapportVilles(v: ResultatVilles): string[] {
  const l: string[] = [];
  const tableau = tableauDans(l);
  const ligne = (x: ResultatVilles['rapprochements'][number]) => [fiche(x.fiche), parking(x.parking), x.motif, `${x.distanceM} m`, dite(x.avant), dite(x.apres)];
  const entetes = ['Fiche', 'Parking OSM', 'Motif', 'Distance', 'Avant', 'Après'];
  const baisse = v.rapprochements.filter((x) => x.avant && ecart(x.avant, x.apres) < -0.001);
  const complete = v.rapprochements.filter((x) => !x.avant);
  const autres = v.rapprochements.filter((x) => !baisse.includes(x) && !complete.includes(x));

  l.push('', '## Données des villes et des gérants');
  tableau('Hauteurs qui baissent', entetes, baisse.map(ligne));
  tableau('Douteux : ni complétés, ni ajoutés', ['Fiche', 'Raison', 'Parking le plus proche', 'Distance', 'Sa hauteur'], v.douteux.map((x) => [fiche(x.fiche), x.raison, x.voisin ? parking(x.voisin) : '', x.voisin ? `${x.voisin.distanceM} m` : '', x.voisin ? dite(x.voisin.hauteur) : '']));
  tableau('Hauteur ajoutée à un parking d’OSM', entetes, complete.map((x) => [...ligne(x).slice(0, 4), x.entreeConnue ? 'à une entrée seulement' : 'inconnue', dite(x.apres)]));
  tableau('Hauteur égale, ou plus haute dans la fiche : rien ne change', entetes, autres.map(ligne));
  tableau('Parkings ajoutés', ['Fiche', 'Parking le plus proche'], v.nouveaux.map((x) => [fiche(x.fiche), x.voisin ? `${parking(x.voisin)}, ${x.voisin.distanceM} m` : 'aucun à moins de 200 m']));
  tableau('Entrées d’OSM rattachées à un parking ajouté', ['Entrée', 'Parking', 'Distance'], v.entrees.map((d) => [`${cellule(d.entree.nom)} (${lienId(`osm:${d.entree.ref}`)})`, cellule(d.vers.nom), `${d.distanceM} m`]));
  const presents = v.abonnes.filter((x) => x.parking);
  tableau(`Réservés aux abonnés d’après la source, présents dans Portik d’après OSM : étiquette « abonnés » (sur ${v.abonnes.length}, jamais ajoutés)`, ['Fiche', 'Parking OSM', 'Distance', 'Sa hauteur'], presents.map((x) => [fiche(x.fiche), parking(x.parking!), `${x.distanceM} m`, dite(x.parking!.hauteur)]));
  const differentes = v.reunies.filter((x) => Math.abs(ecart(x.garde.hauteur, x.absorbe.hauteur)) > 0.001);
  tableau(`Ville de Paris et Saemes : hauteurs différentes (sur ${v.reunies.length} fiches réunies)`, ['Ville de Paris', 'Saemes', 'Distance'], differentes.map((x) => [fiche(x.garde), fiche(x.absorbe), `${x.distanceM} m`]));
  return l;
}

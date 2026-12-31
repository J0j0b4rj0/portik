import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { abaisserBordeaux, rapprocherIndigo, reprendreIndigo } from '../scripts/parkings/rapprocher-indigo.ts';
import { extraireZip, lireArchive, lireNetex, nomIndigo, refusIndigo, type FicheIndigo } from '../scripts/parkings/sources/indigo.ts';
import { evaluerAcces, hauteurFiche } from '../src/lib/acces.ts';
import { selonHauteur } from '../src/lib/format.ts';
import type { Hauteur, Parking, SourceId } from '../src/lib/model.ts';

const h = (std: number, source: SourceId = 'osm'): Hauteur => ({ std, max: null, source });
const m = (n: number) => n / 111_195;
const LAT = 48.86, LON = 2.34;
const BX = { lat: 44.8223, lon: -0.5552 };

let n = 0;
const fiche = (o: Partial<FicheIndigo> = {}): FicheIndigo => {
  const ref = `7510${++n}`;
  return {
    id: `indigo:${ref}`, nom: 'Bourse', lat: LAT, lon: LON, type: 'couvert', hauteur: h(1.9, 'indigo'), capacite: null, exploitant: 'Indigo',
    entrees: [], sources: [{ id: 'indigo', ref, date: null }], ecartee: null, ...o,
  };
};
const parking = (o: Partial<Parking> = {}): Parking => {
  const ref = `node/${++n}`;
  return { id: `osm:${ref}`, nom: 'Bourse', lat: LAT, lon: LON, type: 'souterrain', hauteur: null, entrees: [], sources: [{ id: 'osm', ref, date: null }], ...o };
};
const rapprocher = (ps: Parking[], fs: FicheIndigo[], abonnes: Parking[] = [], reserves = new Set<string>()) => rapprocherIndigo(ps, fs, () => [], abonnes, reserves);

const xml = (o: { hauteur?: string; paiement?: boolean; nom?: string } = {}) => `
<Parking id="FR:75101:Parking:75101002:Indigo" version="any">
  <validityConditions><AvailabilityCondition id="a"><Name>Ouvert</Name></AvailabilityCondition></validityConditions>
  <Name>${o.nom ?? 'Parking Bourse &amp; Halles'}</Name>
  <Centroid><Location><Longitude>2.34</Longitude><Latitude>48.86</Latitude></Location></Centroid>
  ${o.paiement === false ? '' : '<PaymentMethods>creditCard</PaymentMethods>'}
  <TotalCapacity>0</TotalCapacity>
  ${o.hauteur === undefined ? '' : `<MaximumHeight>${o.hauteur}</MaximumHeight>`}
</Parking>`;

/** Archive ZIP d'un seul fichier, compressé ou non */
function zip(nom: string, contenu: string, compresse = true): Buffer {
  const brut = Buffer.from(contenu), octets = compresse ? deflateRawSync(brut) : brut, nomO = Buffer.from(nom);
  const local = Buffer.alloc(30), central = Buffer.alloc(46), fin = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nomO.length, 26);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(compresse ? 8 : 0, 10);
  central.writeUInt32LE(octets.length, 20);
  central.writeUInt16LE(nomO.length, 28);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(1, 10);
  fin.writeUInt32LE(30 + nomO.length + octets.length, 16);
  return Buffer.concat([local, nomO, octets, central, nomO, fin]);
}

describe('lecture du fichier d’Indigo', () => {
  it('nom, position, hauteur en mètres ; capacité 0 : inconnue', () => {
    expect(lireNetex(xml({ hauteur: '1.90' }))).toMatchObject([{ id: 'indigo:75101002', nom: 'Bourse & Halles', lat: 48.86, lon: 2.34, hauteur: { std: 1.9, source: 'indigo' }, capacite: null, ecartee: null }]);
  });
  it('plus de 2 m, inconnue ou sans moyen de paiement : jamais de hauteur', () => {
    expect(lireNetex(xml({ hauteur: '2' }))[0].hauteur).toMatchObject({ std: 2 });
    for (const v of ['2.1', '3.7', '0', undefined]) expect(lireNetex(xml({ hauteur: v }))[0], String(v)).toMatchObject({ hauteur: null, ecartee: expect.any(String) });
    expect(lireNetex(xml({ hauteur: '1.9', paiement: false }))[0]).toMatchObject({ hauteur: null, ecartee: expect.stringMatching(/abonnés/) });
  });
  it('« œ » mal encodé, apostrophes', () => {
    expect(nomIndigo('C\x9cur de Ville')).toBe('Cœur de Ville');
    expect(nomIndigo('Coeur de Ville')).toBe('Cœur de Ville');
    expect(nomIndigo("Place d'Armes ")).toBe('Place d’Armes');
  });
  it('archive ZIP, compressée ou non', () => {
    for (const c of [true, false]) expect(lireArchive(zip('export/parking.xml', xml({ hauteur: '1.8' }), c))[0].hauteur!.std).toBe(1.8);
    expect(() => extraireZip(zip('autre.xml', ''), 'parking.xml')).toThrow(/absent/);
    expect(() => extraireZip(Buffer.from('<html>panne</html>'), 'parking.xml')).toThrow(/illisible/);
  });
  it('fichier vide, en forte baisse ou au format changé : les dernières fiches valides restent', () => {
    const bonnes = [...Array.from({ length: 300 }, () => fiche()), fiche({ hauteur: null, ecartee: 'aucun moyen de paiement, sans doute réservé aux abonnés' })];
    expect(refusIndigo(bonnes, null)).toBeNull();
    expect(refusIndigo([], bonnes)).toMatch(/0 hauteurs/);
    expect(refusIndigo(bonnes.slice(70), bonnes)).toMatch(/230 hauteurs au lieu de 300/);
    expect(refusIndigo(bonnes.slice(0, 300), bonnes)).toMatch(/moyen de paiement/);
  });
});

describe('hors de Bordeaux', () => {
  it('un parking gris est complété, sans changer d’identifiant ni de nom', () => {
    const p = parking({ nom: 'Parking de la Bourse' });
    const r = rapprocher([p], [fiche({ lat: LAT + m(40) })]);
    expect(r.parkings).toMatchObject([{ id: p.id, nom: 'Parking de la Bourse', hauteur: h(1.9, 'indigo'), sources: [{ id: 'osm' }, { id: 'indigo' }] }]);
    expect(p.hauteur).toBeNull();
  });
  it('plus basse chez Indigo : elle l’emporte, avec les deux sources ; plus haute ou égale : rien ne change', () => {
    const p = parking({ hauteur: h(1.85) });
    expect(rapprocher([p], [fiche({ hauteur: h(1.8, 'indigo') })]).parkings[0].hauteur).toEqual({ ...h(1.8, 'indigo'), remarque: 'Les sources diffèrent : 1,85 m selon OpenStreetMap, 1,80 m selon Indigo. La plus basse est retenue.' });
    for (const v of [1.85, 1.9]) expect(rapprocher([p], [fiche({ hauteur: h(v, 'indigo') })]).parkings[0]).toBe(p);
  });
  it('une entrée plus basse reste la vraie limite', () => {
    const p = parking({ entrees: [{ lat: LAT, lon: LON, hauteur: 1.8, ref: 'node/1' }] });
    const [complet] = rapprocher([p], [fiche()]).parkings;
    expect(evaluerAcces(complet, 1850).statut).toBe('rouge');
    expect(hauteurFiche(complet, evaluerAcces(complet, 1850)).detail![0]).toBe('Parking : 1,90 m selon Indigo, hauteur non datée');
  });
  it('un autre exploitant dans OpenStreetMap : refusé, même avec le même nom ; Vinci Park est l’ancien nom d’Indigo', () => {
    const r = rapprocher([parking({ exploitant: 'Q-Park' })], [fiche()]);
    expect(r.parkings[0].hauteur).toBeNull();
    expect(r.douteux[0].raison).toBe('exploitant différent (Q-Park)');
    expect(rapprocher([parking({ exploitant: 'Vinci Park' })], [fiche()]).completes).toHaveLength(1);
  });
  it('de loin, le nom doit être confirmé', () => {
    const c = parking({ nom: 'Indigo Haussmann C&A', exploitant: 'Indigo' });
    expect(rapprocher([c], [fiche({ nom: 'Haussmann Galeries Lafayette', lat: LAT + m(126), capacite: 1152 })]).douteux[0].raison).toMatch(/trop loin/);
    const loin = fiche({ lat: LAT + m(150), capacite: 430 });
    expect(rapprocher([parking()], [loin]).completes).toHaveLength(0);
    expect(rapprocher([parking({ capacite: 436 })], [loin]).completes).toHaveLength(1);
    expect(rapprocher([parking({ exploitant: 'Indigo' })], [loin]).completes).toHaveLength(1);
  });
  it('parking sans nom dans OpenStreetMap : il faut une autre preuve, même tout près', () => {
    const essai = (o: Partial<Parking>, f: Partial<FicheIndigo> = {}) => rapprocher([parking({ nom: 'Parking', ...o })], [fiche({ nom: 'Kléber', lat: LAT + m(9), capacite: 300, ...f })]);
    expect(essai({}).completes).toHaveLength(0);
    expect(essai({}).douteux[0].raison).toBe('sans nom dans OSM, sans autre preuve');
    expect(essai({ capacite: 310 }).completes).toHaveLength(1);
    expect(essai({ exploitant: 'Vinci Park' }).completes).toHaveLength(1);
    expect(essai({ nom: 'Parking Indigo' }).completes).toHaveLength(1);
    expect(essai({ adresse: '12 bis avenue Kléber, Biarritz' }, { adresse: '14 Avenue Kleber, 64200 Biarritz' }).completes).toHaveLength(1);
    expect(essai({ adresse: '12 rue Gambetta, Biarritz' }, { adresse: '14 avenue Kléber, 64200 Biarritz' }).completes).toHaveLength(0);
  });
  it('nom trop courant, porté dans 3 endroits éloignés : une autre preuve au-delà de 50 m', () => {
    const ailleurs = [1, 2].map((i) => parking({ nom: 'Casino', lat: LAT + i }));
    const essai = (d: number, o: Partial<Parking> = {}, autres = ailleurs) => rapprocher([parking({ nom: 'Parking du Casino', ...o }), ...autres], [fiche({ nom: 'Casino', lat: LAT + m(d) })]);
    expect(essai(92).douteux[0].raison).toBe('nom trop courant, sans autre preuve');
    expect(essai(40).completes).toHaveLength(1);
    expect(essai(92, { exploitant: 'Indigo' }).completes).toHaveLength(1);
    // Porté dans deux endroits seulement, ou plusieurs fois dans la même ville : pas trop courant
    expect(essai(92, {}, ailleurs.slice(1)).completes).toHaveLength(1);
    expect(essai(92, {}, [1, 2].map((i) => parking({ nom: 'Casino', lat: LAT + m(1000 * i) }))).completes).toHaveLength(1);
  });
  it('« Montaigne surface » n’est pas le souterrain, même plus proche', () => {
    const r = rapprocher([parking({ nom: 'Souterrain Montaigne' })], [
      fiche({ nom: 'Montaigne surface', lat: LAT + m(20), hauteur: h(2, 'indigo') }),
      fiche({ nom: 'Montaigne', lat: LAT + m(50) }),
    ]);
    expect(r.completes.map((x) => x.fiche.nom)).toEqual(['Montaigne']);
  });
  it('réservé aux abonnés selon la Ville de Paris, ou sans moyen de paiement : pas de hauteur', () => {
    const p = parking();
    expect(rapprocher([p], [fiche()], [parking({ lat: LAT + m(30) })]).ecartes[0].raison).toMatch(/abonnés selon la Ville de Paris/);
    expect(rapprocher([p], [fiche()], [], new Set([p.id])).ecartes).toHaveLength(1);
    expect(rapprocher([p], [fiche({ hauteur: null, ecartee: 'aucun moyen de paiement, sans doute réservé aux abonnés' })]).parkings[0]).toBe(p);
  });
  it('une fiche écartée ne laisse pas son parking à la fiche voisine', () => {
    const r = rapprocher([parking()], [fiche({ hauteur: null, ecartee: 'hauteur de plus de 2 m' }), fiche({ nom: 'Halles', lat: LAT + m(10) })]);
    expect(r.completes).toHaveLength(0);
  });
  it('aucun parking n’est ajouté : les absents sont seulement listés', () => {
    const r = rapprocher([], [fiche()]);
    expect(r.parkings).toEqual([]);
    expect(r.absents).toHaveLength(1);
  });
  it('rien dans le rectangle de Bordeaux', () => {
    const r = rapprocher([parking(BX)], [fiche(BX)]);
    expect(r.completes).toHaveLength(0);
    expect(r.absents).toHaveLength(0);
  });
});

describe('à Bordeaux', () => {
  const nous = (o: Partial<Parking> = {}) => parking({ ...BX, nom: 'P3 Belcier - Gare Saint Jean', exploitant: 'Indigo', hauteur: h(1.88, 'bordeaux-metropole'), ...o });
  const indigo = (v: number, o: Partial<FicheIndigo> = {}) => fiche({ ...BX, nom: 'P3 - Gare Saint Jean Belcier', hauteur: h(v, 'indigo'), ...o });

  it('seulement une hauteur plus basse que la nôtre', () => {
    expect(abaisserBordeaux([nous()], [indigo(1.85)]).parkings[0].hauteur).toMatchObject({ std: 1.85, source: 'indigo', remarque: expect.stringContaining('1,88 m selon Bordeaux Métropole') });
    const p = nous();
    expect(abaisserBordeaux([p], [indigo(1.9)]).parkings[0]).toBe(p);
  });
  it('un parking gris reste gris, et rien n’est ajouté', () => {
    const gris = nous({ hauteur: null });
    expect(abaisserBordeaux([gris], [indigo(1.85), indigo(1.85, { nom: 'Ginko', lat: BX.lat + 0.01 })]).parkings).toEqual([gris]);
  });
  it('Indigo en panne : la hauteur déjà abaissée le reste, sauf si la nôtre est devenue plus basse', () => {
    const p = nous();
    const [avant] = abaisserBordeaux([p], [indigo(1.85)]).parkings;
    expect(reprendreIndigo([p], [avant])[0]).toEqual(avant);
    const plusBasse = { ...p, hauteur: h(1.8, 'bordeaux-metropole') };
    expect(reprendreIndigo([plusBasse], [avant])[0]).toBe(plusBasse);
  });
});

it('« selon Indigo, hauteur non datée »', () => {
  expect(selonHauteur('indigo')).toBe('selon Indigo, hauteur non datée');
  expect(selonHauteur('osm')).toBe('selon OpenStreetMap');
});

// Compléments de hauteurs (data/voitures-complements.csv), remplis à la main à
// partir des fiches constructeur, fusionnés avec les données Wikidata.
//
// Règles :
//  - seules les lignes avec une hauteur sont prises en compte, et elles doivent
//    citer leur source ;
//  - un modèle Wikidata décrit par une seule ligne reçoit cette hauteur (la plus
//    grande si Wikidata en a déjà une : prudence) ;
//  - un modèle décrit par plusieurs lignes (versions H1/H2/H3, courte/longue…)
//    donne une entrée par version ; l'entrée générique reste, sans hauteur ;
//  - une ligne sans élément Wikidata ajoute un modèle.
import type { Modele } from './traitement.ts';
import { HAUTEUR_MAX_MM, HAUTEUR_MIN_MM } from './traitement.ts';

export interface LigneComplement {
  numero: number; // ligne dans le fichier (pour les messages d'erreur)
  marque: string;
  modele: string;
  generation: string;
  anneeDebut: string;
  anneeFin: string;
  carrosserie: string;
  wikidata: string;
  hauteurMm: number | null;
  source: string;
  dateConsultation: string;
  remarque: string;
}

const COLONNES = [
  'marque',
  'modele',
  'generation',
  'annee_debut',
  'annee_fin',
  'carrosserie',
  'wikidata',
  'hauteur_mm',
  'source',
  'date_consultation',
  'remarque',
] as const;

/** Lit le CSV (UTF-8, point-virgule, BOM et fins de ligne Windows tolérés) */
export function lireComplements(texte: string): LigneComplement[] {
  const lignes = texte.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const entete = lignes[0].split(';').map((c) => c.trim().replace(/^"|"$/g, ''));
  const manquantes = COLONNES.filter((c) => !entete.includes(c));
  if (manquantes.length) throw new Error(`Colonnes manquantes dans le fichier de compléments : ${manquantes.join(', ')}`);
  const i = Object.fromEntries(COLONNES.map((c) => [c, entete.indexOf(c)])) as Record<(typeof COLONNES)[number], number>;

  const res: LigneComplement[] = [];
  lignes.slice(1).forEach((brute, k) => {
    if (!brute.trim()) return;
    const v = brute.split(';').map((c) => c.trim().replace(/^"|"$/g, ''));
    const h = v[i.hauteur_mm]?.replace(/\s/g, '');
    res.push({
      numero: k + 2,
      marque: v[i.marque] ?? '',
      modele: v[i.modele] ?? '',
      generation: v[i.generation] ?? '',
      anneeDebut: v[i.annee_debut] ?? '',
      anneeFin: v[i.annee_fin] ?? '',
      carrosserie: v[i.carrosserie] ?? '',
      wikidata: (v[i.wikidata] ?? '').toUpperCase(),
      hauteurMm: h ? Number(h.replace(',', '.')) : null,
      source: v[i.source] ?? '',
      dateConsultation: v[i.date_consultation] ?? '',
      remarque: v[i.remarque] ?? '',
    });
  });
  return res;
}

/** Erreurs bloquantes pour les lignes remplies (hauteur saisie) */
export function verifierComplements(lignes: LigneComplement[]): string[] {
  const erreurs: string[] = [];
  for (const l of lignes) {
    if (l.wikidata && !/^Q\d+$/.test(l.wikidata)) erreurs.push(`ligne ${l.numero} : identifiant Wikidata invalide « ${l.wikidata} »`);
    if (l.hauteurMm == null) continue;
    const ou = `ligne ${l.numero} (${l.marque} ${l.modele} ${l.generation})`.replace(/\s+\)/, ')');
    if (!Number.isInteger(l.hauteurMm) || l.hauteurMm < HAUTEUR_MIN_MM || l.hauteurMm > HAUTEUR_MAX_MM)
      erreurs.push(`${ou} : hauteur « ${l.hauteurMm} » invalide (en mm, entre ${HAUTEUR_MIN_MM} et ${HAUTEUR_MAX_MM})`);
    if (!/^https?:\/\/\S+\.\S+/.test(l.source) || l.source.includes('…'))
      erreurs.push(`${ou} : source manquante (lien vers la fiche constructeur)`);
    if (!l.wikidata && !l.modele) erreurs.push(`${ou} : indique au moins le modèle ou l’élément Wikidata`);
  }
  return erreurs;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

/** Ce qui distingue une version des autres lignes du même modèle */
function libelleVersion(l: LigneComplement, groupe: LigneComplement[]): string {
  const carrosseriesDistinctes = new Set(groupe.map((g) => g.carrosserie)).size === groupe.length;
  if (carrosseriesDistinctes && l.carrosserie) return l.carrosserie;
  return l.remarque.split(',')[0].trim() || l.carrosserie || `ligne ${l.numero}`;
}

export function appliquerComplements(modeles: Modele[], lignes: LigneComplement[]): Modele[] {
  const parQid = new Map<string, LigneComplement[]>();
  for (const l of lignes) if (l.wikidata) (parQid.get(l.wikidata) ?? parQid.set(l.wikidata, []).get(l.wikidata)!).push(l);

  const res: Modele[] = [];
  const vus = new Set<string>();
  for (const m of modeles) {
    vus.add(m.id);
    const groupe = parQid.get(m.id);
    const remplies = groupe?.filter((l) => l.hauteurMm != null) ?? [];
    if (!groupe || !remplies.length) {
      res.push(m);
    } else if (groupe.length === 1) {
      const h = remplies[0].hauteurMm!;
      const plusHaute = m.hauteurMm == null || h >= m.hauteurMm;
      res.push({ ...m, hauteurMm: Math.max(h, m.hauteurMm ?? 0), source: plusHaute ? 'complement' : m.source });
    } else {
      res.push(m); // entrée générique, pour qui ne connaît pas sa version
      for (const l of remplies) {
        const version = libelleVersion(l, groupe);
        res.push({
          id: `${m.id}:${slug(version)}`,
          nom: `${m.nom} – ${version}`,
          marque: m.marque,
          hauteurMm: l.hauteurMm,
          source: 'complement',
        });
      }
    }
  }

  // Lignes sans élément Wikidata (ou élément absent de l'extraction) : nouveaux modèles
  for (const l of lignes) {
    if (l.hauteurMm == null || (l.wikidata && vus.has(l.wikidata))) continue;
    const nom = [l.marque, l.modele, l.generation].filter(Boolean).join(' ');
    const complet = l.carrosserie ? `${nom} – ${l.carrosserie}` : nom;
    res.push({
      id: l.wikidata || `complement:${slug(complet)}`,
      nom: complet,
      marque: l.marque || null,
      hauteurMm: l.hauteurMm,
      source: 'complement',
    });
  }
  return res;
}

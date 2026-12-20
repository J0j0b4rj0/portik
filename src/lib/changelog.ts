// Lecture de CHANGELOG.md (format Keep a Changelog).
// Partagé entre l'appli (écran « Nouveautés ») et le script des notes de Release.

export interface Section {
  titre: string;
  items: string[];
}

export interface Version {
  /** « 0.1.0 », ou « Non publié » */
  version: string;
  date: string | null;
  /** Paragraphe d'introduction sous le titre de version, s'il existe */
  resume: string | null;
  sections: Section[];
  /** Markdown brut du bloc (sans la ligne de titre), pour les notes de Release */
  brut: string;
}

/** Sections réservées à GitHub, masquées dans l'appli */
export const SECTIONS_TECHNIQUES = ['Technique'];
export const NON_PUBLIE = 'Non publié';

const TITRE_VERSION = /^## \[([^\]]+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/;

export function lireChangelog(md: string): Version[] {
  const versions: Version[] = [];
  let courante: Version | null = null;
  let section: Section | null = null;
  let lignes: string[] = [];

  const clore = () => {
    if (courante) courante.brut = lignes.join('\n').trim();
  };

  for (const ligne of md.replace(/\r\n/g, '\n').split('\n')) {
    const t = ligne.match(TITRE_VERSION);
    if (t) {
      clore();
      courante = { version: t[1], date: t[2] ?? null, resume: null, sections: [], brut: '' };
      versions.push(courante);
      section = null;
      lignes = [];
      continue;
    }
    if (!courante) continue;
    // Définitions de liens en bas de fichier : fin du dernier bloc
    if (/^\[[^\]]+\]:\s/.test(ligne)) continue;
    lignes.push(ligne);
    const s = ligne.match(/^### (.+?)\s*$/);
    if (s) {
      section = { titre: s[1], items: [] };
      courante.sections.push(section);
    } else if (/^[-*] /.test(ligne) && section) {
      section.items.push(ligne.slice(2).trim());
    } else if (/^\s{2,}\S/.test(ligne) && section?.items.length) {
      // Suite d'un élément de liste sur plusieurs lignes
      section.items[section.items.length - 1] += ' ' + ligne.trim();
    } else if (ligne.trim() && !section) {
      courante.resume = courante.resume ? `${courante.resume} ${ligne.trim()}` : ligne.trim();
    }
  }
  clore();
  return versions;
}

/** Compare deux versions « x.y.z » : négatif si a < b */
export function comparerVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

const estPubliee = (v: Version) => /^\d+\.\d+\.\d+$/.test(v.version);

/** Version limitée aux sections destinées aux utilisateurs */
export function pourUtilisateurs(v: Version): Version {
  return { ...v, sections: v.sections.filter((s) => !SECTIONS_TECHNIQUES.includes(s.titre) && s.items.length) };
}

/** Versions publiées, de la plus récente à la plus ancienne, jusqu'à la version courante incluse */
export function versionsPubliees(versions: Version[], actuelle: string): Version[] {
  return versions
    .filter((v) => estPubliee(v) && comparerVersions(v.version, actuelle) <= 0)
    .sort((a, b) => comparerVersions(b.version, a.version));
}

/** Versions apparues depuis la dernière vue (exclue) jusqu'à la version courante (incluse) */
export function nouveautesDepuis(versions: Version[], derniereVue: string, actuelle: string): Version[] {
  return versionsPubliees(versions, actuelle).filter((v) => comparerVersions(v.version, derniereVue) > 0);
}

// Section « Accès » de data/a-verifier-sur-le-terrain.md : écrite par la génération des données (en local),
// entre deux balises. Le reste du fichier, tenu à la main, n'est jamais touché.

export const DEBUT_ACCES = '<!-- début de la section Accès : écrite par npm run data:parkings, ne pas modifier à la main -->';
export const FIN_ACCES = '<!-- fin de la section Accès -->';

export interface DouteAcces {
  nom: string;
  id: string;
  raison: string;
}

const cellule = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** Ce qu'il faut vérifier sur place, selon le doute */
function question(raison: string): string {
  if (/^(ré)?ouverture annoncée/.test(raison)) return 'Le parking a-t-il ouvert ? Panneau à l’entrée, site de l’exploitant';
  if (/autocars/.test(raison)) return 'Une voiture peut-elle s’y garer ?';
  if (/même parking/.test(raison)) return 'Deux parkings, ou un seul ? Qui peut entrer ?';
  if (/^accès non précisé/.test(raison)) return 'Public ou privé ? Si privé : access=private dans OpenStreetMap';
  return 'Qui peut entrer : panneau à l’entrée, site de l’exploitant';
}

/** Contenu de la section : titre, explication et tableau des doutes (triés par nom) */
export function sectionAcces(doutes: DouteAcces[]): string {
  const lignes = [...doutes]
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.raison.localeCompare(b.raison, 'fr'))
    .map((d) => `| ${cellule(d.nom)} (${d.id}) | ${cellule(d.raison)} | ${question(d.raison)} |`);
  return [
    DEBUT_ACCES,
    '## Accès',
    '',
    'Écrite par `npm run data:parkings` (en local) d’après les règles de `src/lib/restriction.ts` : elle suit les',
    'sources, une ligne disparaît quand la source ne dit plus la même chose. Un accès douteux ne donne pas',
    'd’étiquette (sauf « abonnés » d’après le seul type de tarif de Bordeaux Métropole), et le parking n’est',
    'jamais mis en avant comme le moins cher. Un parking connu d’OpenStreetMap seul, sans nom, exploitant, tarif,',
    'hauteur ni tag access, porte l’étiquette « accès non précisé » (peut-être privé).',
    '',
    ...(lignes.length
      ? ['| Parking | Selon les sources | À vérifier |', '|---|---|---|', ...lignes]
      : ['Aucun accès douteux dans les données.']),
    FIN_ACCES,
  ].join('\n');
}

/** Remplace la section entre les balises, ou l'ajoute à la fin du fichier */
export function remplacerSectionAcces(md: string, doutes: DouteAcces[]): string {
  const section = sectionAcces(doutes);
  const debut = md.indexOf(DEBUT_ACCES), fin = md.indexOf(FIN_ACCES);
  if (debut >= 0 && fin > debut) return md.slice(0, debut) + section + md.slice(fin + FIN_ACCES.length);
  return `${md.replace(/\s*$/, '')}\n\n${section}\n`;
}

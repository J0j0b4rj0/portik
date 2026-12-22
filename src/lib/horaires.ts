// Horaires d'ouverture au format OpenStreetMap (opening_hours) traduits en français.
// Seuls les cas simples sont traduits (jours, jours fériés, plages horaires) ; dès que
// le format sort de ce cadre (mois, semaines, lever du soleil, commentaires…), on
// renvoie null et l'appelant affiche le texte brut, plutôt que de risquer un contresens.

const JOURS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const NOMS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « 04:30 » → « 4 h 30 », « 05:00 » → « 5 h », « 24:00 » → « minuit » */
function heure(h: number, min: number): string {
  if ((h === 24 || h === 0) && min === 0) return 'minuit';
  return min ? `${h} h ${String(min).padStart(2, '0')}` : `${h} h`;
}

/** « Mo-Fr,PH » → « Du lundi au vendredi et jours fériés » ; null si non reconnu */
function jours(selecteur: string): string | null {
  const morceaux: string[] = [];
  let ferie = false;
  for (const m of selecteur.split(',')) {
    if (m === 'PH') {
      ferie = true;
      continue;
    }
    const plage = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(m);
    if (!plage) return null;
    const a = JOURS.indexOf(plage[1]);
    const b = plage[2] ? JOURS.indexOf(plage[2]) : a;
    if (a === b) morceaux.push(NOMS[a]);
    // Toute la semaine, quel que soit le jour de départ (« Mo-Su », « Su-Sa »)
    else if ((b - a + 7) % 7 === 6) morceaux.push('tous les jours');
    else morceaux.push(`du ${NOMS[a]} au ${NOMS[b]}`);
  }
  if (!morceaux.length && !ferie) return null;
  if (ferie) morceaux.push(morceaux.length ? 'jours fériés' : 'les jours fériés');
  const texte = morceaux.length > 1 ? `${morceaux.slice(0, -1).join(', ')} et ${morceaux.at(-1)}` : morceaux[0];
  return majuscule(texte);
}

/** « 08:00-12:00,14:00-18:00 » → « 8 h – 12 h, 14 h – 18 h » ; null si non reconnu */
function plages(texte: string): string | null {
  if (texte === 'off' || texte === 'closed') return 'fermé';
  const res: string[] = [];
  for (const p of texte.split(/\s*,\s*/)) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(p);
    if (!m) return null;
    const [h1, m1, h2, m2] = m.slice(1).map(Number);
    if (h1 > 24 || h2 > 48 || m1 > 59 || m2 > 59) return null;
    // Journée entière : « 00:00-24:00 », « 00:00-00:00 », « 00:00-23:59 »
    if (h1 === 0 && m1 === 0 && ((h2 % 24 === 0 && m2 === 0) || (h2 === 23 && m2 === 59))) {
      res.push('24 h/24');
      continue;
    }
    res.push(`${heure(h1, m1)} – ${heure(h2 % 24, m2)}`);
  }
  return res.join(', ');
}

/**
 * Horaires lisibles, une ligne par règle : « Mo-Su 04:30-24:00 » → [« Tous les jours, 4 h 30 – minuit »].
 * null quand le format est trop complexe pour être traduit sans risque.
 */
export function formatHoraires(brut: string | null | undefined): string[] | null {
  const texte = brut?.trim();
  if (!texte) return null;
  if (texte === '24/7') return ['24 h/24, 7 j/7'];
  if (texte === 'closed' || texte === 'off') return ['Fermé'];
  // Règles séparées par « ; » ou par « , » suivie d'un jour (règle additionnelle)
  const regles = texte.split(/\s*;\s*|,\s+(?=[A-Za-z])/).filter(Boolean);
  const lignes: string[] = [];
  for (const r of regles) {
    const m = /^(?:([A-Za-z,-]+)\s+)?(.+)$/.exec(r);
    if (!m) return null;
    const [, selecteur, heures] = m;
    const quand = selecteur ? jours(selecteur) : 'Tous les jours';
    const quoi = plages(heures);
    if (!quand || !quoi) return null;
    lignes.push(`${quand}, ${quoi}`);
  }
  return lignes.length ? lignes : null;
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  comparerVersions,
  lireChangelog,
  nouveautesDepuis,
  pourUtilisateurs,
  versionsPubliees,
} from '../src/lib/changelog.ts';

const MD = `# Journal

Intro générale.

## [Non publié]

### Ajouté

- Truc à venir.

## [0.2.0] - 2027-01-15

Le garage arrive.

### Ajouté

- Mon garage.
- Code couleur sur
  plusieurs lignes.

### Technique

- Refonte interne.

## [0.1.0] - 2026-12-20

### Ajouté

- Carte.

[Non publié]: https://example.org/compare
[0.1.0]: https://example.org/v0.1.0
`;

describe('lireChangelog', () => {
  const v = lireChangelog(MD);

  it('lit les versions, dates et résumés', () => {
    expect(v.map((x) => [x.version, x.date])).toEqual([
      ['Non publié', null],
      ['0.2.0', '2027-01-15'],
      ['0.1.0', '2026-12-20'],
    ]);
    expect(v[1].resume).toBe('Le garage arrive.');
  });

  it('regroupe les éléments par section, y compris sur plusieurs lignes', () => {
    expect(v[1].sections).toEqual([
      { titre: 'Ajouté', items: ['Mon garage.', 'Code couleur sur plusieurs lignes.'] },
      { titre: 'Technique', items: ['Refonte interne.'] },
    ]);
  });

  it('garde le markdown brut sans les liens de bas de page', () => {
    expect(v[2].brut).toBe('### Ajouté\n\n- Carte.');
  });

  it('masque la section Technique pour les utilisateurs', () => {
    expect(pourUtilisateurs(v[1]).sections.map((s) => s.titre)).toEqual(['Ajouté']);
  });
});

describe('versions', () => {
  const v = lireChangelog(MD);

  it('compare les numéros', () => {
    expect(comparerVersions('0.10.0', '0.9.1')).toBeGreaterThan(0);
    expect(comparerVersions('1.0.0', '1.0.0')).toBe(0);
    expect(comparerVersions('0.1.0', '0.2.0')).toBeLessThan(0);
  });

  it('ne liste que les versions publiées jusqu’à la version courante', () => {
    expect(versionsPubliees(v, '0.1.0').map((x) => x.version)).toEqual(['0.1.0']);
    expect(versionsPubliees(v, '0.2.0').map((x) => x.version)).toEqual(['0.2.0', '0.1.0']);
  });

  it('donne les nouveautés depuis la dernière version vue', () => {
    expect(nouveautesDepuis(v, '0.1.0', '0.2.0').map((x) => x.version)).toEqual(['0.2.0']);
    expect(nouveautesDepuis(v, '0.2.0', '0.2.0')).toEqual([]);
  });
});

describe('CHANGELOG.md du dépôt', () => {
  const versions = lireChangelog(readFileSync('CHANGELOG.md', 'utf8'));
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

  it('contient la version de package.json, avec une date', () => {
    const v = versions.find((x) => x.version === pkg.version);
    expect(v, `version ${pkg.version} absente du CHANGELOG`).toBeDefined();
    expect(v!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('a du contenu pour chaque version publiée', () => {
    for (const v of versionsPubliees(versions, pkg.version)) expect(v.sections.length, v.version).toBeGreaterThan(0);
  });
});

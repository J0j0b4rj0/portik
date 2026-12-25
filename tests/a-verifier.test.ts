import { describe, expect, it } from 'vitest';
import { DEBUT_ACCES, FIN_ACCES, remplacerSectionAcces } from '../scripts/parkings/a-verifier.ts';

const MANUEL = '# À vérifier sur le terrain\n\n## Tarifs\n\n| a | b |\n|---|---|\n| P4 Belcier | 144 € |\n';
const silo = { nom: 'Silo', id: 'osm:way/1143853792', raison: 'accès sur autorisation selon OpenStreetMap (access=permit, way/1143853792)' };

describe('section « Accès » de la liste à vérifier', () => {
  it('ajoutée à la fin, sans toucher la partie tenue à la main', () => {
    const md = remplacerSectionAcces(MANUEL, [silo]);
    expect(md.startsWith(MANUEL.trimEnd())).toBe(true);
    expect(md).toContain(DEBUT_ACCES);
    expect(md).toContain('| Silo (osm:way/1143853792) | accès sur autorisation selon OpenStreetMap (access=permit, way/1143853792) | Qui peut entrer : panneau à l’entrée, site de l’exploitant |');
    expect(md.trimEnd().endsWith(FIN_ACCES)).toBe(true);
  });

  it('remplacée à la génération suivante, le reste du fichier intact', () => {
    const avant = remplacerSectionAcces(MANUEL, [silo]) + '\n## Notes ajoutées à la main\n';
    const apres = remplacerSectionAcces(avant, []);
    expect(apres).not.toContain('Silo');
    expect(apres).toContain('Aucun accès douteux dans les données.');
    expect(apres.startsWith(MANUEL.trimEnd())).toBe(true);
    expect(apres).toContain('## Notes ajoutées à la main');
    expect(remplacerSectionAcces(apres, [])).toBe(apres);
  });

  it('un accès non précisé demande si le parking est public, avec son lien OpenStreetMap', () => {
    const raison = 'accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/155843920)';
    const md = remplacerSectionAcces(MANUEL, [{ nom: 'Parking', id: 'osm:way/155843920', raison }]);
    expect(md).toContain(`| Parking (osm:way/155843920) | ${raison} | Public ou privé ? Si privé : access=private dans OpenStreetMap |`);
  });

  it('une réouverture à vérifier demande si le parking a ouvert', () => {
    const md = remplacerSectionAcces(MANUEL, [{ nom: 'Parc Relais Arlac', id: 'bm:269', raison: 'réouverture annoncée fin 2026, sans confirmation : « … »' }]);
    expect(md).toContain('| Le parking a-t-il ouvert ? Panneau à l’entrée, site de l’exploitant |');
  });
});

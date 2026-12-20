import { defineConfig } from 'vitest/config';

// Configuration de test séparée : les tests portent sur la logique pure
// (hauteurs, fusion des sources), sans Svelte ni PWA.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});

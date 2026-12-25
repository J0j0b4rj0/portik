import { mount } from 'svelte';
import App from './App.svelte';
import { initialiserMisesAJour } from './lib/miseAJour.svelte.ts';
import { initialiserCompteOsm } from './lib/osm/compteOsm.svelte.ts';
import './app.css';

initialiserMisesAJour();
// Mode test OSM (paramètre caché) et retour de connexion : l'adresse est nettoyée dès le démarrage
initialiserCompteOsm();

export default mount(App, { target: document.getElementById('app')! });

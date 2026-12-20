import { mount } from 'svelte';
import App from './App.svelte';
import { initialiserMisesAJour } from './lib/miseAJour.svelte.ts';
import './app.css';

initialiserMisesAJour();

export default mount(App, { target: document.getElementById('app')! });

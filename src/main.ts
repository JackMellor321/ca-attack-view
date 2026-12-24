import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app element');

// The build puts the start page's HTML here for search engines. The app replaces it.
target.replaceChildren();

export default mount(App, { target });

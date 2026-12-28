import { createRoot } from 'react-dom/client';
import { App } from './app.jsx';
import { APERCU, demarrer } from './magasin.js';
import './style.css';

createRoot(document.getElementById('racine')).render(<App />);
demarrer();
if (!APERCU && import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

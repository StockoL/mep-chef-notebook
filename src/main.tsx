import { render } from 'preact';
import { isReadOnlyError } from './data/db';
import { applyHandover } from './data/handover';
import { startData } from './data/startup';
import { showMessage } from './ui/components/UndoBar';
import { setUpServiceWorker } from './pwa';
import { App } from './ui/app';
// Vite sees a CSS import, bundles the stylesheet and adds a <link> to the page.
import './styles/main.css';

// The one place the app touches the page: find #app and let Preact own it.
const root = document.getElementById('app');
if (!root) throw new Error('#app is missing from index.html');

// A copy handed to another device opens read-only (DECISION 71).
applyHandover();
// A change refused because of that says why, wherever it came from.
window.addEventListener('unhandledrejection', (event) => {
  if (isReadOnlyError(event.reason)) {
    event.preventDefault();
    showMessage('This copy is read-only: your notebook moved to another device.');
  }
});

render(<App />, root);

// After the first paint: make sure built-in rows exist and ask for
// persistent storage, then register the service worker for offline use.
void startData();
setUpServiceWorker();

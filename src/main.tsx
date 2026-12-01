import { render } from 'preact';
import { App } from './App';
import { startNotebook } from './app/notebook';
import { setUpServiceWorker } from './platform/serviceWorker';
// Vite bundles the stylesheet and adds a <link> to the page.
import './styles/main.css';

async function start() {
  const root = document.getElementById('app')!;
  try {
    await startNotebook();
  } catch (error) {
    // Never a blank screen: say what happened and what to do.
    root.innerHTML = '';
    const message = document.createElement('p');
    message.className = 'start-error';
    message.textContent = `Gus couldn’t open its notebook on this device (${error instanceof Error ? error.message : 'unknown error'}). Close other Gus tabs and try again.`;
    root.append(message);
    return;
  }
  render(<App />, root);
  setUpServiceWorker();
}

void start();

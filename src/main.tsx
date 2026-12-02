import { render } from 'preact';
import { App } from './App';
import { recoverImportRuns } from './app/migration/importMepBackup';
import { notebook, startNotebook } from './app/notebook';
import { setUpServiceWorker } from './platform/serviceWorker';
import { trackInputModality } from './ui/inputModality';
import { installEntrances } from './ui/motion/entrances';
import { installScrollMemory } from './ui/scrollMemory';
import { applyShellExperiments } from './ui/shell/shellExperiments';
// Vite bundles the stylesheet and adds a <link> to the page.
import './styles/main.css';

async function start() {
  const root = document.getElementById('app')!;
  try {
    await startNotebook();
    // An import interrupted last time is finished or undone before anything else (GUS_MIGRATION §8.4).
    await recoverImportRuns(notebook);
  } catch (error) {
    // Never a blank screen: say what happened and what to do.
    root.innerHTML = '';
    const message = document.createElement('p');
    message.className = 'start-error';
    message.textContent = `Gus couldn’t open its notebook on this device (${error instanceof Error ? error.message : 'unknown error'}). Close other Gus tabs and try again.`;
    root.append(message);
    return;
  }
  trackInputModality();
  installScrollMemory();
  // Testing builds only: the safe-area investigation's opt-in experiments.
  applyShellExperiments();
  installEntrances();
  render(<App />, root);
  setUpServiceWorker();
}

void start();

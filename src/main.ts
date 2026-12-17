/**
 * Point d'entrée du client PROJECT STRIKE.
 */
import './client/styles.css';
import { Game } from './client/game';
import { mountUi } from './client/ui';
import { loadSettings } from './client/settings';

function fail(msg: string) {
  const el = document.getElementById('loading');
  if (el) {
    el.classList.add('error');
    el.querySelector('p')!.textContent = msg;
  }
}

function boot() {
  const root = document.getElementById('app')!;
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2') && !probe.getContext('webgl')) {
    fail('WebGL n’est pas disponible sur ce navigateur. Activez l’accélération matérielle ou essayez un autre navigateur.');
    return;
  }
  try {
    const game = new Game(root, loadSettings());
    mountUi(root, game);
    document.getElementById('loading')?.remove();
    (window as any).__strike = game; // accès console pour le débogage
  } catch (e) {
    console.error(e);
    fail(`Erreur au démarrage : ${(e as Error).message}`);
  }
}

window.addEventListener('error', (e) => fail(`Erreur : ${e.message}`));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

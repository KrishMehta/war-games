import './style.css';
import { trackArt } from './art';

const loader = document.getElementById('loader')!;
const label = document.getElementById('load-state')!;
const canvas = document.getElementById('vista') as HTMLCanvasElement;
let ratio = 0;
function progress(next: number) {
  ratio = Math.max(next, ratio);
  document.getElementById('bar')!.style.width = Math.min(100, ratio * 100) + '%';
  if (ratio > 0.85) label.textContent = 'Saddling Tairn';
}

function fail(message: string) {
  loader.hidden = false;
  label.textContent = message;
  document.getElementById('retry')!.hidden = false;
}

canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  fail('The graphics device stopped responding. Your journal is safe.');
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
window.addEventListener('vite:preloadError', () => fail('The connection was interrupted. Reload to recover.'));

async function start() {
  if (!document.createElement('canvas').getContext('webgl2')) {
    fail('War Games needs WebGL 2. Use a recent browser with hardware acceleration.');
    return;
  }
  trackArt(n => progress(0.08 + n * 0.61));
  progress(0.04);
  const { createGame } = await import('./game');
  await createGame(canvas, progress);
  trackArt();
  progress(1);
  loader.hidden = true;
}

start().catch(e => {
  console.error(e);
  fail('Could not load the flight. Check your connection and try again.');
});

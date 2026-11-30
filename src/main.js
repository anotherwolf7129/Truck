import { Game } from './Game.js';
import { TRAILERS, DEFAULT_TRAILER, getTrailer } from './physics/Trailers.js';
import { checkpointButtons, bindCheckpoints } from './ui/Checkpoints.js';
import './ui/style.css';

const canvas = document.getElementById('view');
const hudRoot = document.getElementById('hud-root');
const loading = document.getElementById('loading');
const startScreen = document.getElementById('start-screen');
const startButton = document.getElementById('start-button');
const picker = document.getElementById('trailer-picker');
const checkpointPicker = document.getElementById('checkpoint-picker');

/** Keeps a choice in the address bar, so a reload or a shared link keeps it. */
function setParam(name, value, fallback) {
  const url = new URL(window.location);
  if (value === fallback) url.searchParams.delete(name);
  else url.searchParams.set(name, value);
  window.history.replaceState({}, '', url);
}

/**
 * The yard: one card per trailer, and picking one rebuilds the combination.
 *
 * Swapping trailers is not a cosmetic choice -- it changes the number of rigid
 * bodies, the number of axles, the length of the whole thing and how many
 * engines are pushing it -- so choosing here rather than mid-move is deliberate.
 */
function buildPicker(game, selected) {
  picker.innerHTML = TRAILERS.map((t) => `
    <button class="trailer-card${t.id === selected ? ' selected' : ''}" data-id="${t.id}">
      <b>${t.name}</b>
      <span class="trailer-summary">${t.summary}</span>
      <span class="trailer-blurb">${t.blurb}</span>
    </button>
  `).join('');

  for (const card of picker.querySelectorAll('.trailer-card')) {
    card.addEventListener('click', () => {
      const id = card.dataset.id;
      game.setTrailer(id);
      for (const other of picker.querySelectorAll('.trailer-card')) {
        other.classList.toggle('selected', other === card);
      }
      setParam('trailer', id, null);
    });
  }
}

/** Where on the route to pick the move up. The whole move is the default. */
function buildCheckpointPicker(game) {
  const render = () => {
    checkpointPicker.innerHTML = checkpointButtons(game.route.checkpoints, game.checkpoint.id);
    bindCheckpoints(checkpointPicker, (id) => {
      game.restartFrom(id);
      setParam('from', id, 'start');
      render();
    });
  };
  render();
}

async function boot() {
  const params = new URLSearchParams(window.location.search);
  const trailer = getTrailer(params.get('trailer') ?? DEFAULT_TRAILER).id;
  const checkpoint = params.get('from') ?? 'start';

  let game;
  try {
    game = new Game(canvas, hudRoot, { trailer, checkpoint });
  } catch (err) {
    loading.innerHTML = `<div class="fatal"><h2>Failed to start</h2><pre>${
      String(err && err.stack ? err.stack : err)
    }</pre></div>`;
    throw err;
  }

  loading.style.display = 'none';
  startScreen.classList.add('visible');
  buildPicker(game, trailer);
  buildCheckpointPicker(game);

  const begin = () => {
    startScreen.classList.remove('visible');
    // This click (or Enter) is the user gesture the browser requires before it
    // will hand over a running AudioContext, so the sound is built here rather
    // than alongside the rest of the game.
    game.attachAudio();
    game.start();
    canvas.focus();
  };
  startButton.addEventListener('click', begin);
  window.addEventListener('keydown', function once(e) {
    if (e.code === 'Enter') {
      window.removeEventListener('keydown', once);
      begin();
    }
  });

  // Expose for debugging from the console.
  window.game = game;
}

boot();

/**
 * Entry point for MOTO RUSH LIVE — TikTok Live Interactive Motorcycle Race.
 * Supports URL query params for OBS Browser Source:
 *   /?obs=1&layout=vertical&ws=ws://localhost:21213&user=ten_kenh
 */

import './styles/tokens.css';
import './styles/app.css';

import { AudioEngine } from './race/AudioEngine.js';
import { RaceEngine } from './race/RaceEngine.js';
import { TrackRenderer } from './race/TrackRenderer.js';
import { TikTokConnector } from './race/TikTokConnector.js';
import { UIController } from './race/UIController.js';

const params = new URLSearchParams(window.location.search);
const initialOpts = {
  obs: params.get('obs') === '1' || params.get('clean') === '1',
  layout: params.get('layout') || (window.innerWidth < 760 ? 'vertical' : 'wide'),
  ws: params.get('ws') || '',
  user: params.get('user') || '',
};

const audio = new AudioEngine();
let ui = null;
let renderer = null;

const engine = new RaceEngine({
  audio,
  onStateChange: () => ui?.syncState(),
  onFeedEvent: (ev) => ui?.pushFeedEvent(ev),
  onWinner: () => {
    renderer?.spawnFireworksBurst();
    renderer?.spawnFireworksBurst();
    ui?.syncState();
    if (ui?.activeTab === 'settings') ui._renderDockBody();
  },
});

const connector = new TikTokConnector({
  onGift: (gift) => engine.handleGift(gift),
  onStatusChange: (info) => ui?.updateWsStatus(info),
});

const rootEl = document.getElementById('app');
ui = new UIController({
  rootEl,
  raceEngine: engine,
  audioEngine: audio,
  connector,
  initialOpts,
});

renderer = new TrackRenderer(ui.canvas, engine);
window.addEventListener('resize', () => renderer.resize());

// Expose clean diagnostics handle for testing
window.__MOTO_RUSH__ = { engine, ui, renderer, connector };

// Main 60 FPS Animation & Telemetry Loop
let lastTime = performance.now();
let uiSyncAccum = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  engine.update(dt);
  renderer.render(dt);

  uiSyncAccum += dt;
  if (uiSyncAccum >= 0.14) {
    uiSyncAccum = 0;
    ui.syncState();
  }
}

requestAnimationFrame(tick);

import './styles.css';
import type { RaceSnapshot } from '@race/shared';
import { parseOverlayConfig } from './config.js';
import { OverlayHud } from './hud.js';
import { RaceRenderer, type RendererMetrics } from './renderer.js';
import { SoundEngine } from './sound.js';
import { RaceSnapshotClient, type ConnectionState } from './wsClient.js';

interface OverlayDebugHandle {
  connectionState: ConnectionState;
  lastSnapshot: RaceSnapshot | null;
  getMetrics: () => RendererMetrics;
}

declare global {
  interface Window {
    __RACE_OVERLAY_STATE__?: OverlayDebugHandle;
  }
}

async function bootstrap(): Promise<void> {
  const cfg = parseOverlayConfig();
  document.body.dataset['bg'] = cfg.bg;

  const stage = document.getElementById('stage')!;
  const canvasMount = document.getElementById('canvas-mount')!;
  const hudLayer = document.getElementById('hud-layer')!;

  stage.dataset['layout'] = cfg.layout;
  stage.style.width = `${cfg.width}px`;
  stage.style.height = `${cfg.height}px`;

  const fitStage = (): void => {
    const scale = Math.min(window.innerWidth / cfg.width, window.innerHeight / cfg.height);
    stage.style.transform = `scale(${scale})`;
  };
  fitStage();
  window.addEventListener('resize', fitStage);

  const sound = new SoundEngine(cfg.sound);
  const renderer = new RaceRenderer(cfg, sound);
  const hud = new OverlayHud(hudLayer);

  await renderer.init(canvasMount);

  const debugHandle: OverlayDebugHandle = {
    connectionState: 'connecting',
    lastSnapshot: null,
    getMetrics: () => renderer.getMetrics(),
  };
  window.__RACE_OVERLAY_STATE__ = debugHandle;

  const client = new RaceSnapshotClient(cfg.wsUrl, cfg.demoMode, {
    onConnectionChange: (state, detail) => {
      debugHandle.connectionState = state;
      hud.setConnectionState(state, detail);
    },
    onSnapshot: (snapshot) => {
      debugHandle.lastSnapshot = snapshot;
      renderer.ingestSnapshot(snapshot);
      hud.update(snapshot);
    },
  });
  client.start();

  window.addEventListener('beforeunload', () => {
    client.stop();
    renderer.destroy();
    sound.destroy();
  });
}

void bootstrap();

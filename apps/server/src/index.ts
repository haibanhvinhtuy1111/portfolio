import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { WebSocket, WebSocketServer } from 'ws';
import { encode } from '@msgpack/msgpack';
import { DEFAULT_GIFT_CONFIG, RaceEngine, SERVER_TICK_MS } from '@race/shared';
import { SimulatorSource } from './sources/SimulatorSource.js';

const PORT = Number(process.env['PORT'] ?? 3001);
const HOST = process.env['HOST'] ?? '0.0.0.0';

async function bootstrap(): Promise<void> {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  const engine = new RaceEngine({
    config: DEFAULT_GIFT_CONFIG,
    hooks: {
      onMatchComplete: (payload) => {
        app.log.info(
          {
            matchId: payload.matchId,
            winner: payload.podium[0]?.nickname ?? 'N/A',
            diamonds: payload.matchDiamonds,
          },
          'Match completed',
        );
      },
    },
  });

  const source = new SimulatorSource({
    mode: process.env['SIM_MODE'] === 'burst' ? 'burst' : 'normal',
    autoLobbyFill: process.env['SIM_AUTO_START'] !== '0',
  });

  app.get('/api/health', async () => {
    const snap = engine.getSnapshot();
    return {
      ok: true,
      stage: 'M1-engine',
      phase: snap.phase,
      matchId: snap.matchId,
      cars: snap.cars.length,
      queue: snap.queue.length,
      source: source.getStatus(),
      diagnostics: engine.getDiagnostics(),
    };
  });

  app.get('/api/snapshot', async () => engine.getSnapshot());

  await app.listen({ port: PORT, host: HOST });

  const wss = new WebSocketServer({ server: app.server, path: '/ws' });
  wss.on('connection', (socket) => {
    // Immediate snapshot on connect so F5 refresh restores exact mid-race state instantly
    socket.send(encode(engine.getSnapshot()));
  });

  const tickInterval = setInterval(() => {
    engine.tick(SERVER_TICK_MS, Date.now());
    if (wss.clients.size === 0) return;
    const payload = encode(engine.getSnapshot());
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }, SERVER_TICK_MS);

  await source.start({
    onGift: (gift) => {
      engine.enqueueGift(gift);
    },
    onEngagement: (ev) => {
      engine.handleEngagement(ev);
    },
    onStatusChange: (status, detail) => {
      app.log.info({ status, detail }, 'GiftSource status');
    },
  });

  const shutdown = async (): Promise<void> => {
    clearInterval(tickInterval);
    await source.stop();
    wss.close();
    await app.close();
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void bootstrap();

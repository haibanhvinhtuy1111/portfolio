import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { WebSocketServer } from 'ws';
import { encode } from '@msgpack/msgpack';
import { DEFAULT_GIFT_CONFIG } from '@race/shared';
import { SimulatorSource } from './sources/SimulatorSource.js';

const PORT = Number(process.env['PORT'] ?? 3001);
const HOST = process.env['HOST'] ?? '0.0.0.0';

async function bootstrap(): Promise<void> {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  const source = new SimulatorSource({
    mode: process.env['SIM_MODE'] === 'burst' ? 'burst' : 'normal',
    autoLobbyFill: process.env['SIM_AUTO_START'] !== '0',
  });

  app.get('/api/health', async () => ({
    ok: true,
    stage: 'M0-scaffold',
    source: source.getStatus(),
    tiers: DEFAULT_GIFT_CONFIG.byDiamondTier.length,
  }));

  await app.listen({ port: PORT, host: HOST });

  const wss = new WebSocketServer({ server: app.server, path: '/ws' });
  wss.on('connection', (socket) => {
    socket.send(
      encode({
        type: 'hello',
        stage: 'M0',
        serverTime: Date.now(),
      }),
    );
  });

  await source.start({
    onGift: (gift) => {
      app.log.info(
        { user: gift.uniqueId, gift: gift.giftName, repeat: gift.repeatCount, end: gift.repeatEnd },
        'Simulated gift received',
      );
    },
    onEngagement: (ev) => {
      app.log.debug({ type: ev.type, count: ev.count, viewers: ev.viewerCount }, 'Engagement');
    },
    onStatusChange: (status, detail) => {
      app.log.info({ status, detail }, 'GiftSource status');
    },
  });

  const shutdown = async (): Promise<void> => {
    await source.stop();
    wss.close();
    await app.close();
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void bootstrap();

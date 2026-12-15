import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { WebSocket, WebSocketServer } from 'ws';
import { encode } from '@msgpack/msgpack';
import { z } from 'zod';
import {
  GiftConfigSchema,
  RaceEngine,
  SERVER_TICK_MS,
  type ThemeId,
} from '@race/shared';
import { GiftConfigLoader } from './configLoader.js';
import { RaceDatabase } from './db/database.js';
import { renderWinnerOgPng } from './ogGenerator.js';
import type { GiftSource } from './sources/GiftSource.js';
import { SimulatorSource } from './sources/SimulatorSource.js';
import { TikTokLiveConnectorSource } from './sources/TikTokLiveConnectorSource.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

const PORT = Number(process.env['PORT'] ?? 3001);
const HOST = process.env['HOST'] ?? '0.0.0.0';
const ADMIN_TOKEN = process.env['ADMIN_TOKEN'] ?? 'change-me-admin-token';
const CONFIG_PATH = path.resolve(REPO_ROOT, process.env['GIFTS_CONFIG_PATH'] ?? 'config/gifts.json');
const DB_PATH = path.resolve(REPO_ROOT, process.env['SQLITE_PATH'] ?? 'data/race.db');

const ControlActionSchema = z.object({
  action: z.enum(['start', 'pause', 'resume', 'reset', 'switch_source']),
  source: z.enum(['simulator', 'tiktok']).optional(),
  tiktokUsername: z.string().trim().max(64).optional(),
  fillBots: z.boolean().optional(),
});

const ThemeBodySchema = z.object({
  theme: z.enum(['neon', 'desert', 'snow']),
});

const BanBodySchema = z.object({
  uniqueId: z.string().trim().min(1).max(64),
  reason: z.string().trim().max(120).optional(),
});

const SimGiftBodySchema = z.object({
  burst: z.boolean().optional(),
  burstCount: z.number().int().min(10).max(500).optional(),
  uniqueId: z.string().trim().min(1).max(40).optional(),
  nickname: z.string().trim().min(1).max(40).optional(),
  giftName: z.string().trim().min(1).max(60).optional(),
  diamondCount: z.number().int().min(1).max(100_000).optional(),
  repeatCount: z.number().int().min(1).max(999).optional(),
});

function extractAdminToken(req: FastifyRequest): string {
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) return headerToken.trim();
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAdmin(req: FastifyRequest, reply: FastifyReply): boolean {
  if (extractAdminToken(req) !== ADMIN_TOKEN) {
    void reply.code(401).send({ ok: false, error: 'Unauthorized: invalid admin token' });
    return false;
  }
  return true;
}

async function bootstrap(): Promise<void> {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  // 1. Load & watch config/gifts.json for zero-restart hot-reload
  const configLoader = new GiftConfigLoader(CONFIG_PATH);
  const initialConfig = configLoader.loadInitial();

  // 2. Initialize SQLite database & 30-day data retention cleanup
  const db = new RaceDatabase(DB_PATH);
  const purgeRes = db.purgeExpiredData(initialConfig.raceRules.dataRetentionDays);
  app.log.info(purgeRes, '30-day retention cleanup completed');

  const savedTheme = db.getSetting('theme');
  const initialTheme: ThemeId =
    savedTheme === 'neon' || savedTheme === 'desert' || savedTheme === 'snow'
      ? savedTheme
      : ((process.env['DEFAULT_THEME'] as ThemeId | undefined) ?? 'neon');

  // 3. Server-authoritative 20Hz RaceEngine
  const engine = new RaceEngine({
    config: initialConfig,
    initialTheme,
    hooks: {
      isUserBanned: (userId, uniqueId) => db.isBanned(userId, uniqueId),
      onGiftSettled: (gift) => {
        db.recordSettledGift(gift);
      },
      onMatchComplete: (payload) => {
        db.recordMatchCompletion(payload);
        engine.setLeaderboards(db.getLeaderboard('daily', 10), db.getLeaderboard('weekly', 10));
        app.log.info(
          {
            matchId: payload.matchId,
            winner: payload.podium[0]?.nickname ?? 'N/A',
            diamonds: payload.matchDiamonds,
          },
          'Match persisted to SQLite',
        );
      },
    },
  });

  engine.setLeaderboards(db.getLeaderboard('daily', 10), db.getLeaderboard('weekly', 10));

  configLoader.watch({
    onReload: (nextCfg) => {
      engine.updateConfig(nextCfg);
      app.log.info({ version: nextCfg.version }, 'Hot-reloaded config/gifts.json');
    },
    onError: (err) => {
      app.log.error({ err: err.message }, 'Failed hot-reload config/gifts.json — keeping previous config');
    },
  });

  // Periodic 30-day retention purge every 6 hours
  const retentionTimer = setInterval(() => {
    const days = engine.getConfig().raceRules.dataRetentionDays;
    const stats = db.purgeExpiredData(days);
    app.log.info(stats, 'Scheduled retention purge');
  }, 6 * 60 * 60 * 1000);

  // 4. Pluggable GiftSource manager (SimulatorSource or TikTokLiveConnectorSource)
  let activeSource: GiftSource;
  let activeSimRef: SimulatorSource | null = null;
  let currentTikTokUser = process.env['TIKTOK_USERNAME'] ?? '';

  const startSource = async (kind: 'simulator' | 'tiktok', tiktokUser?: string): Promise<void> => {
    if (activeSource) {
      await activeSource.stop();
    }
    if (kind === 'tiktok') {
      currentTikTokUser = (tiktokUser ?? currentTikTokUser).replace(/^@+/, '').trim();
      activeSimRef = null;
      activeSource = new TikTokLiveConnectorSource({
        uniqueId: currentTikTokUser,
        signApiKey: process.env['TIKTOK_SIGN_API_KEY'],
        sessionCookie: process.env['TIKTOK_SESSION_COOKIE'],
      });
    } else {
      const sim = new SimulatorSource({
        mode: process.env['SIM_MODE'] === 'burst' ? 'burst' : 'normal',
        autoLobbyFill: process.env['SIM_AUTO_START'] !== '0',
      });
      activeSimRef = sim;
      activeSource = sim;
    }

    await activeSource.start({
      onGift: (gift) => {
        engine.enqueueGift(gift);
      },
      onEngagement: (ev) => {
        engine.handleEngagement(ev);
      },
      onStatusChange: (status, detail) => {
        app.log.info({ source: activeSource.kind, status, detail }, 'GiftSource status');
      },
    });
  };

  // ---- Public API Routes ----
  app.get('/api/health', async () => {
    const snap = engine.getSnapshot();
    return {
      ok: true,
      phase: snap.phase,
      matchId: snap.matchId,
      cars: snap.cars.length,
      queue: snap.queue.length,
      theme: snap.theme,
      paused: engine.isPaused(),
      source: {
        kind: activeSource?.kind ?? 'simulator',
        ...activeSource?.getStatus(),
      },
      diagnostics: engine.getDiagnostics(),
    };
  });

  app.get('/api/snapshot', async () => engine.getSnapshot());

  app.get('/api/config/public', async () => {
    const cfg = engine.getConfig();
    return {
      matchGoalDiamonds: cfg.matchGoalDiamonds,
      byDiamondTier: cfg.byDiamondTier,
      raceRules: cfg.raceRules,
      engagementHooks: cfg.engagementHooks,
    };
  });

  app.get('/api/leaderboard', async () => ({
    generatedAt: Date.now(),
    daily: db.getLeaderboard('daily', 20),
    weekly: db.getLeaderboard('weekly', 20),
    topGiftersDaily: db.getTopGifters('daily', 20),
    topGiftersWeekly: db.getTopGifters('weekly', 20),
    latestWinner: db.getLatestWinner(),
  }));

  app.get('/api/og/winner.png', async (_req, reply) => {
    const png = await renderWinnerOgPng(db.getLatestWinner());
    void reply
      .header('Content-Type', 'image/png')
      .header('Cache-Control', 'public, max-age=60')
      .send(png);
  });

  // ---- Token-Protected Admin Routes ----
  app.get('/api/admin/state', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const snap = engine.getSnapshot();
    return {
      ok: true,
      paused: engine.isPaused(),
      theme: engine.getTheme(),
      source: {
        kind: activeSource.kind,
        tiktokUsername: currentTikTokUser,
        ...activeSource.getStatus(),
      },
      config: engine.getConfig(),
      bans: db.listBannedUsers(),
      diagnostics: engine.getDiagnostics(),
      snapshotSummary: {
        matchId: snap.matchId,
        phase: snap.phase,
        phaseRemainingMs: snap.phaseRemainingMs,
        cars: snap.cars.length,
        queue: snap.queue.length,
        matchDiamonds: snap.matchDiamonds,
      },
      leaderboardDaily: db.getLeaderboard('daily', 10),
      leaderboardWeekly: db.getLeaderboard('weekly', 10),
    };
  });

  app.post('/api/admin/control', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const parsed = ControlActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: parsed.error.flatten() });
    }
    const { action, source, tiktokUsername, fillBots } = parsed.data;
    switch (action) {
      case 'start':
        engine.setPaused(false);
        engine.forceStartCountdown(fillBots ?? true);
        break;
      case 'pause':
        engine.setPaused(true);
        break;
      case 'resume':
        engine.setPaused(false);
        break;
      case 'reset':
        engine.setPaused(false);
        engine.resetToLobby();
        break;
      case 'switch_source':
        await startSource(source ?? 'simulator', tiktokUsername);
        break;
    }
    return { ok: true, phase: engine.getSnapshot().phase, paused: engine.isPaused() };
  });

  app.put('/api/admin/config', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const parsed = GiftConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: parsed.error.flatten() });
    }
    const saved = configLoader.saveConfig(parsed.data);
    engine.updateConfig(saved);
    return { ok: true, config: saved };
  });

  app.post('/api/admin/theme', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const parsed = ThemeBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: parsed.error.flatten() });
    }
    engine.setTheme(parsed.data.theme);
    db.setSetting('theme', parsed.data.theme);
    return { ok: true, theme: parsed.data.theme };
  });

  app.post('/api/admin/ban', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const parsed = BanBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: parsed.error.flatten() });
    }
    db.banUser(parsed.data.uniqueId, parsed.data.reason ?? 'Admin ban');
    return { ok: true, bans: db.listBannedUsers() };
  });

  app.delete('/api/admin/ban/:uniqueId', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const { uniqueId } = req.params as { uniqueId: string };
    db.unbanUser(uniqueId);
    return { ok: true, bans: db.listBannedUsers() };
  });

  app.post('/api/admin/simulate-gift', async (req, reply) => {
    if (!requireAdmin(req, reply)) return;
    const parsed = SimGiftBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: parsed.error.flatten() });
    }
    const body = parsed.data;
    if (body.burst) {
      const count = body.burstCount ?? 200;
      if (activeSimRef) {
        activeSimRef.triggerBurst(count, 1000);
      } else {
        for (let i = 0; i < count; i++) {
          const idx = (i % 8) + 1;
          engine.enqueueGift({
            source: 'admin',
            userId: `burst_u${idx}`,
            uniqueId: `burst_racer_${idx}`,
            nickname: `Burst #${idx}`,
            avatarUrl: '',
            giftId: '5655',
            giftName: 'Rose',
            diamondCount: 1,
            repeatCount: 1,
            giftType: 0,
            repeatEnd: true,
            msgId: `admin_burst_${Date.now()}_${i}`,
            timestamp: Date.now(),
          });
        }
      }
      return { ok: true, burstTriggered: count };
    }

    const uid = body.uniqueId ?? 'admin_vip';
    engine.enqueueGift({
      source: 'admin',
      userId: `adm_${uid}`,
      uniqueId: uid,
      nickname: body.nickname ?? uid,
      avatarUrl: '',
      giftId: `adm_${body.giftName ?? 'gift'}`,
      giftName: body.giftName ?? 'Rose',
      diamondCount: body.diamondCount ?? 1,
      repeatCount: body.repeatCount ?? 1,
      giftType: 0,
      repeatEnd: true,
      msgId: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
    });
    return { ok: true };
  });

  // ---- Production static mounts (when built dist directories exist) ----
  const overlayDist = path.join(REPO_ROOT, 'apps/overlay/dist');
  const adminDist = path.join(REPO_ROOT, 'apps/admin/dist');
  const webDist = path.join(REPO_ROOT, 'apps/web/dist');

  app.addHook('onSend', async (req, reply, payload) => {
    if (req.url.startsWith('/overlay') || req.url.startsWith('/admin')) {
      void reply.header('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    return payload;
  });

  if (fs.existsSync(overlayDist)) {
    await app.register(fastifyStatic, {
      root: overlayDist,
      prefix: '/overlay/',
      decorateReply: false,
    });
    app.get('/overlay', async (_req, reply) => reply.redirect('/overlay/'));
  }

  if (fs.existsSync(adminDist)) {
    await app.register(fastifyStatic, {
      root: adminDist,
      prefix: '/admin/',
      decorateReply: false,
    });
    app.get('/admin', async (_req, reply) => reply.redirect('/admin/'));
  }

  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
      decorateReply: false,
    });
  }

  await app.listen({ port: PORT, host: HOST });

  // 5. WebSocket MessagePack 20Hz broadcast server
  const wss = new WebSocketServer({ server: app.server, path: '/ws' });
  wss.on('connection', (socket) => {
    // Immediate authoritative snapshot on connect so F5 mid-race stays 100% synced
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

  const initialSourceKind = process.env['GIFT_SOURCE'] === 'tiktok' ? 'tiktok' : 'simulator';
  await startSource(initialSourceKind, currentTikTokUser);

  const shutdown = async (): Promise<void> => {
    clearInterval(tickInterval);
    clearInterval(retentionTimer);
    configLoader.stopWatching();
    if (activeSource) await activeSource.stop();
    wss.close();
    db.close();
    await app.close();
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void bootstrap();

import { decode } from '@msgpack/msgpack';
import type { RaceEngine, RaceSnapshot, RawGiftEvent } from '@race/shared';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'demo';

export interface SnapshotClientCallbacks {
  onSnapshot: (snapshot: RaceSnapshot) => void;
  onConnectionChange: (state: ConnectionState, detail: string) => void;
}

const DEMO_DRIVERS = [
  { id: 'demo_1', uniqueId: 'minh_r1m', nickname: 'Minh R1M' },
  { id: 'demo_2', uniqueId: 'linh_tokyo', nickname: 'Linh Tokyo' },
  { id: 'demo_3', uniqueId: 'tuan_z1000', nickname: 'Tuấn Z1000' },
  { id: 'demo_4', uniqueId: 'vy_speed', nickname: 'Vy Speed' },
  { id: 'demo_5', uniqueId: 'nam_ducati', nickname: 'Nam Ducati' },
  { id: 'demo_6', uniqueId: 'ngoc_thao', nickname: 'Ngọc Thảo' },
  { id: 'demo_7', uniqueId: 'bao_winner', nickname: 'Bảo Winner' },
  { id: 'demo_8', uniqueId: 'khanh_vlogs', nickname: 'Khánh Vlogs' },
];

const DEMO_GIFTS = [
  { giftId: '5655', giftName: 'Rose', diamondCount: 1 },
  { giftId: '5487', giftName: 'Finger Heart', diamondCount: 15 },
  { giftId: '5879', giftName: 'Doughnut', diamondCount: 55 },
  { giftId: '6267', giftName: 'Corgi', diamondCount: 299 },
  { giftId: '7934', giftName: 'Galaxy', diamondCount: 1000 },
  { giftId: '5827', giftName: 'Whale Diving', diamondCount: 2150 },
  { giftId: '6369', giftName: 'Lion', diamondCount: 5000 },
];

/**
 * Connects to the authoritative Race Server over binary MessagePack WebSocket
 * with automatic exponential backoff reconnect.
 *
 * When running on static hosting (no WS backend) and demoMode !== 'off',
 * gracefully falls back to an offline local RaceEngine demo so preview links stay alive.
 */
export class RaceSnapshotClient {
  private readonly wsUrl: string;
  private readonly demoMode: 'auto' | 'force' | 'off';
  private readonly callbacks: SnapshotClientCallbacks;

  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private attempts = 0;
  private stopped = false;

  // Optional offline demo fallback
  private demoEngine: RaceEngine | null = null;
  private demoTickTimer: number | null = null;
  private demoGiftTimer: number | null = null;
  private demoMsgSeq = 1;

  constructor(
    wsUrl: string,
    demoMode: 'auto' | 'force' | 'off',
    callbacks: SnapshotClientCallbacks,
  ) {
    this.wsUrl = wsUrl;
    this.demoMode = demoMode;
    this.callbacks = callbacks;
  }

  start(): void {
    this.stopped = false;
    if (this.demoMode === 'force') {
      this.startOfflineDemo();
      return;
    }
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopOfflineDemo();
  }

  private connect(): void {
    if (this.stopped) return;
    this.callbacks.onConnectionChange(
      this.attempts === 0 ? 'connecting' : 'reconnecting',
      this.attempts === 0 ? 'Đang kết nối máy chủ...' : `Thử kết nối lại (#${this.attempts})...`,
    );

    try {
      const ws = new WebSocket(this.wsUrl);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        this.attempts = 0;
        this.stopOfflineDemo();
        this.callbacks.onConnectionChange('live', 'LIVE WS');
      };

      ws.onmessage = (event) => {
        try {
          let snapshot: RaceSnapshot;
          if (event.data instanceof ArrayBuffer) {
            snapshot = decode(new Uint8Array(event.data)) as RaceSnapshot;
          } else if (typeof event.data === 'string') {
            snapshot = JSON.parse(event.data) as RaceSnapshot;
          } else {
            return;
          }
          if (snapshot && typeof snapshot.seq === 'number' && Array.isArray(snapshot.cars)) {
            this.callbacks.onSnapshot(snapshot);
          }
        } catch {
          // Ignore malformed frame safely
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.stopped) return;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    this.attempts++;
    if (this.demoMode === 'auto' && this.attempts >= 2 && !this.demoEngine) {
      this.startOfflineDemo();
    }
    const delayMs = Math.min(8000, 500 * Math.pow(2, Math.min(4, this.attempts - 1)));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }

  private startOfflineDemo(): void {
    if (this.demoEngine) return;
    this.callbacks.onConnectionChange('demo', 'DEMO OFFLINE');

    void import('@race/shared').then(({ DEFAULT_GIFT_CONFIG, RaceEngine: EngineCtor, SERVER_TICK_MS }) => {
      if (this.stopped || this.ws?.readyState === WebSocket.OPEN || this.demoEngine) return;

      const engine = new EngineCtor({
        config: {
          ...DEFAULT_GIFT_CONFIG,
          raceRules: {
            ...DEFAULT_GIFT_CONFIG.raceRules,
            countdownSec: 3,
            raceDurationSec: 55,
          },
        },
        initialSeed: 20261215,
      });
      this.demoEngine = engine;

      // Populate 8 drivers into lobby immediately
      DEMO_DRIVERS.forEach((d, idx) => {
        const g = DEMO_GIFTS[idx % 4]!;
        const ev: RawGiftEvent = {
          source: 'simulator',
          userId: d.id,
          uniqueId: d.uniqueId,
          nickname: d.nickname,
          avatarUrl: '',
          giftId: g.giftId,
          giftName: g.giftName,
          diamondCount: g.diamondCount,
          repeatCount: 1,
          giftType: 0,
          repeatEnd: true,
          msgId: `demo_init_${this.demoMsgSeq++}`,
          timestamp: Date.now(),
        };
        engine.enqueueGift(ev);
      });

      this.demoTickTimer = window.setInterval(() => {
        engine.tick(SERVER_TICK_MS, Date.now());
        this.callbacks.onSnapshot(engine.getSnapshot());
      }, SERVER_TICK_MS);

      this.demoGiftTimer = window.setInterval(() => {
        const driver = DEMO_DRIVERS[Math.floor(Math.random() * DEMO_DRIVERS.length)]!;
        const roll = Math.random();
        const gift =
          roll < 0.45
            ? DEMO_GIFTS[0]!
            : roll < 0.72
              ? DEMO_GIFTS[1]!
              : roll < 0.85
                ? DEMO_GIFTS[2]!
                : roll < 0.93
                  ? DEMO_GIFTS[3]!
                  : roll < 0.97
                    ? DEMO_GIFTS[4]!
                    : roll < 0.992
                      ? DEMO_GIFTS[5]!
                      : DEMO_GIFTS[6]!;
        engine.enqueueGift({
          source: 'simulator',
          userId: driver.id,
          uniqueId: driver.uniqueId,
          nickname: driver.nickname,
          avatarUrl: '',
          giftId: gift.giftId,
          giftName: gift.giftName,
          diamondCount: gift.diamondCount,
          repeatCount: 1,
          giftType: 0,
          repeatEnd: true,
          msgId: `demo_g_${this.demoMsgSeq++}`,
          timestamp: Date.now(),
        });
      }, 1500);
    });
  }

  private stopOfflineDemo(): void {
    if (this.demoTickTimer !== null) {
      window.clearInterval(this.demoTickTimer);
      this.demoTickTimer = null;
    }
    if (this.demoGiftTimer !== null) {
      window.clearInterval(this.demoGiftTimer);
      this.demoGiftTimer = null;
    }
    this.demoEngine = null;
  }
}

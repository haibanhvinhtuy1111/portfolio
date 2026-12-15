import type { EngagementEvent } from '@race/shared';
import type { GiftSource, GiftSourceCallbacks, GiftSourceStatus } from './GiftSource.js';

interface SimUser {
  userId: string;
  uniqueId: string;
  nickname: string;
}

interface SimGiftDef {
  giftId: string;
  giftName: string;
  diamondCount: number;
  streakable: boolean;
}

const SIM_USERS: readonly SimUser[] = [
  { userId: 'sim_01', uniqueId: 'minh_biker99', nickname: 'Minh Biker 99' },
  { userId: 'sim_02', uniqueId: 'linh_tokyo', nickname: 'Linh Tokyo' },
  { userId: 'sim_03', uniqueId: 'tuan_r1m', nickname: 'Tuấn R1M' },
  { userId: 'sim_04', uniqueId: 'vy_speed', nickname: 'Vy Speed' },
  { userId: 'sim_05', uniqueId: 'nam_ducati', nickname: 'Nam Ducati' },
  { userId: 'sim_06', uniqueId: 'ngoc_thao', nickname: 'Ngọc Thảo' },
  { userId: 'sim_07', uniqueId: 'hung_z1000', nickname: 'Hùng Z1000' },
  { userId: 'sim_08', uniqueId: 'bao_winner', nickname: 'Bảo Winner' },
  { userId: 'sim_09', uniqueId: 'khanh_vlogs', nickname: 'Khánh Vlogs' },
  { userId: 'sim_10', uniqueId: 'trang_meow', nickname: 'Trang Meow' },
  { userId: 'sim_11', uniqueId: 'dat_moto', nickname: 'Đạt Moto' },
  { userId: 'sim_12', uniqueId: 'quynh_nhi', nickname: 'Quỳnh Nhi' },
];

const SIM_GIFTS: readonly SimGiftDef[] = [
  { giftId: '5655', giftName: 'Rose', diamondCount: 1, streakable: true },
  { giftId: '5487', giftName: 'Finger Heart', diamondCount: 10, streakable: true },
  { giftId: '5879', giftName: 'Doughnut', diamondCount: 55, streakable: true },
  { giftId: '6267', giftName: 'Corgi', diamondCount: 299, streakable: false },
  { giftId: '7934', giftName: 'Galaxy', diamondCount: 1000, streakable: false },
  { giftId: '5827', giftName: 'Whale Diving', diamondCount: 2150, streakable: false },
  { giftId: '6369', giftName: 'Lion', diamondCount: 29999, streakable: false },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimulatorOptions {
  mode?: 'normal' | 'burst';
  seed?: number;
  autoLobbyFill?: boolean;
}

/**
 * SimulatorSource — Deterministic gift & engagement generator supporting:
 *  - Auto-filling 8 simulated players into lobby on `pnpm sim`
 *  - Realistic streakable gifts (multiple repeatCount ticks ending with repeatEnd:true)
 *  - On-demand 200 gifts/sec stress burst testing
 */
export class SimulatorSource implements GiftSource {
  readonly kind = 'simulator' as const;
  private status: GiftSourceStatus = 'idle';
  private detail = 'Simulator chưa khởi chạy';
  private callbacks: GiftSourceCallbacks | null = null;
  private timers: Set<ReturnType<typeof setInterval>> = new Set();
  private timeouts: Set<ReturnType<typeof setTimeout>> = new Set();
  private rand: () => number;
  private seq = 1;
  private readonly mode: 'normal' | 'burst';
  private readonly autoLobbyFill: boolean;

  constructor(options: SimulatorOptions = {}) {
    this.mode = options.mode ?? 'normal';
    this.autoLobbyFill = options.autoLobbyFill ?? true;
    this.rand = mulberry32(options.seed ?? 20261215);
  }

  getStatus(): { status: GiftSourceStatus; detail: string } {
    return { status: this.status, detail: this.detail };
  }

  async start(callbacks: GiftSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.setStatus('connected', `Simulator đang chạy (${this.mode})`);

    // Seed initial room viewer count
    this.emitEngagement({
      type: 'roomUser',
      viewerCount: 480 + Math.floor(this.rand() * 320),
      timestamp: Date.now(),
    });

    if (this.autoLobbyFill) {
      // Stagger 8 unique viewers gifting into the lobby so `pnpm sim` launches an 8-player race immediately!
      for (let i = 0; i < 8; i++) {
        const user = SIM_USERS[i];
        if (!user) continue;
        const timer = setTimeout(() => {
          this.timeouts.delete(timer);
          if (this.status !== 'connected') return;
          const gift = SIM_GIFTS[i % 4] ?? SIM_GIFTS[0]!;
          this.emitStreakGift(user, gift, 1 + (i % 3));
        }, 350 + i * 420);
        this.timeouts.add(timer);
      }
    }

    if (this.mode === 'burst') {
      // 200 gifts/sec burst mode (10 gifts every 50ms)
      const iv = setInterval(() => {
        if (this.status !== 'connected') return;
        for (let k = 0; k < 10; k++) {
          this.emitRandomGift();
        }
      }, 50);
      this.timers.add(iv);
    } else {
      // Normal organic livestream cadence (~1 gift every 1.4s + periodic likes & viewer count jitter)
      const iv = setInterval(() => {
        if (this.status !== 'connected') return;
        this.emitRandomGift();
      }, 1400);
      this.timers.add(iv);

      const engIv = setInterval(() => {
        if (this.status !== 'connected') return;
        this.emitEngagement({
          type: 'like',
          count: 45 + Math.floor(this.rand() * 80),
          timestamp: Date.now(),
        });
        this.emitEngagement({
          type: 'roomUser',
          viewerCount: 420 + Math.floor(this.rand() * 480),
          timestamp: Date.now(),
        });
      }, 3000);
      this.timers.add(engIv);
    }
  }

  async stop(): Promise<void> {
    for (const iv of this.timers) clearInterval(iv);
    for (const to of this.timeouts) clearTimeout(to);
    this.timers.clear();
    this.timeouts.clear();
    this.setStatus('stopped', 'Simulator đã dừng');
  }

  /** Trigger a controlled burst of N gifts (e.g. 200 gifts/sec load test or Admin button). */
  triggerBurst(totalGifts = 200, durationMs = 1000): void {
    if (!this.callbacks) return;
    const batches = Math.max(1, Math.round(durationMs / 50));
    const perBatch = Math.ceil(totalGifts / batches);
    let sent = 0;
    const iv = setInterval(() => {
      for (let i = 0; i < perBatch && sent < totalGifts; i++) {
        this.emitRandomGift();
        sent++;
      }
      if (sent >= totalGifts) {
        clearInterval(iv);
        this.timers.delete(iv);
      }
    }, 50);
    this.timers.add(iv);
  }

  private emitRandomGift(): void {
    const user = SIM_USERS[Math.floor(this.rand() * SIM_USERS.length)] ?? SIM_USERS[0]!;
    const roll = this.rand();
    let gift: SimGiftDef;
    if (roll < 0.42) gift = SIM_GIFTS[0]!; // Rose (1)
    else if (roll < 0.68) gift = SIM_GIFTS[1]!; // Finger Heart (10)
    else if (roll < 0.82) gift = SIM_GIFTS[2]!; // Doughnut (55)
    else if (roll < 0.91) gift = SIM_GIFTS[3]!; // Corgi (299)
    else if (roll < 0.96) gift = SIM_GIFTS[4]!; // Galaxy (1000)
    else if (roll < 0.988) gift = SIM_GIFTS[5]!; // Whale Diving (2150)
    else gift = SIM_GIFTS[6]!; // Lion (29999)

    const repeatTotal = gift.streakable ? 1 + Math.floor(this.rand() * 4) : 1;
    this.emitStreakGift(user, gift, repeatTotal);
  }

  private emitStreakGift(user: SimUser, gift: SimGiftDef, totalRepeats: number): void {
    const streakBaseId = `sim_msg_${this.seq++}`;
    if (!gift.streakable || totalRepeats <= 1) {
      this.callbacks?.onGift({
        source: 'simulator',
        userId: user.userId,
        uniqueId: user.uniqueId,
        nickname: user.nickname,
        avatarUrl: '',
        giftId: gift.giftId,
        giftName: gift.giftName,
        diamondCount: gift.diamondCount,
        repeatCount: totalRepeats,
        giftType: gift.streakable ? 1 : 0,
        repeatEnd: true,
        msgId: streakBaseId,
        timestamp: Date.now(),
      });
      return;
    }

    // Simulate realistic TikTok streak packets: 1 -> 2 -> ... -> N (repeatEnd:true)
    for (let step = 1; step <= totalRepeats; step++) {
      const isEnd = step === totalRepeats;
      const to = setTimeout(() => {
        this.timeouts.delete(to);
        if (this.status !== 'connected') return;
        this.callbacks?.onGift({
          source: 'simulator',
          userId: user.userId,
          uniqueId: user.uniqueId,
          nickname: user.nickname,
          avatarUrl: '',
          giftId: gift.giftId,
          giftName: gift.giftName,
          diamondCount: gift.diamondCount,
          repeatCount: step,
          giftType: 1,
          repeatEnd: isEnd,
          msgId: `${streakBaseId}_s${step}`,
          timestamp: Date.now(),
        });
      }, (step - 1) * 140);
      this.timeouts.add(to);
    }
  }

  private emitEngagement(ev: EngagementEvent): void {
    this.callbacks?.onEngagement(ev);
  }

  private setStatus(status: GiftSourceStatus, detail: string): void {
    this.status = status;
    this.detail = detail;
    this.callbacks?.onStatusChange(status, detail);
  }
}

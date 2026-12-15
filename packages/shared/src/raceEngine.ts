import {
  DEFAULT_GIFT_CONFIG,
  ITEM_SPECS,
  MAX_EVENT_QUEUE_SIZE,
  MAX_SIMULTANEOUS_POPUPS,
} from './constants.js';
import { resolveCarLevel, resolveGiftItem } from './giftResolver.js';
import { SeededRng, smoothNoise1D } from './prng.js';
import { computeInitials, sanitizeUniqueId, sanitizeUsername } from './sanitize.js';
import { GiftStreakDeduper, type SettledGiftEvent } from './streakDeduper.js';
import type {
  ActiveEffectType,
  CarSnapshot,
  EngagementEvent,
  FxTriggerEvent,
  GiftConfig,
  ItemId,
  LeaderboardEntry,
  OilSlickSnapshot,
  PodiumEntry,
  PopupEventSnapshot,
  QueueEntrySnapshot,
  RacePhase,
  RaceSnapshot,
  RawGiftEvent,
  ThemeId,
} from './types.js';

interface ActiveEffectState {
  type: ActiveEffectType;
  remainingMs: number;
  durationMs: number;
}

interface InternalCar {
  userId: string;
  uniqueId: string;
  nickname: string;
  initials: string;
  avatarUrl: string;
  laneIndex: number;
  liveryIndex: number;
  isBot: boolean;
  pos: number;
  speed: number;
  speedMultiplier: number;
  level: 1 | 2 | 3 | 4 | 5;
  baseLevelBonus: number;
  totalDiamonds: number;
  effects: Map<ActiveEffectType, ActiveEffectState>;
  cooldowns: Map<ItemId, number>; // expiry timestamp in engine clock
  noiseOffset: number;
  finished: boolean;
  finishRank: number;
  finishTimeMs: number;
}

interface InternalQueueEntry {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  diamonds: number;
  firstGiftName: string;
}

interface InternalOilSlick {
  id: string;
  laneIndex: number;
  pos: number;
  remainingMs: number;
  ownerUserId: string;
  hitUserIds: Set<string>;
}

export interface MatchParticipantResult {
  rank: number;
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  totalDiamonds: number;
  finishTimeMs: number;
  level: 1 | 2 | 3 | 4 | 5;
  isBot: boolean;
  points: number;
}

export interface MatchCompletedPayload {
  matchId: number;
  seed: number;
  completedAt: number;
  matchDiamonds: number;
  participants: MatchParticipantResult[];
  podium: PodiumEntry[];
}

export interface RaceEngineHooks {
  onMatchComplete?: (payload: MatchCompletedPayload) => void;
  onGiftSettled?: (gift: SettledGiftEvent) => void;
  isUserBanned?: (userId: string, uniqueId: string) => boolean;
}

export interface RaceEngineOptions {
  config?: GiftConfig;
  initialSeed?: number;
  initialTheme?: ThemeId;
  startTimeMs?: number;
  hooks?: RaceEngineHooks;
}

const MAX_QUEUE_ENTRIES = 200;
const MAX_FX_EVENTS = 40;
const FX_RETENTION_MS = 2500;
const POPUP_DURATION_MS = 3800;
const OIL_SLICK_DURATION_MS = 12_000;
const OIL_SLOW_DURATION_MS = 4000;
const FINISH_GRACE_AFTER_FIRST_MS = 4500;

/**
 * Server-authoritative deterministic RaceEngine designed to run at 20 tick/s.
 *
 * State machine:
 *   LOBBY -> COUNTDOWN (5s) -> RACING (~75s) -> FINISH (8s) -> INTERMISSION (10s) -> LOBBY
 */
export class RaceEngine {
  private config: GiftConfig;
  private hooks: RaceEngineHooks;
  private deduper = new GiftStreakDeduper();
  private rawEventQueue: RawGiftEvent[] = [];

  private nowMs: number;
  private seq = 0;
  private matchId = 1;
  private seed: number;
  private rng: SeededRng;

  private phase: RacePhase = 'LOBBY';
  private phaseRemainingMs: number;
  private phaseDurationMs: number;
  private raceElapsedMs = 0;
  private firstFinishElapsedMs: number | null = null;
  private lobbyTimerActive = false;
  private paused = false;

  private theme: ThemeId;
  private matchDiamonds = 0;
  private viewerCount = 0;
  private likeCounter = 0;

  private cars: InternalCar[] = [];
  private queue: InternalQueueEntry[] = [];
  private podium: PodiumEntry[] = [];
  private hazards: InternalOilSlick[] = [];
  private popups: PopupEventSnapshot[] = [];
  private fxEvents: FxTriggerEvent[] = [];
  private leaderboardDaily: LeaderboardEntry[] = [];
  private leaderboardWeekly: LeaderboardEntry[] = [];

  private nextFxId = 1;
  private nextHazardSeq = 1;
  private nextPopupSeq = 1;
  private droppedQueueEvents = 0;
  private totalGiftsProcessed = 0;

  constructor(options: RaceEngineOptions = {}) {
    this.config = options.config ?? DEFAULT_GIFT_CONFIG;
    this.hooks = options.hooks ?? {};
    this.nowMs = options.startTimeMs ?? Date.now();
    this.seed = options.initialSeed ?? 20260001;
    this.rng = new SeededRng(this.seed);
    this.theme = options.initialTheme ?? 'neon';

    this.phaseDurationMs = this.config.raceRules.lobbyTimeoutSec * 1000;
    this.phaseRemainingMs = this.phaseDurationMs;
  }

  /** Hot-reload gift & rule configuration without resetting the running race. */
  updateConfig(nextConfig: GiftConfig): void {
    this.config = nextConfig;
    if (this.phase === 'LOBBY' && !this.lobbyTimerActive) {
      this.phaseDurationMs = nextConfig.raceRules.lobbyTimeoutSec * 1000;
      this.phaseRemainingMs = this.phaseDurationMs;
    }
  }

  getConfig(): GiftConfig {
    return this.config;
  }

  setTheme(theme: ThemeId): void {
    this.theme = theme;
  }

  getTheme(): ThemeId {
    return this.theme;
  }

  setLeaderboards(daily: LeaderboardEntry[], weekly: LeaderboardEntry[]): void {
    this.leaderboardDaily = daily;
    this.leaderboardWeekly = weekly;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Admin manual trigger to start countdown immediately (optionally filling bots if needed). */
  forceStartCountdown(allowBotsIfShort = true): boolean {
    if (this.phase !== 'LOBBY') return false;
    if (allowBotsIfShort && this.cars.length < this.config.raceRules.minPlayersToStart) {
      this.fillWithBots(this.config.raceRules.minPlayersToStart);
    }
    if (this.cars.length === 0) {
      this.fillWithBots(this.config.raceRules.minPlayersToStart);
    }
    this.enterCountdown();
    return true;
  }

  /** Admin manual reset back to clean LOBBY. */
  resetToLobby(): void {
    this.startNewLobby();
  }

  /** Enqueue a raw gift event into the bounded queue (processed on next tick). */
  enqueueGift(raw: RawGiftEvent): boolean {
    if (this.rawEventQueue.length >= MAX_EVENT_QUEUE_SIZE) {
      // Drop oldest only under extreme saturation (>500 queued in a single 50ms tick = >10,000 gifts/s)
      this.rawEventQueue.shift();
      this.droppedQueueEvents++;
    }
    this.rawEventQueue.push(raw);
    return true;
  }

  /** Process engagement events (viewer count, likes milestone, follow/share optional hooks). */
  handleEngagement(ev: EngagementEvent): void {
    if (ev.type === 'roomUser' && typeof ev.viewerCount === 'number') {
      this.viewerCount = Math.max(0, Math.floor(ev.viewerCount));
      return;
    }

    const hooksCfg = this.config.engagementHooks;

    if (ev.type === 'like' && hooksCfg.enableLikes && ev.count && ev.count > 0) {
      this.likeCounter += ev.count;
      while (this.likeCounter >= hooksCfg.likesMilestone) {
        this.likeCounter -= hooksCfg.likesMilestone;
        this.triggerLikeMilestoneReward();
      }
      return;
    }

    if (ev.type === 'follow' && hooksCfg.enableFollowBuff && ev.userId) {
      this.grantSmallEngagementBuff(ev.userId, 'Follow');
      return;
    }

    if (ev.type === 'share' && hooksCfg.enableShareBuff && ev.userId) {
      this.grantSmallEngagementBuff(ev.userId, 'Share');
    }
  }

  /** Advance simulation by `dtMs` (default 50ms = 20 tick/s). */
  tick(dtMs: number, externalNowMs?: number): void {
    this.nowMs = externalNowMs ?? this.nowMs + dtMs;
    this.seq++;

    // 1. Drain bounded raw gift queue through streak deduper
    const batch = this.rawEventQueue;
    if (batch.length > 0) {
      this.rawEventQueue = [];
      for (const raw of batch) {
        const settled = this.deduper.ingest(raw, this.nowMs);
        if (settled) {
          this.processSettledGift(settled);
        }
      }
    }

    // 2. Flush any timed-out streaks (missing repeatEnd safety net)
    const flushed = this.deduper.flushStale(this.nowMs);
    for (const settled of flushed) {
      this.processSettledGift(settled);
    }

    // 3. Decay popups & prune old FX triggers
    this.updatePopups(dtMs);
    this.pruneFxEvents();

    if (this.paused) {
      return;
    }

    // 4. Advance phase state machine
    switch (this.phase) {
      case 'LOBBY':
        this.tickLobby(dtMs);
        break;
      case 'COUNTDOWN':
        this.tickCountdown(dtMs);
        break;
      case 'RACING':
        this.tickRacing(dtMs);
        break;
      case 'FINISH':
        this.tickFinish(dtMs);
        break;
      case 'INTERMISSION':
        this.tickIntermission(dtMs);
        break;
    }
  }

  /** Build a compact, serializable snapshot for MessagePack WebSocket broadcast & F5 recovery. */
  getSnapshot(): RaceSnapshot {
    const carsSnapshot: CarSnapshot[] = this.cars.map((car) => {
      const effects = Array.from(car.effects.values()).map((ef) => ({
        type: ef.type,
        remainingMs: Math.round(ef.remainingMs),
        durationMs: ef.durationMs,
      }));
      return {
        userId: car.userId,
        uniqueId: car.uniqueId,
        nickname: car.nickname,
        initials: car.initials,
        avatarUrl: car.avatarUrl,
        laneIndex: car.laneIndex,
        liveryIndex: car.liveryIndex,
        isBot: car.isBot,
        pos: Number(car.pos.toFixed(5)),
        speed: Number(car.speed.toFixed(5)),
        speedMultiplier: Number(car.speedMultiplier.toFixed(3)),
        level: car.level,
        totalDiamonds: car.totalDiamonds,
        effects,
        shieldActive: car.effects.has('shield'),
        goldenActive: car.effects.has('golden_supercar'),
        finished: car.finished,
        finishRank: car.finishRank,
        finishTimeMs: Math.round(car.finishTimeMs),
      };
    });

    const queueSnapshot: QueueEntrySnapshot[] = this.queue.slice(0, 20).map((entry, idx) => ({
      userId: entry.userId,
      uniqueId: entry.uniqueId,
      nickname: entry.nickname,
      avatarUrl: entry.avatarUrl,
      diamonds: entry.diamonds,
      position: idx + 1,
    }));

    const hazardsSnapshot: OilSlickSnapshot[] = this.hazards.map((h) => ({
      id: h.id,
      laneIndex: h.laneIndex,
      pos: Number(h.pos.toFixed(5)),
      remainingMs: Math.round(h.remainingMs),
      ownerUserId: h.ownerUserId,
    }));

    return {
      seq: this.seq,
      serverTime: this.nowMs,
      matchId: this.matchId,
      seed: this.seed,
      phase: this.phase,
      phaseRemainingMs: Math.max(0, Math.round(this.phaseRemainingMs)),
      phaseDurationMs: this.phaseDurationMs,
      nextMatchInMs: this.computeNextMatchInMs(),
      theme: this.theme,
      matchDiamonds: this.matchDiamonds,
      matchGoalDiamonds: this.config.matchGoalDiamonds,
      viewerCount: this.viewerCount,
      likeCounter: this.likeCounter,
      likesMilestone: this.config.engagementHooks.likesMilestone,
      cars: carsSnapshot,
      queue: queueSnapshot,
      podium: this.podium,
      hazards: hazardsSnapshot,
      popups: this.popups.map((p) => ({ ...p, remainingMs: Math.round(p.remainingMs) })),
      fxEvents: this.fxEvents.slice(),
      leaderboardDaily: this.leaderboardDaily.slice(0, 10),
      leaderboardWeekly: this.leaderboardWeekly.slice(0, 10),
      giftTiers: this.config.byDiamondTier,
      rules: {
        maxPlayers: this.config.raceRules.maxPlayers,
        minPlayersToStart: this.config.raceRules.minPlayersToStart,
        joinMinDiamonds: this.config.raceRules.joinMinDiamonds,
        maxSpeedMultiplier: this.config.raceRules.maxSpeedMultiplier,
      },
    };
  }

  getDiagnostics(): {
    totalGiftsProcessed: number;
    droppedQueueEvents: number;
    dedupCacheSize: number;
    pendingStreaks: number;
    activeCars: number;
    queueLength: number;
    hazardsCount: number;
    popupsCount: number;
    fxEventsCount: number;
  } {
    const dedup = this.deduper.getStats();
    return {
      totalGiftsProcessed: this.totalGiftsProcessed,
      droppedQueueEvents: this.droppedQueueEvents,
      dedupCacheSize: dedup.dedupCacheSize,
      pendingStreaks: dedup.pendingStreaks,
      activeCars: this.cars.length,
      queueLength: this.queue.length,
      hazardsCount: this.hazards.length,
      popupsCount: this.popups.length,
      fxEventsCount: this.fxEvents.length,
    };
  }

  // ---- Internal gift handling ----

  private processSettledGift(gift: SettledGiftEvent): void {
    const cleanUniqueId = sanitizeUniqueId(gift.uniqueId);
    const cleanNickname = sanitizeUsername(gift.nickname || cleanUniqueId);

    if (this.hooks.isUserBanned?.(gift.userId, cleanUniqueId)) {
      return;
    }

    this.totalGiftsProcessed++;
    this.hooks.onGiftSettled?.({
      ...gift,
      uniqueId: cleanUniqueId,
      nickname: cleanNickname,
    });

    const resolved = resolveGiftItem(gift.giftName, gift.totalDiamonds, this.config);
    const rules = this.config.raceRules;

    const existingCar = this.cars.find((c) => c.userId === gift.userId);

    // Case 1: User is already in the active lobby/race
    if (existingCar) {
      this.matchDiamonds += gift.totalDiamonds;
      this.addCarDiamonds(existingCar, gift.totalDiamonds);

      if (this.phase === 'LOBBY' || this.phase === 'COUNTDOWN' || this.phase === 'RACING') {
        const appliedItem = this.applyItemToCar(existingCar, resolved.itemId);
        this.pushPopup({
          uniqueId: cleanUniqueId,
          nickname: cleanNickname,
          avatarUrl: gift.avatarUrl,
          giftName: gift.giftName,
          itemId: appliedItem,
          itemLabel: appliedItem !== resolved.itemId ? ITEM_SPECS[appliedItem].label : resolved.label,
          count: gift.repeatDelta,
          totalDiamonds: gift.totalDiamonds,
          shoutout: appliedItem === 'lightning',
          goldenBanner: appliedItem === 'golden_supercar',
        });
      }
      return;
    }

    // Case 2: User is NOT yet in the match — check if they can join the LOBBY
    if (
      this.phase === 'LOBBY' &&
      this.cars.length < rules.maxPlayers &&
      gift.totalDiamonds >= rules.joinMinDiamonds
    ) {
      const car = this.addPlayerCar({
        userId: gift.userId,
        uniqueId: cleanUniqueId,
        nickname: cleanNickname,
        avatarUrl: gift.avatarUrl,
        diamonds: gift.totalDiamonds,
        isBot: false,
      });
      this.matchDiamonds += gift.totalDiamonds;

      // Gift counts as BOTH entry ticket AND activates its tier item!
      const appliedItem = this.applyItemToCar(car, resolved.itemId);
      this.pushPopup({
        uniqueId: cleanUniqueId,
        nickname: cleanNickname,
        avatarUrl: gift.avatarUrl,
        giftName: gift.giftName,
        itemId: appliedItem,
        itemLabel: `${appliedItem !== resolved.itemId ? ITEM_SPECS[appliedItem].label : resolved.label} (Vào trận!)`,
        count: gift.repeatDelta,
        totalDiamonds: gift.totalDiamonds,
        shoutout: appliedItem === 'lightning',
        goldenBanner: appliedItem === 'golden_supercar',
      });

      if (!this.lobbyTimerActive) {
        this.lobbyTimerActive = true;
        this.phaseDurationMs = rules.lobbyTimeoutSec * 1000;
        this.phaseRemainingMs = this.phaseDurationMs;
      }

      // Immediately start countdown when lobby fills to maxPlayers
      if (this.cars.length >= rules.maxPlayers) {
        this.enterCountdown();
      }
      return;
    }

    // Case 3: Match is full or currently running -> FIFO waiting queue for next match
    if (gift.totalDiamonds >= rules.joinMinDiamonds) {
      const queuePos = this.enqueueNextMatch({
        userId: gift.userId,
        uniqueId: cleanUniqueId,
        nickname: cleanNickname,
        avatarUrl: gift.avatarUrl,
        diamonds: gift.totalDiamonds,
        firstGiftName: gift.giftName,
      });
      this.pushPopup({
        uniqueId: cleanUniqueId,
        nickname: cleanNickname,
        avatarUrl: gift.avatarUrl,
        giftName: gift.giftName,
        itemId: resolved.itemId,
        itemLabel: `Bạn là #${queuePos} trong hàng chờ`,
        count: gift.repeatDelta,
        totalDiamonds: gift.totalDiamonds,
        shoutout: false,
        goldenBanner: false,
      });
    }
  }

  private addPlayerCar(params: {
    userId: string;
    uniqueId: string;
    nickname: string;
    avatarUrl: string;
    diamonds: number;
    isBot: boolean;
  }): InternalCar {
    const laneIndex = this.cars.length;
    const levelSpec = resolveCarLevel(params.diamonds);
    const car: InternalCar = {
      userId: params.userId,
      uniqueId: params.uniqueId,
      nickname: params.nickname,
      initials: computeInitials(params.nickname, params.uniqueId),
      avatarUrl: params.avatarUrl,
      laneIndex,
      liveryIndex: laneIndex % 8,
      isBot: params.isBot,
      pos: 0,
      speed: 0,
      speedMultiplier: 1,
      level: levelSpec.level,
      baseLevelBonus: levelSpec.baseSpeedBonus,
      totalDiamonds: params.diamonds,
      effects: new Map(),
      cooldowns: new Map(),
      noiseOffset: this.rng.range(0, 1000),
      finished: false,
      finishRank: 0,
      finishTimeMs: 0,
    };
    this.cars.push(car);
    return car;
  }

  private addCarDiamonds(car: InternalCar, delta: number): void {
    car.totalDiamonds += delta;
    const levelSpec = resolveCarLevel(car.totalDiamonds);
    car.level = levelSpec.level;
    car.baseLevelBonus = levelSpec.baseSpeedBonus;
  }

  private enqueueNextMatch(entry: InternalQueueEntry): number {
    const existingIdx = this.queue.findIndex((q) => q.userId === entry.userId);
    if (existingIdx >= 0) {
      const existing = this.queue[existingIdx]!;
      existing.diamonds += entry.diamonds;
      existing.nickname = entry.nickname;
      if (entry.avatarUrl) existing.avatarUrl = entry.avatarUrl;
      return existingIdx + 1;
    }
    if (this.queue.length < MAX_QUEUE_ENTRIES) {
      this.queue.push(entry);
    }
    return this.queue.length;
  }

  /**
   * Apply a resolved gift item respecting per-item cooldown, non-stacking duration refresh,
   * shield absorption, golden immunity, and rocket leader-to-turbo conversion.
   */
  private applyItemToCar(actor: InternalCar, itemId: ItemId): ItemId {
    const spec = ITEM_SPECS[itemId];
    const cdExpiry = actor.cooldowns.get(itemId) ?? 0;

    // During LOBBY, let entry gifts prime without cooldown conflict; during RACING enforce per-item cooldown
    if (this.phase === 'RACING' && this.nowMs < cdExpiry) {
      return itemId;
    }
    actor.cooldowns.set(itemId, this.nowMs + spec.cooldownMs);

    switch (itemId) {
      case 'nitro_mini': {
        this.refreshEffect(actor, 'nitro_mini', spec.durationMs);
        return 'nitro_mini';
      }
      case 'turbo': {
        this.refreshEffect(actor, 'turbo', spec.durationMs);
        return 'turbo';
      }
      case 'shield': {
        this.refreshEffect(actor, 'shield', spec.durationMs);
        this.refreshEffect(actor, 'nitro_mini', ITEM_SPECS.nitro_mini.durationMs);
        return 'shield';
      }
      case 'rocket': {
        if (this.phase !== 'RACING') {
          // Primed before start -> convert cleanly to Turbo at launch
          this.refreshEffect(actor, 'turbo', ITEM_SPECS.turbo.durationMs);
          return 'turbo';
        }
        const target = this.findCarImmediatelyAhead(actor);
        if (!target) {
          // Rule: If currently leading, Rocket converts to Turbo!
          this.refreshEffect(actor, 'turbo', ITEM_SPECS.turbo.durationMs);
          return 'turbo';
        }
        this.inflictAttack(actor, target, 'rocket_slow', spec.durationMs, 'rocket_hit');
        return 'rocket';
      }
      case 'oil_mega_nitro': {
        this.refreshEffect(actor, 'mega_nitro', spec.durationMs);
        if (this.phase === 'RACING') {
          const dropPos = Math.max(0.02, actor.pos - 0.03);
          this.hazards.push({
            id: `oil_${this.nextHazardSeq++}`,
            laneIndex: actor.laneIndex,
            pos: dropPos,
            remainingMs: OIL_SLICK_DURATION_MS,
            ownerUserId: actor.userId,
            hitUserIds: new Set(),
          });
          this.emitFx({
            kind: 'oil_drop',
            actorUserId: actor.userId,
            actorName: actor.nickname,
            laneIndex: actor.laneIndex,
            pos: dropPos,
          });
        }
        return 'oil_mega_nitro';
      }
      case 'lightning': {
        if (this.phase === 'RACING') {
          for (const other of this.cars) {
            if (other.userId === actor.userId || other.finished) continue;
            this.inflictAttack(actor, other, 'lightning_slow', spec.durationMs);
          }
          this.emitFx({
            kind: 'lightning_strike',
            actorUserId: actor.userId,
            actorName: actor.nickname,
          });
        } else {
          this.refreshEffect(actor, 'mega_nitro', ITEM_SPECS.oil_mega_nitro.durationMs);
        }
        return 'lightning';
      }
      case 'golden_supercar': {
        // Golden supercar clears all slows, grants 8s immunity & +80% boost
        actor.effects.delete('rocket_slow');
        actor.effects.delete('oil_slow');
        actor.effects.delete('lightning_slow');
        this.refreshEffect(actor, 'golden_supercar', spec.durationMs);
        this.emitFx({
          kind: 'golden_activate',
          actorUserId: actor.userId,
          actorName: actor.nickname,
          laneIndex: actor.laneIndex,
          pos: actor.pos,
        });
        return 'golden_supercar';
      }
    }
  }

  private inflictAttack(
    actor: InternalCar,
    target: InternalCar,
    debuffType: 'rocket_slow' | 'oil_slow' | 'lightning_slow',
    durationMs: number,
    hitFxKind?: 'rocket_hit' | 'oil_hit',
  ): void {
    // Golden Supercar is immune to all attacks/traps
    if (target.effects.has('golden_supercar')) {
      return;
    }
    // Shield blocks 1 attack or trap and is consumed
    if (target.effects.has('shield')) {
      target.effects.delete('shield');
      this.emitFx({
        kind: 'shield_block',
        actorUserId: actor.userId,
        targetUserId: target.userId,
        laneIndex: target.laneIndex,
        pos: target.pos,
      });
      return;
    }
    this.refreshEffect(target, debuffType, durationMs);
    if (hitFxKind) {
      this.emitFx({
        kind: hitFxKind,
        actorUserId: actor.userId,
        targetUserId: target.userId,
        laneIndex: target.laneIndex,
        pos: target.pos,
      });
    }
  }

  /** Same-type effects do NOT stack; they refresh duration to max(current, durationMs). */
  private refreshEffect(car: InternalCar, type: ActiveEffectType, durationMs: number): void {
    const existing = car.effects.get(type);
    if (existing) {
      existing.remainingMs = Math.max(existing.remainingMs, durationMs);
      existing.durationMs = durationMs;
    } else {
      car.effects.set(type, {
        type,
        remainingMs: durationMs,
        durationMs,
      });
    }
  }

  private findCarImmediatelyAhead(actor: InternalCar): InternalCar | null {
    let best: InternalCar | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (const candidate of this.cars) {
      if (candidate.userId === actor.userId || candidate.finished) continue;
      const gap = candidate.pos - actor.pos;
      if (gap > 0 && gap < bestGap) {
        bestGap = gap;
        best = candidate;
      }
    }
    return best;
  }

  private triggerLikeMilestoneReward(): void {
    this.emitFx({ kind: 'coin_rain' });
    for (const car of this.cars) {
      if (!car.finished) {
        this.refreshEffect(car, 'nitro_mini', ITEM_SPECS.nitro_mini.durationMs);
      }
    }
    this.pushPopup({
      uniqueId: 'tiktok_live',
      nickname: 'Mốc Tim Đạt Được!',
      avatarUrl: '',
      giftName: `${this.config.engagementHooks.likesMilestone} Likes`,
      itemId: 'nitro_mini',
      itemLabel: 'Mưa Xu + Nitro Mini toàn sân!',
      count: 1,
      totalDiamonds: 0,
      shoutout: false,
      goldenBanner: false,
    });
  }

  private grantSmallEngagementBuff(userId: string, label: string): void {
    if (this.phase !== 'RACING') return;
    const car = this.cars.find((c) => c.userId === userId && !c.finished);
    if (!car) return;
    const cdExpiry = car.cooldowns.get('nitro_mini') ?? 0;
    if (this.nowMs < cdExpiry) return;
    car.cooldowns.set('nitro_mini', this.nowMs + ITEM_SPECS.nitro_mini.cooldownMs);
    this.refreshEffect(car, 'nitro_mini', 2000);
    this.pushPopup({
      uniqueId: car.uniqueId,
      nickname: car.nickname,
      avatarUrl: car.avatarUrl,
      giftName: label,
      itemId: 'nitro_mini',
      itemLabel: `Buff ${label} (+25%)`,
      count: 1,
      totalDiamonds: 0,
      shoutout: false,
      goldenBanner: false,
    });
  }

  // ---- Phase ticks ----

  private tickLobby(dtMs: number): void {
    const rules = this.config.raceRules;

    if (this.cars.length >= rules.maxPlayers) {
      this.enterCountdown();
      return;
    }

    if (!this.lobbyTimerActive) {
      if (this.cars.length > 0) {
        this.lobbyTimerActive = true;
        this.phaseDurationMs = rules.lobbyTimeoutSec * 1000;
        this.phaseRemainingMs = this.phaseDurationMs;
      }
      return;
    }

    this.phaseRemainingMs -= dtMs;
    if (this.phaseRemainingMs <= 0) {
      if (this.cars.length >= rules.minPlayersToStart) {
        this.enterCountdown();
      } else if (rules.fillBots && this.cars.length > 0) {
        this.fillWithBots(rules.minPlayersToStart);
        this.enterCountdown();
      } else {
        // Extend lobby wait cleanly until minPlayersToStart join
        this.phaseRemainingMs = rules.lobbyTimeoutSec * 1000;
      }
    }
  }

  private enterCountdown(): void {
    this.phase = 'COUNTDOWN';
    this.phaseDurationMs = this.config.raceRules.countdownSec * 1000;
    this.phaseRemainingMs = this.phaseDurationMs;
  }

  private tickCountdown(dtMs: number): void {
    this.phaseRemainingMs -= dtMs;
    if (this.phaseRemainingMs <= 0) {
      this.phase = 'RACING';
      this.phaseDurationMs = this.config.raceRules.raceDurationSec * 1000;
      this.phaseRemainingMs = this.phaseDurationMs;
      this.raceElapsedMs = 0;
      this.firstFinishElapsedMs = null;
      this.hazards = [];
    }
  }

  private tickRacing(dtMs: number): void {
    const dtSec = dtMs / 1000;
    this.raceElapsedMs += dtMs;
    this.phaseRemainingMs -= dtMs;

    const rules = this.config.raceRules;
    // Calibrated so an unbuffed car finishes right around ~raceDurationSec (~75s)
    const baseSpeed = 1 / Math.max(15, rules.raceDurationSec * 1.04);

    // Find current leader position for gentle rubber-banding
    let leaderPos = 0;
    for (const car of this.cars) {
      if (car.pos > leaderPos) leaderPos = car.pos;
    }

    // Update hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]!;
      h.remainingMs -= dtMs;
      if (h.remainingMs <= 0) {
        this.hazards.splice(i, 1);
      }
    }

    let finishedCount = 0;
    const finishedSoFar = this.cars.filter((c) => c.finished).length;
    let nextRank = finishedSoFar + 1;

    for (const car of this.cars) {
      if (car.finished) {
        finishedCount++;
        car.speed = 0;
        continue;
      }

      // Tick down active effects
      for (const [efType, ef] of car.effects) {
        ef.remainingMs -= dtMs;
        if (ef.remainingMs <= 0) {
          car.effects.delete(efType);
        }
      }

      // Check oil slick collision (trailing cars crossing the oil patch)
      for (const slick of this.hazards) {
        if (slick.ownerUserId === car.userId || slick.hitUserIds.has(car.userId)) continue;
        if (Math.abs(car.pos - slick.pos) <= 0.016) {
          slick.hitUserIds.add(car.userId);
          this.inflictAttack(car, car, 'oil_slow', OIL_SLOW_DURATION_MS, 'oil_hit');
        }
      }

      // 1. Seeded smooth noise for organic pack drama (+/- 11%)
      const noiseVal = smoothNoise1D(this.raceElapsedMs * 0.00055 + car.noiseOffset, this.seed + car.laneIndex * 31);
      const noiseFactor = 1 + noiseVal * 0.11;

      // 2. Gentle rubber-banding (stronger in the second half for photo-finish excitement!)
      const gapBehind = Math.max(0, leaderPos - car.pos);
      const lateRaceScale = leaderPos > 0.45 ? 1.25 : 0.85;
      const rubberBand = Math.min(0.14, gapBehind * 0.65 * lateRaceScale);
      const leaderDrag = car.pos === leaderPos && gapBehind === 0 && leaderPos > 0.35 ? -0.025 : 0;

      // 3. Sum non-stacking effect deltas (each effect type exists at most once in the Map!)
      let buffSum = 0;
      if (car.effects.has('nitro_mini')) buffSum += 0.25;
      if (car.effects.has('turbo')) buffSum += 0.4;
      if (car.effects.has('mega_nitro')) buffSum += 0.6;
      if (car.effects.has('golden_supercar')) buffSum += 0.8;

      // Slows (Golden supercar ignores slows)
      let debuffSum = 0;
      if (!car.effects.has('golden_supercar')) {
        if (car.effects.has('rocket_slow')) debuffSum -= 0.5;
        if (car.effects.has('oil_slow')) debuffSum -= 0.4;
        if (car.effects.has('lightning_slow')) debuffSum -= 0.3;
      }

      // 4. Combine & enforce strict anti-pay-to-win hard cap (default max x2.2)
      const rawMultiplier = (1 + car.baseLevelBonus + buffSum + debuffSum + rubberBand + leaderDrag) * noiseFactor;
      const clampedMultiplier = Math.max(0.35, Math.min(rules.maxSpeedMultiplier, rawMultiplier));

      car.speedMultiplier = clampedMultiplier;
      car.speed = baseSpeed * clampedMultiplier;
      car.pos += car.speed * dtSec;

      if (car.pos >= 1) {
        car.pos = 1;
        car.finished = true;
        car.finishRank = nextRank++;
        car.finishTimeMs = this.raceElapsedMs;
        finishedCount++;
        if (this.firstFinishElapsedMs === null) {
          this.firstFinishElapsedMs = this.raceElapsedMs;
          this.emitFx({
            kind: 'photo_finish',
            actorUserId: car.userId,
            actorName: car.nickname,
            laneIndex: car.laneIndex,
            pos: 1,
          });
        }
      }
    }

    const allFinished = this.cars.length > 0 && finishedCount >= this.cars.length;
    const graceExpired =
      this.firstFinishElapsedMs !== null &&
      this.raceElapsedMs - this.firstFinishElapsedMs >= FINISH_GRACE_AFTER_FIRST_MS;
    const timeUp = this.phaseRemainingMs <= 0;

    if (allFinished || graceExpired || timeUp) {
      this.finishRace();
    }
  }

  private finishRace(): void {
    // Rank finished cars by finishRank, then unfinished cars by pos descending
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishRank - b.finishRank;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.pos - a.pos;
    });

    const pointsTable = [100, 65, 45, 30, 22, 16, 12, 8];
    const participants: MatchParticipantResult[] = [];

    sorted.forEach((car, index) => {
      const rank = index + 1;
      car.finishRank = rank;
      if (!car.finished) {
        car.finishTimeMs = this.raceElapsedMs;
      }
      const basePts = pointsTable[index] ?? 5;
      const diamondBonus = Math.min(50, Math.floor(car.totalDiamonds / 20));
      participants.push({
        rank,
        userId: car.userId,
        uniqueId: car.uniqueId,
        nickname: car.nickname,
        avatarUrl: car.avatarUrl,
        totalDiamonds: car.totalDiamonds,
        finishTimeMs: Math.round(car.finishTimeMs),
        level: car.level,
        isBot: car.isBot,
        points: basePts + diamondBonus,
      });
    });

    this.podium = sorted.slice(0, 3).map((car, idx) => ({
      rank: (idx + 1) as 1 | 2 | 3,
      userId: car.userId,
      uniqueId: car.uniqueId,
      nickname: car.nickname,
      initials: car.initials,
      avatarUrl: car.avatarUrl,
      totalDiamonds: car.totalDiamonds,
      finishTimeMs: Math.round(car.finishTimeMs),
      level: car.level,
      isBot: car.isBot,
    }));

    this.phase = 'FINISH';
    this.phaseDurationMs = this.config.raceRules.finishSec * 1000;
    this.phaseRemainingMs = this.phaseDurationMs;
    this.hazards = [];

    this.hooks.onMatchComplete?.({
      matchId: this.matchId,
      seed: this.seed,
      completedAt: this.nowMs,
      matchDiamonds: this.matchDiamonds,
      participants,
      podium: this.podium,
    });
  }

  private tickFinish(dtMs: number): void {
    this.phaseRemainingMs -= dtMs;
    if (this.phaseRemainingMs <= 0) {
      this.phase = 'INTERMISSION';
      this.phaseDurationMs = this.config.raceRules.intermissionSec * 1000;
      this.phaseRemainingMs = this.phaseDurationMs;
    }
  }

  private tickIntermission(dtMs: number): void {
    this.phaseRemainingMs -= dtMs;
    if (this.phaseRemainingMs <= 0) {
      this.startNewLobby();
    }
  }

  private startNewLobby(): void {
    const rules = this.config.raceRules;
    this.matchId++;
    this.seed = ((this.seed * 1664525 + 1013904223) >>> 0) || 1;
    this.rng = new SeededRng(this.seed);

    this.phase = 'LOBBY';
    this.phaseDurationMs = rules.lobbyTimeoutSec * 1000;
    this.phaseRemainingMs = this.phaseDurationMs;
    this.raceElapsedMs = 0;
    this.firstFinishElapsedMs = null;
    this.lobbyTimerActive = false;
    this.matchDiamonds = 0;
    this.cars = [];
    this.podium = [];
    this.hazards = [];

    // Promote waiting viewers from FIFO queue into the new lobby
    while (this.queue.length > 0 && this.cars.length < rules.maxPlayers) {
      const next = this.queue.shift()!;
      const car = this.addPlayerCar({
        userId: next.userId,
        uniqueId: next.uniqueId,
        nickname: next.nickname,
        avatarUrl: next.avatarUrl,
        diamonds: next.diamonds,
        isBot: false,
      });
      this.matchDiamonds += next.diamonds;
      const resolved = resolveGiftItem(next.firstGiftName, next.diamonds, this.config);
      this.applyItemToCar(car, resolved.itemId);
    }

    if (this.cars.length > 0) {
      this.lobbyTimerActive = true;
    }
    if (this.cars.length >= rules.maxPlayers) {
      this.enterCountdown();
    }
  }

  private fillWithBots(targetCount: number): void {
    const maxSlots = Math.min(targetCount, this.config.raceRules.maxPlayers);
    let botIdx = 1;
    while (this.cars.length < maxSlots) {
      const botId = `bot_${this.matchId}_${botIdx}`;
      this.addPlayerCar({
        userId: botId,
        uniqueId: `bot_racer_${botIdx}`,
        nickname: `BOT #${botIdx}`,
        avatarUrl: '',
        diamonds: 0,
        isBot: true,
      });
      botIdx++;
    }
  }

  // ---- Popups & FX helpers ----

  private pushPopup(input: Omit<PopupEventSnapshot, 'id' | 'key' | 'remainingMs'>): void {
    const key = `${input.uniqueId}:${input.giftName}:${input.itemId}:${input.itemLabel}`;
    const existing = this.popups.find((p) => p.key === key);
    if (existing) {
      existing.count += input.count;
      existing.totalDiamonds += input.totalDiamonds;
      existing.remainingMs = POPUP_DURATION_MS;
      return;
    }

    const popup: PopupEventSnapshot = {
      ...input,
      id: `pop_${this.nextPopupSeq++}`,
      key,
      remainingMs: input.goldenBanner ? 6000 : input.shoutout ? 4800 : POPUP_DURATION_MS,
    };

    if (this.popups.length >= MAX_SIMULTANEOUS_POPUPS) {
      // Evict lowest-priority non-banner/non-shoutout popup first
      const evictIdx = this.popups.findIndex((p) => !p.goldenBanner && !p.shoutout);
      this.popups.splice(evictIdx >= 0 ? evictIdx : 0, 1);
    }
    this.popups.push(popup);
  }

  private updatePopups(dtMs: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i]!;
      p.remainingMs -= dtMs;
      if (p.remainingMs <= 0) {
        this.popups.splice(i, 1);
      }
    }
  }

  private emitFx(ev: Omit<FxTriggerEvent, 'id' | 'createdAt'>): void {
    this.fxEvents.push({
      ...ev,
      id: this.nextFxId++,
      createdAt: this.nowMs,
    });
    if (this.fxEvents.length > MAX_FX_EVENTS) {
      this.fxEvents.splice(0, this.fxEvents.length - MAX_FX_EVENTS);
    }
  }

  private pruneFxEvents(): void {
    const cutoff = this.nowMs - FX_RETENTION_MS;
    while (this.fxEvents.length > 0 && this.fxEvents[0]!.createdAt < cutoff) {
      this.fxEvents.shift();
    }
  }

  private computeNextMatchInMs(): number {
    const rules = this.config.raceRules;
    switch (this.phase) {
      case 'LOBBY':
        return this.lobbyTimerActive ? Math.max(0, Math.round(this.phaseRemainingMs)) : 0;
      case 'COUNTDOWN':
        return Math.max(0, Math.round(this.phaseRemainingMs));
      case 'RACING':
        return Math.max(
          0,
          Math.round(this.phaseRemainingMs + (rules.finishSec + rules.intermissionSec) * 1000),
        );
      case 'FINISH':
        return Math.max(0, Math.round(this.phaseRemainingMs + rules.intermissionSec * 1000));
      case 'INTERMISSION':
        return Math.max(0, Math.round(this.phaseRemainingMs));
    }
  }
}

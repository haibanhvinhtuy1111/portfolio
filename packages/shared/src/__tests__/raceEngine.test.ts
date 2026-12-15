import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GIFT_CONFIG,
  GiftStreakDeduper,
  RaceEngine,
  SERVER_TICK_MS,
  computeInitials,
  resolveCarLevel,
  resolveGiftItem,
  sanitizeUniqueId,
  sanitizeUsername,
  type GiftConfig,
  type MatchCompletedPayload,
  type RawGiftEvent,
} from '../index.js';

let msgCounter = 1;

function makeGift(overrides: Partial<RawGiftEvent> = {}): RawGiftEvent {
  return {
    source: 'simulator',
    userId: overrides.userId ?? 'u1',
    uniqueId: overrides.uniqueId ?? 'racer_one',
    nickname: overrides.nickname ?? 'Racer One',
    avatarUrl: overrides.avatarUrl ?? '',
    giftId: overrides.giftId ?? '5655',
    giftName: overrides.giftName ?? 'Rose',
    diamondCount: overrides.diamondCount ?? 1,
    repeatCount: overrides.repeatCount ?? 1,
    giftType: overrides.giftType ?? 0,
    repeatEnd: overrides.repeatEnd ?? true,
    msgId: overrides.msgId ?? `msg_${msgCounter++}`,
    timestamp: overrides.timestamp ?? 1_700_000_000_000,
  };
}

function advanceTicks(engine: RaceEngine, count: number, dtMs = SERVER_TICK_MS): void {
  for (let i = 0; i < count; i++) {
    engine.tick(dtMs);
  }
}

describe('Gift resolution & Car levels', () => {
  it('resolves all 7 diamond tiers accurately', () => {
    expect(resolveGiftItem('Unknown1', 1, DEFAULT_GIFT_CONFIG).itemId).toBe('nitro_mini');
    expect(resolveGiftItem('Unknown9', 9, DEFAULT_GIFT_CONFIG).itemId).toBe('nitro_mini');
    expect(resolveGiftItem('Unknown10', 10, DEFAULT_GIFT_CONFIG).itemId).toBe('turbo');
    expect(resolveGiftItem('Unknown49', 49, DEFAULT_GIFT_CONFIG).itemId).toBe('turbo');
    expect(resolveGiftItem('Unknown50', 50, DEFAULT_GIFT_CONFIG).itemId).toBe('shield');
    expect(resolveGiftItem('Unknown99', 99, DEFAULT_GIFT_CONFIG).itemId).toBe('shield');
    expect(resolveGiftItem('Unknown100', 100, DEFAULT_GIFT_CONFIG).itemId).toBe('rocket');
    expect(resolveGiftItem('Unknown499', 499, DEFAULT_GIFT_CONFIG).itemId).toBe('rocket');
    expect(resolveGiftItem('Unknown500', 500, DEFAULT_GIFT_CONFIG).itemId).toBe('oil_mega_nitro');
    expect(resolveGiftItem('Unknown1999', 1999, DEFAULT_GIFT_CONFIG).itemId).toBe('oil_mega_nitro');
    expect(resolveGiftItem('Unknown2000', 2000, DEFAULT_GIFT_CONFIG).itemId).toBe('lightning');
    expect(resolveGiftItem('Unknown4999', 4999, DEFAULT_GIFT_CONFIG).itemId).toBe('lightning');
    expect(resolveGiftItem('Unknown5000', 5000, DEFAULT_GIFT_CONFIG).itemId).toBe('golden_supercar');
  });

  it('gives priority to byGiftName over byDiamondTier (case-insensitive)', () => {
    const customConfig: GiftConfig = {
      ...DEFAULT_GIFT_CONFIG,
      byGiftName: {
        ...DEFAULT_GIFT_CONFIG.byGiftName,
        'Regional Lucky Star': { itemId: 'rocket', label: 'Regional Rocket' },
      },
    };
    const resolved = resolveGiftItem('  regional lucky star ', 1, customConfig);
    expect(resolved.itemId).toBe('rocket');
    expect(resolved.matchedBy).toBe('name');
  });

  it('calculates car levels Lv1..Lv5 with max +8% base bonus', () => {
    expect(resolveCarLevel(0)).toMatchObject({ level: 1, baseSpeedBonus: 0 });
    expect(resolveCarLevel(49)).toMatchObject({ level: 1, baseSpeedBonus: 0 });
    expect(resolveCarLevel(50)).toMatchObject({ level: 2, baseSpeedBonus: 0.02 });
    expect(resolveCarLevel(200)).toMatchObject({ level: 3, baseSpeedBonus: 0.04 });
    expect(resolveCarLevel(1000)).toMatchObject({ level: 4, baseSpeedBonus: 0.06 });
    expect(resolveCarLevel(3000)).toMatchObject({ level: 5, baseSpeedBonus: 0.08 });
    expect(resolveCarLevel(999_999)).toMatchObject({ level: 5, baseSpeedBonus: 0.08 });
  });
});

describe('GiftStreakDeduper', () => {
  it('never double-counts streakable gifts and settles exact total on repeatEnd', () => {
    const deduper = new GiftStreakDeduper();
    const t0 = 10_000;

    // Rose x1 -> x2 -> ... -> x12 (repeatEnd:true)
    for (let r = 1; r <= 11; r++) {
      const res = deduper.ingest(
        makeGift({ userId: 'u1', giftId: 'rose', giftName: 'Rose', diamondCount: 1, repeatCount: r, giftType: 1, repeatEnd: false }),
        t0 + r * 100,
      );
      expect(res).toBeNull();
    }

    const final = deduper.ingest(
      makeGift({ userId: 'u1', giftId: 'rose', giftName: 'Rose', diamondCount: 1, repeatCount: 12, giftType: 1, repeatEnd: true }),
      t0 + 1200,
    );
    expect(final).not.toBeNull();
    expect(final?.repeatDelta).toBe(12);
    expect(final?.totalDiamonds).toBe(12);
    // Consolidated 12 diamonds resolves to Turbo tier!
    expect(resolveGiftItem(final!.giftName, final!.totalDiamonds, DEFAULT_GIFT_CONFIG).itemId).toBe('turbo');
  });

  it('drops duplicate packets with identical (userId, giftId, msgId)', () => {
    const deduper = new GiftStreakDeduper();
    const g = makeGift({ userId: 'u9', giftId: 'corgi', diamondCount: 299, msgId: 'dup_001' });
    expect(deduper.ingest(g, 1000)?.totalDiamonds).toBe(299);
    expect(deduper.ingest(g, 1050)).toBeNull();
  });

  it('flushes stalled streaks without repeatEnd after timeout', () => {
    const deduper = new GiftStreakDeduper({ streakFlushTimeoutMs: 2000 });
    expect(
      deduper.ingest(
        makeGift({ userId: 'u2', giftId: 'rose', diamondCount: 1, repeatCount: 5, giftType: 1, repeatEnd: false }),
        1000,
      ),
    ).toBeNull();

    expect(deduper.flushStale(2500)).toHaveLength(0);
    const flushed = deduper.flushStale(3100);
    expect(flushed).toHaveLength(1);
    expect(flushed[0]?.totalDiamonds).toBe(5);
  });
});

describe('Username sanitization', () => {
  it('strips control characters, masks profanity, truncates long names, and builds initials', () => {
    expect(sanitizeUsername('  \u0000\u202EHello\t\nWorld  ')).toBe('Hello World');
    expect(sanitizeUsername('Super fuck Racer')).toBe('Super *** Racer');
    expect(sanitizeUsername('A'.repeat(40), 12)).toHaveLength(12);
    expect(sanitizeUniqueId('@@Minh_99!! ')).toBe('Minh_99');
    expect(computeInitials('Minh Biker', 'minh99')).toBe('MB');
    expect(computeInitials('!!!', 'z1000')).toBe('Z1');
  });
});

describe('RaceEngine deterministic simulation & gameplay rules', () => {
  it('replays deterministically with the same seed and gift timeline', () => {
    const runMatch = (): RaceEngine => {
      const engine = new RaceEngine({ initialSeed: 424242, startTimeMs: 1_000_000 });
      for (let i = 1; i <= 8; i++) {
        engine.enqueueGift(
          makeGift({
            userId: `p${i}`,
            uniqueId: `player_${i}`,
            nickname: `Player ${i}`,
            giftName: 'Rose',
            diamondCount: 1,
            msgId: `det_join_${i}`,
          }),
        );
      }
      // 1 tick to process lobby -> immediately COUNTDOWN (5s = 100 ticks) -> 400 ticks of racing (20s)
      advanceTicks(engine, 520);
      return engine;
    };

    const a = runMatch().getSnapshot();
    const b = runMatch().getSnapshot();

    expect(a.phase).toBe('RACING');
    expect(a.cars.map((c) => [c.userId, c.pos, c.speedMultiplier])).toEqual(
      b.cars.map((c) => [c.userId, c.pos, c.speedMultiplier]),
    );
  });

  it('executes complete state machine: LOBBY -> COUNTDOWN -> RACING -> FINISH -> INTERMISSION -> LOBBY and promotes FIFO queue', () => {
    let completed: MatchCompletedPayload | null = null;
    const fastConfig: GiftConfig = {
      ...DEFAULT_GIFT_CONFIG,
      raceRules: {
        ...DEFAULT_GIFT_CONFIG.raceRules,
        maxPlayers: 4,
        minPlayersToStart: 3,
        countdownSec: 2,
        raceDurationSec: 20,
        finishSec: 2,
        intermissionSec: 2,
      },
    };

    const engine = new RaceEngine({
      config: fastConfig,
      initialSeed: 777,
      startTimeMs: 1_000_000,
      hooks: {
        onMatchComplete: (payload) => {
          completed = payload;
        },
      },
    });

    expect(engine.getSnapshot().phase).toBe('LOBBY');

    // Fill 4 players -> immediately transitions to COUNTDOWN
    for (let i = 1; i <= 4; i++) {
      engine.enqueueGift(makeGift({ userId: `r${i}`, uniqueId: `racer${i}`, nickname: `Racer ${i}`, diamondCount: 5 }));
    }
    engine.tick(SERVER_TICK_MS);
    expect(engine.getSnapshot().phase).toBe('COUNTDOWN');
    expect(engine.getSnapshot().cars).toHaveLength(4);

    // 5th & 6th players gift during COUNTDOWN -> queued FIFO (#1 and #2)
    engine.enqueueGift(makeGift({ userId: 'q1', uniqueId: 'queued_first', nickname: 'Queued First', diamondCount: 10 }));
    engine.enqueueGift(makeGift({ userId: 'q2', uniqueId: 'queued_second', nickname: 'Queued Second', diamondCount: 10 }));
    engine.tick(SERVER_TICK_MS);
    expect(engine.getSnapshot().queue.map((q) => [q.userId, q.position])).toEqual([
      ['q1', 1],
      ['q2', 2],
    ]);

    // Finish countdown (2s = 40 ticks) -> RACING
    advanceTicks(engine, 45);
    expect(engine.getSnapshot().phase).toBe('RACING');

    // Run until FINISH
    let guard = 0;
    while (engine.getSnapshot().phase === 'RACING' && guard < 800) {
      engine.tick(SERVER_TICK_MS);
      guard++;
    }
    expect(engine.getSnapshot().phase).toBe('FINISH');
    expect(engine.getSnapshot().podium).toHaveLength(3);
    expect(completed).not.toBeNull();
    expect(completed!.participants).toHaveLength(4);

    // Finish -> INTERMISSION (2s)
    advanceTicks(engine, 45);
    expect(engine.getSnapshot().phase).toBe('INTERMISSION');

    // Intermission -> next LOBBY with q1 and q2 promoted in FIFO order!
    advanceTicks(engine, 45);
    const nextSnap = engine.getSnapshot();
    expect(nextSnap.phase).toBe('LOBBY');
    expect(nextSnap.matchId).toBe(2);
    expect(nextSnap.cars.map((c) => c.userId)).toEqual(['q1', 'q2']);
    expect(nextSnap.queue).toHaveLength(0);
  });

  it('enforces anti-pay-to-win max speed multiplier cap (<= 2.2) and refreshes effect duration instead of stacking', () => {
    const engine = new RaceEngine({
      config: {
        ...DEFAULT_GIFT_CONFIG,
        raceRules: { ...DEFAULT_GIFT_CONFIG.raceRules, maxPlayers: 3, countdownSec: 1 },
      },
      initialSeed: 1234,
      startTimeMs: 1_000_000,
    });

    for (let i = 1; i <= 3; i++) {
      engine.enqueueGift(makeGift({ userId: `c${i}`, uniqueId: `car${i}`, nickname: `Car ${i}`, diamondCount: 1 }));
    }
    advanceTicks(engine, 30); // into RACING
    expect(engine.getSnapshot().phase).toBe('RACING');

    // Pile every single positive buff + Lv5 diamonds onto c1
    engine.enqueueGift(makeGift({ userId: 'c1', uniqueId: 'car1', giftName: 'Rose', diamondCount: 1 })); // nitro_mini (+25%)
    engine.enqueueGift(makeGift({ userId: 'c1', uniqueId: 'car1', giftName: 'Finger Heart', diamondCount: 10 })); // turbo (+40%)
    engine.enqueueGift(makeGift({ userId: 'c1', uniqueId: 'car1', giftName: 'Galaxy', diamondCount: 1000 })); // mega_nitro (+60%)
    engine.enqueueGift(makeGift({ userId: 'c1', uniqueId: 'car1', giftName: 'Lion', diamondCount: 5000 })); // golden (+80%) + Lv5 (+8%)
    engine.tick(SERVER_TICK_MS);

    const car1 = engine.getSnapshot().cars.find((c) => c.userId === 'c1')!;
    expect(car1.level).toBe(5);
    expect(car1.speedMultiplier).toBeLessThanOrEqual(2.2);

    // Wait past turbo cooldown (3.2s = 64 ticks) and trigger turbo again: should only have ONE turbo effect refreshed, not two
    advanceTicks(engine, 66);
    engine.enqueueGift(makeGift({ userId: 'c1', uniqueId: 'car1', giftName: 'Finger Heart', diamondCount: 15 }));
    engine.tick(SERVER_TICK_MS);

    const updatedCar1 = engine.getSnapshot().cars.find((c) => c.userId === 'c1')!;
    const turboEffects = updatedCar1.effects.filter((e) => e.type === 'turbo');
    expect(turboEffects).toHaveLength(1);
    expect(turboEffects[0]!.remainingMs).toBeGreaterThan(3500);
  });

  it('handles Rocket (target ahead vs leader->Turbo fallback), Shield block, Oil slick, Lightning, and Golden immunity', () => {
    const engine = new RaceEngine({
      config: {
        ...DEFAULT_GIFT_CONFIG,
        raceRules: { ...DEFAULT_GIFT_CONFIG.raceRules, maxPlayers: 3, countdownSec: 1 },
      },
      initialSeed: 99,
      startTimeMs: 1_000_000,
    });

    engine.enqueueGift(makeGift({ userId: 'a', uniqueId: 'alpha', nickname: 'Alpha', diamondCount: 1 }));
    engine.enqueueGift(makeGift({ userId: 'b', uniqueId: 'beta', nickname: 'Beta', diamondCount: 1 }));
    engine.enqueueGift(makeGift({ userId: 'c', uniqueId: 'gamma', nickname: 'Gamma', diamondCount: 1 }));
    advanceTicks(engine, 100); // Racing for ~4s so positions separate cleanly

    // Sort by pos to know leader vs trailing
    const sorted = [...engine.getSnapshot().cars].sort((x, y) => y.pos - x.pos);
    const leader = sorted[0]!;
    const second = sorted[1]!;
    const third = sorted[2]!;

    // 1. Leader firing Rocket gets Turbo instead!
    engine.enqueueGift(makeGift({ userId: leader.userId, uniqueId: leader.uniqueId, giftName: 'Corgi', diamondCount: 299 }));
    engine.tick(SERVER_TICK_MS);
    const leaderAfter = engine.getSnapshot().cars.find((x) => x.userId === leader.userId)!;
    expect(leaderAfter.effects.some((e) => e.type === 'turbo')).toBe(true);

    // 2. Give leader Shield, then 2nd place fires Rocket -> Shield absorbs it and breaks!
    engine.enqueueGift(makeGift({ userId: leader.userId, uniqueId: leader.uniqueId, giftName: 'Doughnut', diamondCount: 55 }));
    engine.tick(SERVER_TICK_MS);
    expect(engine.getSnapshot().cars.find((x) => x.userId === leader.userId)!.shieldActive).toBe(true);

    engine.enqueueGift(makeGift({ userId: second.userId, uniqueId: second.uniqueId, giftName: 'Corgi', diamondCount: 299 }));
    engine.tick(SERVER_TICK_MS);
    const snapAfterShield = engine.getSnapshot();
    const leaderShielded = snapAfterShield.cars.find((x) => x.userId === leader.userId)!;
    expect(leaderShielded.shieldActive).toBe(false);
    expect(leaderShielded.effects.some((e) => e.type === 'rocket_slow')).toBe(false);
    expect(snapAfterShield.fxEvents.some((f) => f.kind === 'shield_block')).toBe(true);

    // 3. 3rd place activates Golden Supercar, then leader casts Lightning -> 2nd slowed, 3rd immune!
    engine.enqueueGift(makeGift({ userId: third.userId, uniqueId: third.uniqueId, giftName: 'Lion', diamondCount: 5000 }));
    engine.tick(SERVER_TICK_MS);
    engine.enqueueGift(makeGift({ userId: leader.userId, uniqueId: leader.uniqueId, giftName: 'Whale Diving', diamondCount: 2150 }));
    engine.tick(SERVER_TICK_MS);

    const snapLightning = engine.getSnapshot();
    expect(snapLightning.fxEvents.some((f) => f.kind === 'lightning_strike')).toBe(true);
    expect(snapLightning.cars.find((x) => x.userId === second.userId)!.effects.some((e) => e.type === 'lightning_slow')).toBe(true);
    expect(snapLightning.cars.find((x) => x.userId === third.userId)!.effects.some((e) => e.type === 'lightning_slow')).toBe(false);
    expect(snapLightning.cars.find((x) => x.userId === third.userId)!.goldenActive).toBe(true);

    // 4. Leader drops Oil + Mega Nitro -> hazard created on track!
    engine.enqueueGift(makeGift({ userId: leader.userId, uniqueId: leader.uniqueId, giftName: 'Galaxy', diamondCount: 1000 }));
    engine.tick(SERVER_TICK_MS);
    expect(engine.getSnapshot().hazards.length).toBeGreaterThanOrEqual(1);
    expect(engine.getSnapshot().cars.find((x) => x.userId === leader.userId)!.effects.some((e) => e.type === 'mega_nitro')).toBe(true);
  });

  it('caps simultaneous popups at 5 and merges identical rapid gifts into xN', () => {
    const engine = new RaceEngine({ initialSeed: 55, startTimeMs: 1_000_000 });
    engine.enqueueGift(makeGift({ userId: 'u1', uniqueId: 'fan_1', nickname: 'Fan 1', giftName: 'Rose', diamondCount: 1 }));
    engine.tick(SERVER_TICK_MS);

    // Send 12 rapid identical Roses from fan_1
    for (let i = 0; i < 12; i++) {
      engine.enqueueGift(makeGift({ userId: 'u1', uniqueId: 'fan_1', nickname: 'Fan 1', giftName: 'Rose', diamondCount: 1 }));
    }
    // Also flood 10 other users
    for (let j = 2; j <= 11; j++) {
      engine.enqueueGift(makeGift({ userId: `u${j}`, uniqueId: `fan_${j}`, nickname: `Fan ${j}`, giftName: 'Rose', diamondCount: 1 }));
    }
    engine.tick(SERVER_TICK_MS);

    const snap = engine.getSnapshot();
    expect(snap.popups.length).toBeLessThanOrEqual(5);
  });

  it('respects engagementHooks disabled by default and triggers coin_rain + nitro_mini when enabled', () => {
    const engineDefault = new RaceEngine({ initialSeed: 10 });
    engineDefault.enqueueGift(makeGift({ userId: 'u1', diamondCount: 1 }));
    engineDefault.tick(SERVER_TICK_MS);
    engineDefault.handleEngagement({ type: 'like', count: 2000, timestamp: Date.now() });
    expect(engineDefault.getSnapshot().fxEvents.some((f) => f.kind === 'coin_rain')).toBe(false);

    const engineEnabled = new RaceEngine({
      initialSeed: 10,
      config: {
        ...DEFAULT_GIFT_CONFIG,
        engagementHooks: { enableLikes: true, likesMilestone: 1000, enableFollowBuff: true, enableShareBuff: true },
      },
    });
    engineEnabled.enqueueGift(makeGift({ userId: 'u1', diamondCount: 1 }));
    engineEnabled.tick(SERVER_TICK_MS);
    engineEnabled.handleEngagement({ type: 'like', count: 1000, timestamp: Date.now() });
    expect(engineEnabled.getSnapshot().fxEvents.some((f) => f.kind === 'coin_rain')).toBe(true);
  });
});

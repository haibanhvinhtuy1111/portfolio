import { performance } from 'node:perf_hooks';
import { encode } from '@msgpack/msgpack';
import { DEFAULT_GIFT_CONFIG, RaceEngine, SERVER_TICK_MS, type RawGiftEvent } from '@race/shared';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`LOAD TEST ASSERTION FAILED: ${message}`);
  }
}

function runBurstTest(): void {
  console.log('\n=== [1/2] BURST TEST: 200 gifts/sec for 3 seconds (600 gifts, 20Hz ticks + MessagePack) ===');
  const engine = new RaceEngine({
    config: {
      ...DEFAULT_GIFT_CONFIG,
      raceRules: { ...DEFAULT_GIFT_CONFIG.raceRules, countdownSec: 1 },
    },
    initialSeed: 9001,
    startTimeMs: 1_000_000,
  });

  // Fill 8 racers and advance into RACING
  for (let i = 1; i <= 8; i++) {
    engine.enqueueGift({
      source: 'simulator',
      userId: `b_u${i}`,
      uniqueId: `burst_user_${i}`,
      nickname: `Burst User ${i}`,
      avatarUrl: '',
      giftId: '5655',
      giftName: 'Rose',
      diamondCount: 1,
      repeatCount: 1,
      giftType: 0,
      repeatEnd: true,
      msgId: `init_${i}`,
      timestamp: 1_000_000,
    });
  }
  for (let t = 0; t < 25; t++) engine.tick(SERVER_TICK_MS);
  assert(engine.getSnapshot().phase === 'RACING', 'Engine must be in RACING phase before burst');

  const tickTimesMs: number[] = [];
  let maxSnapshotBytes = 0;
  let maxPopups = 0;
  let seq = 1;

  // 60 ticks (3 seconds) × 10 gifts/tick = 200 gifts/sec = 600 gifts
  for (let tick = 0; tick < 60; tick++) {
    for (let k = 0; k < 10; k++) {
      const uid = (seq % 12) + 1;
      const ev: RawGiftEvent = {
        source: 'simulator',
        userId: `b_u${uid}`,
        uniqueId: `burst_user_${uid}`,
        nickname: `Burst User ${uid}`,
        avatarUrl: '',
        giftId: k % 3 === 0 ? '5487' : '5655',
        giftName: k % 3 === 0 ? 'Finger Heart' : 'Rose',
        diamondCount: k % 3 === 0 ? 10 : 1,
        repeatCount: 1,
        giftType: 0,
        repeatEnd: true,
        msgId: `burst_${seq++}`,
        timestamp: 1_002_000 + tick * 50,
      };
      engine.enqueueGift(ev);
    }

    const t0 = performance.now();
    engine.tick(SERVER_TICK_MS);
    const snap = engine.getSnapshot();
    const encoded = encode(snap);
    const elapsed = performance.now() - t0;

    tickTimesMs.push(elapsed);
    if (encoded.byteLength > maxSnapshotBytes) maxSnapshotBytes = encoded.byteLength;
    if (snap.popups.length > maxPopups) maxPopups = snap.popups.length;
  }

  const diag = engine.getDiagnostics();
  const avgTickMs = tickTimesMs.reduce((a, b) => a + b, 0) / tickTimesMs.length;
  const maxTickMs = Math.max(...tickTimesMs);

  console.log({
    totalGiftsProcessed: diag.totalGiftsProcessed,
    droppedQueueEvents: diag.droppedQueueEvents,
    avgTickPlusMsgPackMs: Number(avgTickMs.toFixed(3)),
    maxTickPlusMsgPackMs: Number(maxTickMs.toFixed(3)),
    maxSnapshotBytes,
    maxSimultaneousPopups: maxPopups,
  });

  assert(diag.droppedQueueEvents === 0, `Expected 0 dropped events, got ${diag.droppedQueueEvents}`);
  assert(diag.totalGiftsProcessed === 608, `Expected 608 processed gifts, got ${diag.totalGiftsProcessed}`);
  assert(maxPopups <= 5, `Popups exceeded cap of 5: ${maxPopups}`);
  assert(avgTickMs < 20, `Average tick + MessagePack time exceeded 20ms: ${avgTickMs.toFixed(2)}ms`);
}

function runSixHourSoakTest(): void {
  console.log('\n=== [2/2] 6-HOUR ACCELERATED SOAK TEST (21,600s = 432,000 ticks, heap stability) ===');
  let matchesCompleted = 0;
  const engine = new RaceEngine({
    config: DEFAULT_GIFT_CONFIG,
    initialSeed: 202606,
    startTimeMs: 1_000_000,
    hooks: {
      onMatchComplete: () => {
        matchesCompleted++;
      },
    },
  });

  const TOTAL_TICKS = 6 * 3600 * 20; // 432,000 ticks = 6 simulated hours at 20Hz
  const HOUR_TICKS = 3600 * 20;
  const heapSamplesMb: number[] = [];
  let msgSeq = 1;

  const tStart = performance.now();
  for (let tick = 1; tick <= TOTAL_TICKS; tick++) {
    // Inject 1 organic gift every 20 ticks (1 gift/sec = 21,600 gifts across 6 hours)
    if (tick % 20 === 0) {
      const userIdx = (msgSeq % 24) + 1;
      engine.enqueueGift({
        source: 'simulator',
        userId: `soak_u${userIdx}`,
        uniqueId: `soak_driver_${userIdx}`,
        nickname: `Soak Driver ${userIdx}`,
        avatarUrl: '',
        giftId: msgSeq % 10 === 0 ? '7934' : '5655',
        giftName: msgSeq % 10 === 0 ? 'Galaxy' : 'Rose',
        diamondCount: msgSeq % 10 === 0 ? 1000 : 1,
        repeatCount: 1,
        giftType: 0,
        repeatEnd: true,
        msgId: `soak_${msgSeq++}`,
        timestamp: 1_000_000 + tick * SERVER_TICK_MS,
      });
    }

    engine.tick(SERVER_TICK_MS);

    if (tick % HOUR_TICKS === 0) {
      const hour = tick / HOUR_TICKS;
      const heapMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2));
      heapSamplesMb.push(heapMb);
      const diag = engine.getDiagnostics();
      console.log(`Hour ${hour}/6:`, {
        matchesCompleted,
        heapUsedMB: heapMb,
        dedupCacheSize: diag.dedupCacheSize,
        fxEvents: diag.fxEventsCount,
        popups: diag.popupsCount,
        hazards: diag.hazardsCount,
        queueLen: diag.queueLength,
      });
      assert(diag.dedupCacheSize <= 4000, `Dedup cache unbounded: ${diag.dedupCacheSize}`);
      assert(diag.fxEventsCount <= 40, `FX queue unbounded: ${diag.fxEventsCount}`);
      assert(diag.popupsCount <= 5, `Popup list unbounded: ${diag.popupsCount}`);
    }
  }

  const wallSec = ((performance.now() - tStart) / 1000).toFixed(2);
  const firstHourHeap = heapSamplesMb[0] ?? 0;
  const finalHourHeap = heapSamplesMb[heapSamplesMb.length - 1] ?? 0;
  const heapDeltaMb = Number((finalHourHeap - firstHourHeap).toFixed(2));

  console.log({
    simulatedHours: 6,
    wallTimeSec: Number(wallSec),
    matchesCompleted,
    heapSamplesMb,
    heapGrowthH1ToH6Mb: heapDeltaMb,
  });

  assert(matchesCompleted >= 100, `Expected >=100 completed matches in 6h soak, got ${matchesCompleted}`);
  assert(heapDeltaMb < 25, `Suspected memory leak: heap grew by ${heapDeltaMb} MB between Hour 1 and Hour 6`);
}

runBurstTest();
runSixHourSoakTest();
console.log('\n✅ ALL LOAD & 6-HOUR SOAK TESTS PASSED!');

import test from 'node:test';
import assert from 'node:assert/strict';

import { TIKTOK_GIFTS, matchGiftMeta } from '../data/gifts.js';
import { RaceEngine } from '../race/RaceEngine.js';
import { parseTikTokMessage } from '../race/TikTokConnector.js';

test('Gift catalog & TikFinity/Bridge WebSocket message parsing work accurately', () => {
  assert.ok(TIKTOK_GIFTS.length >= 7);

  const rose = parseTikTokMessage(
    JSON.stringify({
      event: 'gift',
      data: {
        uniqueId: 'minh_biker',
        nickname: 'Minh Biker',
        giftName: 'Rose',
        repeatCount: 3,
        diamondCount: 1,
        profilePictureUrl: 'https://example.com/a.jpg',
      },
    }),
  );
  assert.equal(rose.kind, 'gift');
  assert.equal(rose.uniqueId, 'minh_biker');
  assert.equal(rose.coins, 3);
  assert.equal(rose.emoji, '🌹');

  // Streak ticks with repeatEnd:false are skipped cleanly
  const intermediate = parseTikTokMessage({
    event: 'gift',
    data: { uniqueId: 'a', giftType: 1, repeatEnd: false },
  });
  assert.equal(intermediate, null);

  assert.equal(matchGiftMeta('Sư Tử Vàng', 29999).id, 'lion');
});

test('Sending gifts enters viewers into the race and auto-starts countdown', () => {
  const engine = new RaceEngine();
  assert.equal(engine.phase, 'LOBBY');

  engine.handleGift({ uniqueId: 'u1', nickname: 'Lan', giftName: 'Hoa Hồng', coins: 1 });
  assert.equal(engine.racers.length, 1);
  assert.equal(engine.phase, 'LOBBY');

  engine.handleGift({ uniqueId: 'u2', nickname: 'Nam', giftName: 'Bình Nitro', coins: 50 });
  assert.equal(engine.racers.length, 2);
  assert.equal(engine.phase, 'COUNTDOWN');

  // Repeat gift from existing viewer boosts nitro charges instead of duplicating bike
  engine.handleGift({ uniqueId: 'u1', nickname: 'Lan', giftName: 'Tim Tay', coins: 5 });
  assert.equal(engine.racers.length, 2);
  assert.equal(engine.racers[0].nitroCharges, 1);
});

test('Full race finishes reliably, crowns a winner, updates leaderboard, and auto-loops next round', () => {
  const engine = new RaceEngine();
  engine.updateSettings({ raceDurationSeconds: 8, podiumSeconds: 2, autoLoop: true });

  engine.handleGift({ uniqueId: 'v1', nickname: 'An', giftName: 'Hoa Hồng', coins: 1 });
  engine.handleGift({ uniqueId: 'v2', nickname: 'Bình', giftName: 'Hoa Hồng', coins: 1 });
  engine.handleGift({ uniqueId: 'v3', nickname: 'Chi', giftName: 'Hoa Hồng', coins: 1 });

  engine.startRaceNow();
  assert.equal(engine.phase, 'RACING');

  // Late gift after race passes 30% queues viewer cleanly for next round
  for (let i = 0; i < 90; i++) engine.update(0.05);
  engine.handleGift({ uniqueId: 'v4', nickname: 'Dũng', giftName: 'Siêu Mô Tô', coins: 299 });

  // Step until podium reached
  let steps = 0;
  while (engine.phase === 'RACING' && steps < 600) {
    engine.update(0.05);
    steps++;
  }
  assert.equal(engine.phase, 'PODIUM', 'Race must reach PODIUM');
  assert.ok(engine.podium.length >= 3);
  const winner = engine.podium[0];
  assert.equal(engine.leaderboard[winner.uniqueId].wins, 1);

  // Step through podium timer -> auto-loops to round 2 with queued viewer enrolled
  for (let i = 0; i < 60; i++) engine.update(0.05);
  assert.equal(engine.roundNumber, 2);
  assert.ok(engine.racers.some((r) => r.uniqueId === 'v4'));
});

test('Pure Random mode distributes wins across different racers across multiple runs', () => {
  const winners = new Set();
  for (let trial = 0; trial < 20; trial++) {
    const engine = new RaceEngine();
    engine.updateSettings({ fairnessMode: 'pure_random', raceDurationSeconds: 8, autoLoop: false });
    for (let k = 1; k <= 4; k++) {
      engine.handleGift({ uniqueId: `p${k}`, nickname: `Tay Đua ${k}`, giftName: 'Hoa Hồng', coins: 1 });
    }
    engine.startRaceNow();
    let safety = 0;
    while (engine.phase === 'RACING' && safety < 500) {
      engine.update(0.05);
      safety++;
    }
    assert.equal(engine.phase, 'PODIUM');
    winners.add(engine.podium[0].uniqueId);
  }
  assert.ok(winners.size >= 2, `Expected multiple distinct random winners across 20 races, got ${winners.size}`);
});

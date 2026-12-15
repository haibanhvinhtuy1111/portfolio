import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_GIFT_CONFIG } from '@race/shared';
import { GiftConfigLoader } from '../configLoader.js';
import { RaceDatabase } from '../db/database.js';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'race-m3-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('RaceDatabase (SQLite persistence & 30-day privacy retention)', () => {
  it('persists match results, leaderboards, top gifters, bans, and purges records older than 30 days', () => {
    const db = new RaceDatabase(':memory:');
    const now = 1_750_000_000_000;
    const oldTs = now - 35 * 24 * 60 * 60 * 1000; // 35 days ago

    // Recent gift + match
    db.recordSettledGift({
      source: 'simulator',
      userId: 'u_recent',
      uniqueId: 'recent_star',
      nickname: 'Recent Star',
      avatarUrl: '',
      giftId: '7934',
      giftName: 'Galaxy',
      diamondCount: 1000,
      repeatDelta: 1,
      totalDiamonds: 1000,
      timestamp: now,
    });
    db.recordMatchCompletion({
      matchId: 1,
      seed: 100,
      completedAt: now,
      matchDiamonds: 1000,
      participants: [
        {
          rank: 1,
          userId: 'u_recent',
          uniqueId: 'recent_star',
          nickname: 'Recent Star',
          avatarUrl: '',
          totalDiamonds: 1000,
          finishTimeMs: 48_200,
          level: 4,
          isBot: false,
          points: 150,
        },
        {
          rank: 2,
          userId: 'bot_1',
          uniqueId: 'bot_racer_1',
          nickname: 'BOT #1',
          avatarUrl: '',
          totalDiamonds: 0,
          finishTimeMs: 49_000,
          level: 1,
          isBot: true,
          points: 65,
        },
      ],
      podium: [],
    });

    // Expired match & gift (35 days old)
    db.recordSettledGift({
      source: 'simulator',
      userId: 'u_old',
      uniqueId: 'old_user',
      nickname: 'Old User',
      avatarUrl: '',
      giftId: '5655',
      giftName: 'Rose',
      diamondCount: 5,
      repeatDelta: 1,
      totalDiamonds: 5,
      timestamp: oldTs,
    });
    db.recordMatchCompletion({
      matchId: 0,
      seed: 99,
      completedAt: oldTs,
      matchDiamonds: 5,
      participants: [
        {
          rank: 1,
          userId: 'u_old',
          uniqueId: 'old_user',
          nickname: 'Old User',
          avatarUrl: '',
          totalDiamonds: 5,
          finishTimeMs: 50_000,
          level: 1,
          isBot: false,
          points: 100,
        },
      ],
      podium: [],
    });

    // Leaderboard excludes bots and includes recent user
    const daily = db.getLeaderboard('daily', 10, now);
    expect(daily).toHaveLength(1);
    expect(daily[0]?.uniqueId).toBe('recent_star');
    expect(daily[0]?.wins).toBe(1);

    const topGifters = db.getTopGifters('weekly', 10, now);
    expect(topGifters).toHaveLength(1);
    expect(topGifters[0]?.totalDiamonds).toBe(1000);

    // Latest winner
    expect(db.getLatestWinner()?.uniqueId).toBe('recent_star');

    // Ban & Unban
    db.banUser('@Troll_User', 'Spam');
    expect(db.isBanned('any', 'troll_user')).toBe(true);
    db.unbanUser('troll_user');
    expect(db.isBanned('any', 'troll_user')).toBe(false);

    // 30-day retention purge deletes old rows while keeping recent ones
    const purged = db.purgeExpiredData(30, now);
    expect(purged.deletedMatches).toBe(1);
    expect(purged.deletedGifts).toBe(1);
    expect(purged.deletedUsers).toBe(1);

    expect(db.getLeaderboard('daily', 10, now)).toHaveLength(1);
    db.close();
  });
});

describe('GiftConfigLoader (Zod validation & atomic save)', () => {
  it('loads default, validates updates, and rejects invalid config cleanly', () => {
    const dir = createTempDir();
    const cfgPath = path.join(dir, 'gifts.json');
    const loader = new GiftConfigLoader(cfgPath);

    const initial = loader.loadInitial();
    expect(initial.byDiamondTier).toHaveLength(7);

    const updated = loader.saveConfig({
      ...DEFAULT_GIFT_CONFIG,
      matchGoalDiamonds: 5000,
    });
    expect(updated.matchGoalDiamonds).toBe(5000);

    // Reject malformed tier array
    expect(() => loader.saveConfig({ ...DEFAULT_GIFT_CONFIG, byDiamondTier: [] })).toThrow();
    loader.stopWatching();
  });
});

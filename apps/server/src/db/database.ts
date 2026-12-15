import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type {
  LeaderboardEntry,
  MatchCompletedPayload,
  SettledGiftEvent,
} from '@race/shared';

export interface BannedUserRecord {
  uniqueId: string;
  reason: string;
  createdAt: number;
}

export interface WinnerCardRecord {
  matchId: number;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  totalDiamonds: number;
  finishTimeMs: number;
  completedAt: number;
}

/**
 * Privacy-minimal SQLite persistence layer (better-sqlite3 WAL mode).
 * Stores ONLY public identifiers: userId, uniqueId, nickname, public avatarUrl, points & diamonds.
 * Enforces automatic 30-day data retention cleanup (`purgeExpiredData`).
 */
export class RaceDatabase {
  private readonly db: Database.Database;
  private readonly bannedUniqueIds = new Set<string>();

  constructor(dbFilePath: string) {
    if (dbFilePath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
    }
    this.db = new Database(dbFilePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
    this.reloadBanCache();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        unique_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar_url TEXT NOT NULL DEFAULT '',
        total_points INTEGER NOT NULL DEFAULT 0,
        total_diamonds INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        races INTEGER NOT NULL DEFAULT 0,
        last_seen_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id);
      CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users(last_seen_at);

      CREATE TABLE IF NOT EXISTS matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        engine_match_id INTEGER NOT NULL,
        seed INTEGER NOT NULL,
        match_diamonds INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_matches_completed_at ON matches(completed_at);

      CREATE TABLE IF NOT EXISTS match_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        match_row_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        unique_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar_url TEXT NOT NULL DEFAULT '',
        rank INTEGER NOT NULL,
        finish_time_ms INTEGER NOT NULL,
        diamonds INTEGER NOT NULL DEFAULT 0,
        points INTEGER NOT NULL DEFAULT 0,
        is_bot INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_match_results_completed ON match_results(completed_at);
      CREATE INDEX IF NOT EXISTS idx_match_results_user ON match_results(user_id);

      CREATE TABLE IF NOT EXISTS gift_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        unique_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar_url TEXT NOT NULL DEFAULT '',
        gift_name TEXT NOT NULL,
        diamonds INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_gift_logs_created ON gift_logs(created_at);

      CREATE TABLE IF NOT EXISTS banned_users (
        unique_id TEXT PRIMARY KEY,
        reason TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  recordSettledGift(gift: SettledGiftEvent): void {
    const now = gift.timestamp || Date.now();
    const upsertUser = this.db.prepare(`
      INSERT INTO users (user_id, unique_id, nickname, avatar_url, total_diamonds, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        unique_id = excluded.unique_id,
        nickname = excluded.nickname,
        avatar_url = CASE WHEN excluded.avatar_url != '' THEN excluded.avatar_url ELSE users.avatar_url END,
        total_diamonds = users.total_diamonds + excluded.total_diamonds,
        last_seen_at = excluded.last_seen_at
    `);
    const insertGift = this.db.prepare(`
      INSERT INTO gift_logs (user_id, unique_id, nickname, avatar_url, gift_name, diamonds, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const tx = this.db.transaction(() => {
      upsertUser.run(gift.userId, gift.uniqueId, gift.nickname, gift.avatarUrl, gift.totalDiamonds, now);
      insertGift.run(
        gift.userId,
        gift.uniqueId,
        gift.nickname,
        gift.avatarUrl,
        gift.giftName,
        gift.totalDiamonds,
        now,
      );
    });
    tx();
  }

  recordMatchCompletion(payload: MatchCompletedPayload): void {
    const insertMatch = this.db.prepare(`
      INSERT INTO matches (engine_match_id, seed, match_diamonds, completed_at)
      VALUES (?, ?, ?, ?)
    `);
    const insertResult = this.db.prepare(`
      INSERT INTO match_results (
        match_row_id, user_id, unique_id, nickname, avatar_url,
        rank, finish_time_ms, diamonds, points, is_bot, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const upsertUser = this.db.prepare(`
      INSERT INTO users (user_id, unique_id, nickname, avatar_url, total_points, wins, races, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        unique_id = excluded.unique_id,
        nickname = excluded.nickname,
        avatar_url = CASE WHEN excluded.avatar_url != '' THEN excluded.avatar_url ELSE users.avatar_url END,
        total_points = users.total_points + excluded.total_points,
        wins = users.wins + excluded.wins,
        races = users.races + 1,
        last_seen_at = excluded.last_seen_at
    `);

    const tx = this.db.transaction(() => {
      const info = insertMatch.run(
        payload.matchId,
        payload.seed,
        payload.matchDiamonds,
        payload.completedAt,
      );
      const matchRowId = Number(info.lastInsertRowid);

      for (const p of payload.participants) {
        insertResult.run(
          matchRowId,
          p.userId,
          p.uniqueId,
          p.nickname,
          p.avatarUrl,
          p.rank,
          p.finishTimeMs,
          p.totalDiamonds,
          p.points,
          p.isBot ? 1 : 0,
          payload.completedAt,
        );
        if (!p.isBot) {
          upsertUser.run(
            p.userId,
            p.uniqueId,
            p.nickname,
            p.avatarUrl,
            p.points,
            p.rank === 1 ? 1 : 0,
            payload.completedAt,
          );
        }
      }
    });

    tx();
  }

  getLeaderboard(period: 'daily' | 'weekly', limit = 15, nowMs = Date.now()): LeaderboardEntry[] {
    const windowMs = period === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const since = nowMs - windowMs;

    const rows = this.db
      .prepare(
        `
        SELECT
          user_id AS userId,
          MAX(unique_id) AS uniqueId,
          MAX(nickname) AS nickname,
          MAX(avatar_url) AS avatarUrl,
          SUM(CASE WHEN rank = 1 THEN 1 ELSE 0 END) AS wins,
          COUNT(*) AS races,
          SUM(diamonds) AS totalDiamonds,
          SUM(points) AS points
        FROM match_results
        WHERE is_bot = 0 AND completed_at >= ?
        GROUP BY user_id
        ORDER BY points DESC, wins DESC, totalDiamonds DESC
        LIMIT ?
      `,
      )
      .all(since, limit) as LeaderboardEntry[];

    return rows;
  }

  getTopGifters(period: 'daily' | 'weekly', limit = 15, nowMs = Date.now()): LeaderboardEntry[] {
    const windowMs = period === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const since = nowMs - windowMs;

    const rows = this.db
      .prepare(
        `
        SELECT
          user_id AS userId,
          MAX(unique_id) AS uniqueId,
          MAX(nickname) AS nickname,
          MAX(avatar_url) AS avatarUrl,
          0 AS wins,
          COUNT(*) AS races,
          SUM(diamonds) AS totalDiamonds,
          SUM(diamonds) AS points
        FROM gift_logs
        WHERE created_at >= ?
        GROUP BY user_id
        ORDER BY totalDiamonds DESC
        LIMIT ?
      `,
      )
      .all(since, limit) as LeaderboardEntry[];

    return rows;
  }

  getLatestWinner(): WinnerCardRecord | null {
    const row = this.db
      .prepare(
        `
        SELECT
          m.engine_match_id AS matchId,
          r.unique_id AS uniqueId,
          r.nickname AS nickname,
          r.avatar_url AS avatarUrl,
          r.diamonds AS totalDiamonds,
          r.finish_time_ms AS finishTimeMs,
          r.completed_at AS completedAt
        FROM match_results r
        JOIN matches m ON m.id = r.match_row_id
        WHERE r.rank = 1 AND r.is_bot = 0
        ORDER BY r.completed_at DESC
        LIMIT 1
      `,
      )
      .get() as WinnerCardRecord | undefined;

    return row ?? null;
  }

  banUser(uniqueId: string, reason = 'Admin ban'): void {
    const clean = uniqueId.replace(/^@+/, '').trim().toLowerCase();
    if (!clean) return;
    this.db
      .prepare(
        `INSERT INTO banned_users (unique_id, reason, created_at) VALUES (?, ?, ?)
         ON CONFLICT(unique_id) DO UPDATE SET reason = excluded.reason, created_at = excluded.created_at`,
      )
      .run(clean, reason.slice(0, 120), Date.now());
    this.bannedUniqueIds.add(clean);
  }

  unbanUser(uniqueId: string): void {
    const clean = uniqueId.replace(/^@+/, '').trim().toLowerCase();
    this.db.prepare('DELETE FROM banned_users WHERE unique_id = ?').run(clean);
    this.bannedUniqueIds.delete(clean);
  }

  isBanned(userId: string, uniqueId: string): boolean {
    const clean = uniqueId.replace(/^@+/, '').trim().toLowerCase();
    return this.bannedUniqueIds.has(clean) || this.bannedUniqueIds.has(userId.toLowerCase());
  }

  listBannedUsers(): BannedUserRecord[] {
    return this.db
      .prepare('SELECT unique_id AS uniqueId, reason, created_at AS createdAt FROM banned_users ORDER BY created_at DESC')
      .all() as BannedUserRecord[];
  }

  getSetting(key: string): string | null {
    const row = this.db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, value, Date.now());
  }

  /**
   * Enforces the 30-day privacy data retention policy by deleting expired match logs,
   * gift logs, and stale user profiles older than `retentionDays`.
   */
  purgeExpiredData(retentionDays = 30, nowMs = Date.now()): {
    deletedMatches: number;
    deletedGifts: number;
    deletedUsers: number;
  } {
    const cutoff = nowMs - retentionDays * 24 * 60 * 60 * 1000;
    const tx = this.db.transaction(() => {
      const m = this.db.prepare('DELETE FROM matches WHERE completed_at < ?').run(cutoff);
      const g = this.db.prepare('DELETE FROM gift_logs WHERE created_at < ?').run(cutoff);
      const u = this.db.prepare('DELETE FROM users WHERE last_seen_at < ?').run(cutoff);
      return {
        deletedMatches: m.changes,
        deletedGifts: g.changes,
        deletedUsers: u.changes,
      };
    });
    return tx();
  }

  close(): void {
    this.db.close();
  }

  private reloadBanCache(): void {
    this.bannedUniqueIds.clear();
    const rows = this.db.prepare('SELECT unique_id FROM banned_users').all() as Array<{
      unique_id: string;
    }>;
    for (const r of rows) {
      this.bannedUniqueIds.add(r.unique_id.toLowerCase());
    }
  }
}

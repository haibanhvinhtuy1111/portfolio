import type { RawGiftEvent } from './types.js';

export interface SettledGiftEvent {
  source: RawGiftEvent['source'];
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  giftId: string;
  giftName: string;
  diamondCount: number;
  repeatDelta: number;
  totalDiamonds: number;
  timestamp: number;
}

interface PendingStreak {
  lastEvent: RawGiftEvent;
  lastRepeatCount: number;
  settledRepeatCount: number;
  updatedAt: number;
}

export interface StreakDeduperOptions {
  /** Max time to wait for a missing repeatEnd before flushing accumulated streak delta. */
  streakFlushTimeoutMs?: number;
  /** TTL for dedup keys to keep memory bounded during multi-hour streams. */
  dedupTtlMs?: number;
  /** Maximum tracked dedup keys before oldest eviction. */
  maxDedupKeys?: number;
}

/**
 * Deduplicates incoming gift packets by (userId, giftId, msgId/timestamp)
 * and settles streakable gifts (`giftType === 1`) cleanly WITHOUT double counting:
 *  - Waits for `repeatEnd: true` so the whole streak's `diamondCount × repeatCount`
 *    triggers the proper gift tier cleanly once.
 *  - If a streak pauses/drops without `repeatEnd` for `streakFlushTimeoutMs`, flushes the
 *    unsettled delta (`lastRepeatCount - settledRepeatCount`) so nothing is lost, and if
 *    a later packet arrives for the same streak only the incremental delta is settled.
 *  - Duplicate packets with the same dedup key or non-increasing `repeatCount` are dropped.
 */
export class GiftStreakDeduper {
  private readonly streakFlushTimeoutMs: number;
  private readonly dedupTtlMs: number;
  private readonly maxDedupKeys: number;
  private readonly seenKeys = new Map<string, number>();
  private readonly pendingStreaks = new Map<string, PendingStreak>();
  private lastPruneAt = 0;

  constructor(options: StreakDeduperOptions = {}) {
    this.streakFlushTimeoutMs = options.streakFlushTimeoutMs ?? 2500;
    this.dedupTtlMs = options.dedupTtlMs ?? 60_000;
    this.maxDedupKeys = options.maxDedupKeys ?? 4000;
  }

  /**
   * Ingest a raw gift packet. Returns a SettledGiftEvent if ready immediately,
   * or null if buffered (mid-streak) or dropped (duplicate/invalid).
   */
  ingest(raw: RawGiftEvent, nowMs: number): SettledGiftEvent | null {
    if (!raw.userId || raw.diamondCount <= 0 || raw.repeatCount <= 0) {
      return null;
    }

    const dedupKey = `${raw.userId}:${raw.giftId}:${raw.msgId || `${raw.timestamp}:${raw.repeatCount}:${raw.repeatEnd ? 1 : 0}`}`;
    if (this.seenKeys.has(dedupKey)) {
      return null;
    }
    this.recordDedupKey(dedupKey, nowMs);

    const isStreakable = raw.giftType === 1;
    if (!isStreakable) {
      return this.makeSettled(raw, raw.repeatCount, nowMs);
    }

    const streakKey = `${raw.userId}:${raw.giftId}`;
    const existing = this.pendingStreaks.get(streakKey);

    if (!existing) {
      if (raw.repeatEnd) {
        return this.makeSettled(raw, raw.repeatCount, nowMs);
      }
      this.pendingStreaks.set(streakKey, {
        lastEvent: raw,
        lastRepeatCount: raw.repeatCount,
        settledRepeatCount: 0,
        updatedAt: nowMs,
      });
      return null;
    }

    // If repeatCount dropped below lastRepeatCount, a brand new streak started while the old one was pending!
    if (raw.repeatCount < existing.lastRepeatCount) {
      // Flush old streak remainder? Actually return new or settle old cleanly.
      // We drop stale pending if already settled, otherwise start fresh on new repeatCount.
      this.pendingStreaks.delete(streakKey);
      if (raw.repeatEnd) {
        return this.makeSettled(raw, raw.repeatCount, nowMs);
      }
      this.pendingStreaks.set(streakKey, {
        lastEvent: raw,
        lastRepeatCount: raw.repeatCount,
        settledRepeatCount: 0,
        updatedAt: nowMs,
      });
      return null;
    }

    // Ignore out-of-order duplicate repeat counts unless this packet marks repeatEnd
    if (raw.repeatCount === existing.lastRepeatCount && !raw.repeatEnd) {
      return null;
    }

    existing.lastEvent = raw;
    existing.lastRepeatCount = raw.repeatCount;
    existing.updatedAt = nowMs;

    if (raw.repeatEnd) {
      const delta = Math.max(0, raw.repeatCount - existing.settledRepeatCount);
      this.pendingStreaks.delete(streakKey);
      if (delta <= 0) return null;
      return this.makeSettled(raw, delta, nowMs);
    }

    return null;
  }

  /**
   * Flush any streaks that stopped receiving updates (e.g., network drop lost repeatEnd)
   * and periodically prune expired dedup keys to keep memory flat.
   */
  flushStale(nowMs: number): SettledGiftEvent[] {
    const flushed: SettledGiftEvent[] = [];

    for (const [key, pending] of this.pendingStreaks) {
      if (nowMs - pending.updatedAt >= this.streakFlushTimeoutMs) {
        const delta = Math.max(0, pending.lastRepeatCount - pending.settledRepeatCount);
        if (delta > 0) {
          pending.settledRepeatCount = pending.lastRepeatCount;
          flushed.push(this.makeSettled(pending.lastEvent, delta, nowMs));
        }
        // Keep entry briefly if needed or delete after timeout
        this.pendingStreaks.delete(key);
      }
    }

    if (nowMs - this.lastPruneAt >= 5000) {
      this.pruneDedup(nowMs);
    }

    return flushed;
  }

  getStats(): { dedupCacheSize: number; pendingStreaks: number } {
    return {
      dedupCacheSize: this.seenKeys.size,
      pendingStreaks: this.pendingStreaks.size,
    };
  }

  reset(): void {
    this.seenKeys.clear();
    this.pendingStreaks.clear();
  }

  private makeSettled(raw: RawGiftEvent, repeatDelta: number, nowMs: number): SettledGiftEvent {
    return {
      source: raw.source,
      userId: raw.userId,
      uniqueId: raw.uniqueId,
      nickname: raw.nickname,
      avatarUrl: raw.avatarUrl,
      giftId: raw.giftId,
      giftName: raw.giftName,
      diamondCount: raw.diamondCount,
      repeatDelta,
      totalDiamonds: raw.diamondCount * repeatDelta,
      timestamp: raw.timestamp || nowMs,
    };
  }

  private recordDedupKey(key: string, nowMs: number): void {
    this.seenKeys.set(key, nowMs);
    if (this.seenKeys.size > this.maxDedupKeys) {
      const oldestKey = this.seenKeys.keys().next().value;
      if (oldestKey !== undefined) {
        this.seenKeys.delete(oldestKey);
      }
    }
  }

  private pruneDedup(nowMs: number): void {
    this.lastPruneAt = nowMs;
    const cutoff = nowMs - this.dedupTtlMs;
    for (const [key, ts] of this.seenKeys) {
      if (ts < cutoff) {
        this.seenKeys.delete(key);
      }
    }
  }
}

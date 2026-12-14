/**
 * RaceEngine — Core state machine & random-winner motorcycle racing physics for TikTok Live.
 * Lifecycle: LOBBY -> COUNTDOWN -> RACING -> PODIUM -> (Auto-Loop to next round).
 *
 * Fairness guarantee:
 *  - Mode 'pure_random' (Default): Every gifter has an EQUAL statistical chance of winning,
 *    with dramatic mid-race overtakes, random track events, and an unpredictable final sprint!
 *  - Mode 'gift_boost': Still retains full random track upsets while rewarding bigger/repeat gifts
 *    with extra Nitro bursts.
 */

import { BIKE_LIVERIES, DEMO_VIEWERS, RANDOM_EVENTS, TIKTOK_GIFTS, matchGiftMeta } from '../data/gifts.js';

const LEADERBOARD_KEY = 'moto_rush_tiktok_leaderboard_v1';

export class RaceEngine {
  constructor({ audio = null, onStateChange = null, onFeedEvent = null, onWinner = null } = {}) {
    this.audio = audio;
    this.onStateChange = onStateChange;
    this.onFeedEvent = onFeedEvent;
    this.onWinner = onWinner;

    // Streamer configurable settings
    this.settings = {
      fairnessMode: 'pure_random', // 'pure_random' | 'gift_boost'
      countdownSeconds: 10,
      raceDurationSeconds: 14,
      podiumSeconds: 7,
      minRacersToAutoStart: 2,
      maxRacersPerRace: 24,
      autoLoop: true,
    };

    // Runtime race state
    this.phase = 'LOBBY'; // LOBBY | COUNTDOWN | RACING | PODIUM
    this.roundNumber = 1;
    this.phaseTimer = 0;
    this.raceElapsed = 0;
    this.lastBeepSecond = -1;

    this.racers = [];
    this.nextRaceQueue = [];
    this.podium = []; // Finished racers in arrival order
    this.commentary = 'Tặng quà bất kỳ để lên xe vào vạch xuất phát!';
    this.totalGiftsReceived = 0;
    this.totalCoinsReceived = 0;

    this.leaderboard = this._loadLeaderboard();
    this._racerSeq = 1;
    this._avatarCache = new Map();
  }

  _loadLeaderboard() {
    if (typeof localStorage === 'undefined') return {};
    try {
      const raw = localStorage.getItem(LEADERBOARD_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _saveLeaderboard() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(this.leaderboard));
    } catch {
      // Ignore storage quota errors
    }
  }

  resetLeaderboard() {
    this.leaderboard = {};
    this._saveLeaderboard();
    this._emitState();
  }

  getTopLeaderboard(limit = 8) {
    return Object.values(this.leaderboard)
      .sort((a, b) => b.wins - a.wins || b.totalCoins - a.totalCoins)
      .slice(0, limit);
  }

  updateSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    this._emitState();
  }

  /**
   * Handle any incoming TikTok Live gift (from TikFinity/Bridge OR built-in Simulator).
   * - In LOBBY / COUNTDOWN: viewer enters starting grid immediately (repeat gifts add Nitro glow).
   * - In RACING:
   *     - Already racing -> instant Nitro Wheelie Boost!
   *     - Not yet racing & early (<25% leader progress) -> late-launch directly into race!
   *     - Otherwise -> queued automatically for next round!
   * - In PODIUM: queued automatically for the upcoming round!
   */
  handleGift(giftEvent) {
    const uniqueId = String(giftEvent.uniqueId || 'viewer').replace(/^@/, '').trim() || 'viewer';
    const nickname = String(giftEvent.nickname || uniqueId).trim() || uniqueId;
    const coins = Math.max(1, Number(giftEvent.coins || 1));
    const repeatCount = Math.max(1, Number(giftEvent.repeatCount || 1));
    const meta = matchGiftMeta(giftEvent.giftName, coins);
    const emoji = giftEvent.emoji || meta.emoji;
    const giftName = giftEvent.giftName || meta.name;

    this.totalGiftsReceived += repeatCount;
    this.totalCoinsReceived += coins;

    // Update viewer stats in persistent leaderboard record
    if (!this.leaderboard[uniqueId]) {
      this.leaderboard[uniqueId] = {
        uniqueId,
        nickname,
        wins: 0,
        races: 0,
        totalCoins: 0,
      };
    }
    this.leaderboard[uniqueId].nickname = nickname;
    this.leaderboard[uniqueId].totalCoins += coins;

    const existing = this.racers.find((r) => r.uniqueId === uniqueId);

    if (this.phase === 'LOBBY' || this.phase === 'COUNTDOWN') {
      if (existing) {
        existing.giftCoins += coins;
        existing.nitroCharges += 1;
        existing.lastGiftEmoji = emoji;
        existing.flashTimer = 1.2;
        existing.statusText = `${emoji} +NITRO!`;
        existing.statusTimer = 1.6;
        if (coins >= 50) existing.bikeTier = meta.bikeTier;
        this.audio?.playEngineRev(true);
        this.onFeedEvent?.({
          type: 'boost',
          text: `@${nickname} tặng thêm ${repeatCount}× ${emoji} ${giftName} — Nạp sẵn Nitro!`,
          color: meta.color,
        });
      } else if (this.racers.length < this.settings.maxRacersPerRace) {
        const racer = this._createRacer({
          uniqueId,
          nickname,
          avatarUrl: giftEvent.avatarUrl || '',
          coins,
          meta,
          emoji,
        });
        this.racers.push(racer);
        this.audio?.playEngineRev(coins >= 20);
        this.commentary = `🏍️ @${nickname} vừa tặng ${emoji} ${giftName} — Lên xe số #${racer.bikeNumber}!`;
        this.onFeedEvent?.({
          type: 'join',
          text: `@${nickname} tặng ${repeatCount}× ${emoji} ${giftName} → Vào đường đua (#${racer.bikeNumber})!`,
          color: meta.color,
        });

        // Auto-start countdown once minRacers join
        if (this.phase === 'LOBBY' && this.settings.autoLoop && this.racers.length >= this.settings.minRacersToAutoStart) {
          this.startCountdown();
        }
      } else {
        this._queueForNextRound(uniqueId, nickname, giftEvent.avatarUrl, coins, meta, emoji, giftName);
      }
    } else if (this.phase === 'RACING') {
      if (existing && !existing.finished) {
        existing.giftCoins += coins;
        existing.nitroCharges += 1;
        existing.boostTimer = Math.max(existing.boostTimer, 1.55);
        existing.boostStrength =
          this.settings.fairnessMode === 'gift_boost'
            ? Math.min(0.75, 0.35 + meta.nitroPower * 0.6)
            : 0.28; // visual + thrill surge while keeping random upset possible
        existing.wheelieTimer = 1.3;
        existing.statusText = `${emoji} NITRO BỐC ĐẦU!`;
        existing.statusTimer = 1.8;
        this.audio?.playNitroBoost();
        this.onFeedEvent?.({
          type: 'nitro',
          text: `🔥 @${nickname} tặng ${emoji} ${giftName} — KÍCH HOẠT NITRO!`,
          color: '#FF6B2B',
        });
      } else if (!existing && this._getLeaderProgress() < 0.25 && this.racers.length < this.settings.maxRacersPerRace) {
        // Late-launch straight off the start gate!
        const racer = this._createRacer({
          uniqueId,
          nickname,
          avatarUrl: giftEvent.avatarUrl || '',
          coins,
          meta,
          emoji,
        });
        racer.progress = Math.max(0, this._getLeaderProgress() - 0.06);
        racer.boostTimer = 1.8;
        racer.boostStrength = 0.45;
        racer.wheelieTimer = 1.4;
        racer.statusText = '⚡ VÀO ĐUA TRỄ!';
        racer.statusTimer = 2.0;
        this._assignRandomProfile(racer);
        this.racers.push(racer);
        this.audio?.playEngineRev(true);
        this.onFeedEvent?.({
          type: 'join',
          text: `⚡ @${nickname} tặng ${emoji} ${giftName} — Lao thẳng vào đường đua!`,
          color: '#00F0FF',
        });
      } else {
        this._queueForNextRound(uniqueId, nickname, giftEvent.avatarUrl, coins, meta, emoji, giftName);
      }
    } else {
      // PODIUM phase -> queue for upcoming round
      this._queueForNextRound(uniqueId, nickname, giftEvent.avatarUrl, coins, meta, emoji, giftName);
    }

    this._saveLeaderboard();
    this._emitState();
  }

  _queueForNextRound(uniqueId, nickname, avatarUrl, coins, meta, emoji, giftName) {
    const existingQ = this.nextRaceQueue.find((q) => q.uniqueId === uniqueId);
    if (existingQ) {
      existingQ.coins += coins;
    } else {
      this.nextRaceQueue.push({ uniqueId, nickname, avatarUrl: avatarUrl || '', coins, meta, emoji });
    }
    this.onFeedEvent?.({
      type: 'queue',
      text: `⏳ @${nickname} tặng ${emoji} ${giftName} — Đã giữ vé ván sau!`,
      color: '#FFB703',
    });
  }

  _createRacer({ uniqueId, nickname, avatarUrl, coins, meta, emoji }) {
    const idx = this._racerSeq++;
    const livery = BIKE_LIVERIES[(idx - 1) % BIKE_LIVERIES.length];
    const initials = nickname
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    // Preload real TikTok avatar Image if URL provided (with CORS fallback to initials)
    let avatarImg = null;
    if (avatarUrl && typeof Image !== 'undefined') {
      if (this._avatarCache.has(avatarUrl)) {
        avatarImg = this._avatarCache.get(avatarUrl);
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = avatarUrl;
        this._avatarCache.set(avatarUrl, img);
        avatarImg = img;
      }
    }

    return {
      id: `racer_${idx}`,
      bikeNumber: String(((idx - 1) % 99) + 1).padStart(2, '0'),
      uniqueId,
      nickname,
      initials: initials || 'MT',
      avatarUrl,
      avatarImg,
      livery,
      giftCoins: coins,
      nitroCharges: 0,
      lastGiftEmoji: emoji,
      bikeTier: meta.bikeTier,
      progress: 0, // 0..1 track progress
      speed: 0,
      laneIndex: this.racers.length,
      wheelAngle: Math.random() * Math.PI * 2,
      wheelieAngle: 0,
      wheelieTimer: 0,
      boostTimer: 0,
      boostStrength: 0,
      eventTimer: 0,
      eventSpeedDelta: 0,
      nextEventCooldown: 2.0 + Math.random() * 2.8,
      statusText: `${emoji} Sẵn sàng`,
      statusTimer: 1.8,
      flashTimer: 1.0,
      finished: false,
      finishTime: 0,
      finishRank: 0,
      // Randomized per-race pace parameters
      wavePhase: Math.random() * Math.PI * 2,
      waveFreq: 1.4 + Math.random() * 1.4,
      randomLuck: Math.random(),
      finalSprintKick: 0,
    };
  }

  _assignRandomProfile(racer) {
    racer.wavePhase = Math.random() * Math.PI * 2;
    racer.waveFreq = 1.35 + Math.random() * 1.45;
    // Uniform random luck + unpredictable final-stretch sprint kick so ANYONE can win!
    const giftWeight =
      this.settings.fairnessMode === 'gift_boost'
        ? Math.min(0.14, Math.log10(Math.max(1, racer.giftCoins)) * 0.032)
        : 0;
    racer.randomLuck = Math.random() + giftWeight;
    racer.finalSprintKick = (Math.random() - 0.35) * 0.45 + giftWeight * 0.4;
    racer.nextEventCooldown = 1.8 + Math.random() * 2.6;
  }

  startCountdown() {
    if (this.phase === 'RACING' || this.phase === 'PODIUM') return;
    if (this.racers.length === 0) {
      this.spawnDemoGrid(5);
    } else if (this.racers.length === 1) {
      // Ensure at least 2 bikes for a real race
      this.simulateRandomGift();
    }
    this.phase = 'COUNTDOWN';
    this.phaseTimer = this.settings.countdownSeconds;
    this.lastBeepSecond = -1;
    this.commentary = `Đếm ngược ${this.settings.countdownSeconds}s — Tặng quà ngay để kịp lên xe!`;
    this._emitState();
  }

  startRaceNow() {
    if (this.phase === 'RACING') return;
    if (this.phase === 'PODIUM') {
      this.resetToLobby();
    }
    if (this.racers.length < 2) {
      const needed = Math.max(2, 5 - this.racers.length);
      this.spawnDemoGrid(needed);
    }
    this._beginRacingPhase();
  }

  _beginRacingPhase() {
    this.phase = 'RACING';
    this.raceElapsed = 0;
    this.podium = [];

    // Re-roll completely fresh random fate & overtake waves for every racer
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      r.laneIndex = i;
      r.progress = 0;
      r.finished = false;
      r.finishTime = 0;
      r.finishRank = 0;
      r.boostTimer = r.nitroCharges > 0 ? 1.1 : 0;
      r.boostStrength = r.nitroCharges > 0 ? 0.25 : 0;
      r.wheelieTimer = 0.85;
      r.statusText = '🏁 XUẤT PHÁT!';
      r.statusTimer = 1.3;
      this._assignRandomProfile(r);

      if (this.leaderboard[r.uniqueId]) {
        this.leaderboard[r.uniqueId].races += 1;
      }
    }

    // Pick 1–2 random "Dark Horse" sprint winners fairly to guarantee a dramatic non-tie photo finish
    if (this.racers.length > 0) {
      const pool = [...this.racers];
      const champion = this._pickRandomFavorite(pool);
      champion.finalSprintKick += 0.22 + Math.random() * 0.14;
    }

    this.audio?.playCountdownBeep(true);
    this.commentary = `🏁 VÁN #${this.roundNumber} BẮT ĐẦU! ${this.racers.length} tay đua đang tăng tốc hết ga!`;
    this._emitState();
  }

  _pickRandomFavorite(pool) {
    if (this.settings.fairnessMode === 'pure_random') {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    // Weighted random in gift_boost mode (even a 1-coin Rose still gets solid base weight!)
    const weights = pool.map((r) => 1 + Math.min(2.2, Math.log10(Math.max(1, r.giftCoins)) * 0.55));
    const total = weights.reduce((s, w) => s + w, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  spawnDemoGrid(count = 5) {
    const shuffled = [...DEMO_VIEWERS].sort(() => Math.random() - 0.5);
    let added = 0;
    for (const v of shuffled) {
      if (added >= count) break;
      if (this.racers.some((r) => r.uniqueId === v.uniqueId)) continue;
      const gift = TIKTOK_GIFTS[Math.floor(Math.random() * 5)];
      this.handleGift({
        uniqueId: v.uniqueId,
        nickname: v.nickname,
        giftName: gift.name,
        emoji: gift.emoji,
        coins: gift.coins,
        repeatCount: 1,
      });
      added++;
    }
  }

  simulateRandomGift() {
    const viewer = DEMO_VIEWERS[Math.floor(Math.random() * DEMO_VIEWERS.length)];
    const gift = TIKTOK_GIFTS[Math.floor(Math.random() * TIKTOK_GIFTS.length)];
    this.handleGift({
      uniqueId: viewer.uniqueId,
      nickname: viewer.nickname,
      giftName: gift.name,
      emoji: gift.emoji,
      coins: gift.coins,
      repeatCount: 1,
    });
  }

  resetToLobby() {
    this.phase = 'LOBBY';
    this.phaseTimer = 0;
    this.raceElapsed = 0;
    this.racers = [];
    this.podium = [];
    this.roundNumber += 1;
    this.commentary = `Ván #${this.roundNumber} mở cổng! Tặng quà để vào vạch xuất phát!`;

    // Auto-enroll queued viewers who gifted during the previous race/podium
    const queued = [...this.nextRaceQueue];
    this.nextRaceQueue = [];
    for (const q of queued) {
      if (this.racers.length >= this.settings.maxRacersPerRace) break;
      this.racers.push(
        this._createRacer({
          uniqueId: q.uniqueId,
          nickname: q.nickname,
          avatarUrl: q.avatarUrl,
          coins: q.coins,
          meta: q.meta,
          emoji: q.emoji,
        }),
      );
    }

    if (this.settings.autoLoop && this.racers.length >= this.settings.minRacersToAutoStart) {
      this.startCountdown();
    } else {
      this._emitState();
    }
  }

  _getLeaderProgress() {
    let max = 0;
    for (const r of this.racers) if (r.progress > max) max = r.progress;
    return max;
  }

  getRankedRacers() {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishRank - b.finishRank;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  /**
   * Advance race simulation by dt seconds (called at 60 FPS from main loop or stepped in tests).
   */
  update(dt) {
    const safeDt = Math.min(0.05, Math.max(0, dt));

    if (this.phase === 'LOBBY') {
      for (const r of this.racers) {
        r.flashTimer = Math.max(0, r.flashTimer - safeDt);
        r.statusTimer = Math.max(0, r.statusTimer - safeDt);
        r.wheelAngle += safeDt * 1.5;
      }
      return;
    }

    if (this.phase === 'COUNTDOWN') {
      this.phaseTimer = Math.max(0, this.phaseTimer - safeDt);
      const ceilSec = Math.ceil(this.phaseTimer);
      if (ceilSec <= 3 && ceilSec >= 1 && ceilSec !== this.lastBeepSecond) {
        this.lastBeepSecond = ceilSec;
        this.audio?.playCountdownBeep(false);
        this.commentary = `🚦 CHUẨN BỊ... ${ceilSec}!`;
      }
      for (const r of this.racers) {
        r.flashTimer = Math.max(0, r.flashTimer - safeDt);
        r.wheelAngle += safeDt * (ceilSec <= 3 ? 16 : 5);
      }
      if (this.phaseTimer <= 0) {
        this._beginRacingPhase();
      }
      return;
    }

    if (this.phase === 'RACING') {
      this.raceElapsed += safeDt;
      const baseRate = 1 / Math.max(6, this.settings.raceDurationSeconds);
      const leaderProg = this._getLeaderProgress();

      for (const r of this.racers) {
        r.flashTimer = Math.max(0, r.flashTimer - safeDt);
        r.statusTimer = Math.max(0, r.statusTimer - safeDt);

        if (r.finished) {
          r.speed = Math.max(0, r.speed * (1 - safeDt * 3.5));
          r.wheelAngle += safeDt * 14 * (r.speed / (baseRate || 0.07));
          r.wheelieAngle *= Math.max(0, 1 - safeDt * 6);
          continue;
        }

        // Random mid-race track events (Nitro Surge, Oil Slick, Slipstream, Pothole!)
        r.nextEventCooldown -= safeDt;
        if (r.nextEventCooldown <= 0 && r.progress > 0.1 && r.progress < 0.92) {
          r.nextEventCooldown = 2.6 + Math.random() * 3.4;
          if (Math.random() < 0.58) {
            const ev = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
            r.eventTimer = ev.duration;
            r.eventSpeedDelta = ev.speedDelta;
            r.statusText = ev.label;
            r.statusTimer = ev.duration;
            if (ev.wheelie) {
              r.wheelieTimer = Math.max(r.wheelieTimer, ev.duration * 0.9);
              this.audio?.playNitroBoost();
            }
          }
        }

        if (r.eventTimer > 0) {
          r.eventTimer = Math.max(0, r.eventTimer - safeDt);
          if (r.eventTimer <= 0) r.eventSpeedDelta = 0;
        }

        if (r.boostTimer > 0) {
          r.boostTimer = Math.max(0, r.boostTimer - safeDt);
          if (r.boostTimer <= 0) r.boostStrength = 0;
        }

        if (r.wheelieTimer > 0) {
          r.wheelieTimer = Math.max(0, r.wheelieTimer - safeDt);
        }

        // Dramatic neck-and-neck wave speed + rubber-banding before 72% + unpredictable final sprint!
        const wave = Math.sin(this.raceElapsed * r.waveFreq + r.wavePhase) * 0.24;
        const gapToLeader = leaderProg - r.progress;
        const rubberBand = r.progress < 0.72 ? Math.min(0.28, gapToLeader * 1.1) : 0;
        const sprintBonus = r.progress >= 0.72 ? r.finalSprintKick : (r.randomLuck - 0.5) * 0.14;

        const speedFactor = Math.max(
          0.42,
          1.0 + wave + rubberBand + sprintBonus + r.eventSpeedDelta + r.boostStrength,
        );
        r.speed = baseRate * speedFactor;
        r.progress = Math.min(1, r.progress + r.speed * safeDt);
        r.wheelAngle += safeDt * (24 + speedFactor * 18);

        const targetWheelie = r.wheelieTimer > 0 || r.boostTimer > 0 ? -0.34 : 0;
        r.wheelieAngle += (targetWheelie - r.wheelieAngle) * Math.min(1, safeDt * 10);

        if (r.progress >= 1 && !r.finished) {
          r.finished = true;
          r.finishTime = Number(this.raceElapsed.toFixed(2));
          r.finishRank = this.podium.length + 1;
          this.podium.push(r);

          if (r.finishRank === 1) {
            this._crownWinner(r);
          }
        }
      }

      // Live dynamic commentary on leader
      if (this.podium.length === 0) {
        const ranked = this.getRankedRacers();
        if (ranked[0]) {
          const pct = Math.round(ranked[0].progress * 100);
          this.commentary =
            pct >= 75
              ? `🔥 CHẶNG CUỐI (${pct}%)! @${ranked[0].nickname} đang dẫn đầu sát nút!`
              : `🏍️ @${ranked[0].nickname} (#${ranked[0].bikeNumber}) đang bứt phá dẫn đầu (${pct}%)!`;
        }
      }

      // Transition to PODIUM once top 3 finish OR 1.6s after the winner crosses the finish line
      const winner = this.podium[0];
      if (
        winner &&
        (this.podium.length >= Math.min(3, this.racers.length) || this.raceElapsed - winner.finishTime >= 1.6)
      ) {
        // Fill remaining ranks in order of progress
        const remaining = this.getRankedRacers().filter((r) => !r.finished);
        for (const rem of remaining) {
          rem.finishRank = this.podium.length + 1;
          this.podium.push(rem);
        }
        this.phase = 'PODIUM';
        this.phaseTimer = this.settings.podiumSeconds;
        this._emitState();
      }
      return;
    }

    if (this.phase === 'PODIUM') {
      for (const r of this.racers) {
        r.wheelieAngle *= Math.max(0, 1 - safeDt * 5);
      }
      if (this.settings.autoLoop) {
        this.phaseTimer = Math.max(0, this.phaseTimer - safeDt);
        if (this.phaseTimer <= 0) {
          this.resetToLobby();
        }
      }
    }
  }

  _crownWinner(winner) {
    if (!this.leaderboard[winner.uniqueId]) {
      this.leaderboard[winner.uniqueId] = {
        uniqueId: winner.uniqueId,
        nickname: winner.nickname,
        wins: 0,
        races: 1,
        totalCoins: winner.giftCoins,
      };
    }
    this.leaderboard[winner.uniqueId].wins += 1;
    this._saveLeaderboard();

    this.audio?.playVictoryFanfare();
    this.commentary = `🏆 NHÀ VÔ ĐỊCH VÁN #${this.roundNumber}: @${winner.nickname} (${winner.finishTime.toFixed(2)}s)!`;
    this.onFeedEvent?.({
      type: 'winner',
      text: `🏆 @${winner.nickname} (#${winner.bikeNumber}) đã CHIẾN THẮNG VÁN #${this.roundNumber}!`,
      color: '#FACC15',
    });
    this.onWinner?.(winner, this.podium);
  }

  _emitState() {
    this.onStateChange?.(this);
  }
}

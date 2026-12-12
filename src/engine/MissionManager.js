/**
 * MissionManager — Orchestrates mission lifecycle across all 10 chapters and 20 missions:
 * Cinematic Intro -> Branching Dialogue -> 3D Zone Load -> Wave & Twist Management ->
 * Boss Encounter -> Checkpoint Autosave -> Rewards, Unlocks & Debrief.
 */

import { CHAPTER_MAP, MISSION_MAP, ALL_MISSIONS } from '../data/chapters.js';
import { WEAPON_MAP } from '../data/weapons.js';
import { CHARACTER_MAP } from '../data/characters.js';

export class MissionManager {
  constructor(engine) {
    this.engine = engine;
    this.currentMission = null;
    this.currentChapter = null;
    this.bossSpawned = false;
    this.missionFinished = false;
    this.missionStats = {
      kills: 0,
      headshots: 0,
      secrets: 0,
      startTime: 0,
    };
  }

  startMission(missionId, { skipIntro = false } = {}) {
    const mission = MISSION_MAP[missionId];
    if (!mission) return false;
    const chapter = CHAPTER_MAP[mission.chapter];

    this.currentMission = mission;
    this.currentChapter = chapter;
    this.bossSpawned = false;
    this.missionFinished = false;
    this.missionStats = { kills: 0, headshots: 0, secrets: 0, startTime: performance.now() };

    const save = this.engine.saveManager;
    save.data.hasStarted = true;
    save.data.stats.missionsPlayed += 1;
    save.saveCheckpoint({
      missionId: mission.id,
      chapterId: chapter.id,
      stage: 'start',
    });

    // Show chapter cinematic & branching dialogue on first mission of each chapter (unless skipped)
    if (!skipIntro && mission.id.endsWith('_1')) {
      this.engine.ui.showCinematic(chapter, () => {
        this.engine.ui.showDialogue(chapter.dialogue, (choice) => {
          if (choice.flag) {
            save.data.storyFlags[choice.flag] = true;
          }
          if (choice.rewardCredits) save.addCredits(choice.rewardCredits);
          if (choice.rewardXp) save.addXp(choice.rewardXp);
          save.save();
          this.engine.ui.toast(`Quyết định đã lưu: ${choice.label}`, 'info');
          this._launchGameplayLevel(mission);
        });
      });
    } else {
      this._launchGameplayLevel(mission);
    }
    return true;
  }

  _launchGameplayLevel(mission) {
    const engine = this.engine;
    engine.ui.showLoading(`Đang tải ${mission.title}...`, () => {
      engine.enemyAI.clear();
      engine.bossController.clear();
      engine.weaponSystem.clearProjectiles();
      engine.effects.clearAll();

      const zone = engine.levelManager.loadMissionLevel(mission, engine.saveManager.data.settings);
      engine.questSystem.startMissionQuests(mission);
      engine.player.resetForMission(engine.levelManager.playerSpawn);
      engine.weaponSystem.initLoadoutForMission();

      // Spawn initial tactical wave
      const initialCount = Math.min(mission.enemyCount, 6);
      this.remainingReserve = Math.max(0, mission.enemyCount - initialCount);
      engine.enemyAI.spawnWave(mission.enemies, initialCount, mission.difficulty);

      engine.audio.unlock();
      engine.audio.startAmbient(zone.ambientFreq || 56);

      engine.setState('PLAYING');
      engine.ui.showToastMessage(`NHIỆM VỤ: ${mission.title} — ${zone.name}`, 'accent');
    });
  }

  onEnemyKilled(enemy, isHeadshot = false) {
    if (!this.currentMission || this.missionFinished) return;

    const save = this.engine.saveManager;
    const stats = this.engine.characterSystem.getTotalStats();
    const { combo, streak } = this.engine.player.registerKill();

    this.missionStats.kills += 1;
    save.data.stats.kills += 1;
    if (isHeadshot) {
      this.missionStats.headshots += 1;
      save.data.stats.headshots += 1;
    }
    if (streak > save.data.stats.bestStreak) {
      save.data.stats.bestStreak = streak;
    }

    // Grant per-kill XP & Credits with combo bonus
    const comboMult = 1 + Math.min(0.6, (combo - 1) * 0.12);
    const xpGain = Math.round(enemy.def.xp * comboMult * stats.rewardMult);
    const crGain = Math.round(enemy.def.credits * comboMult * stats.rewardMult);
    const lvlRes = save.addXp(xpGain);
    save.addCredits(crGain);

    if (lvlRes.leveledUp) {
      this.engine.ui.toast(`LÊN CẤP ${lvlRes.level}! (+1 Điểm Kỹ Năng)`, 'legendary');
      this.engine.audio.playSkillActivate();
    }

    if (combo >= 2) {
      this.engine.ui.showKillstreak(combo, streak);
    }

    // Raven passive: +25% instant mag refill on kill
    if (this.engine.characterSystem.getActiveCharacter().id === 'raven') {
      const slot = this.engine.weaponSystem.getActiveSlotState();
      if (slot) {
        slot.mag = Math.min(slot.stats.magSize, slot.mag + Math.ceil(slot.stats.magSize * 0.25));
      }
    }

    this.engine.questSystem.recordEvent('eliminate', 1);

    // Spawn reserve enemies dynamically to sustain tense pacing
    if (this.remainingReserve > 0 && this.engine.enemyAI.getAliveCount() < 5) {
      const batch = Math.min(this.remainingReserve, 3);
      this.remainingReserve -= batch;
      this.engine.enemyAI.spawnWave(this.currentMission.enemies, batch, this.currentMission.difficulty);
    }

    this._checkMissionProgression();
  }

  onTerminalActivated() {
    if (!this.currentMission || this.missionFinished) return;
    this.engine.questSystem.recordEvent('interact', 1);
    this.engine.audio.playSkillActivate();

    // Trigger mission twist mid-way
    if (!this.engine.questSystem.twistTriggered && this.currentMission.twist) {
      this.engine.questSystem.twistTriggered = true;
      this.engine.ui.toast(`TÌNH HUỐNG BẤT NGỜ: ${this.currentMission.twist}`, 'warning');
      this.engine.audio.playAlertSiren();
      this.engine.enemyAI.spawnWave(this.currentMission.enemies, 2, this.currentMission.difficulty);
    }

    // Autosave mid-mission checkpoint
    this.engine.saveManager.saveCheckpoint({
      missionId: this.currentMission.id,
      chapterId: this.currentChapter.id,
      stage: 'mid',
    });

    this._checkMissionProgression();
  }

  onSecretCacheOpened() {
    this.missionStats.secrets += 1;
    this.engine.inventory.addItem('rare_crystal', 1);
    this.engine.inventory.addItem('medkit', 1);
    if (Math.random() < 0.5) {
      this.engine.inventory.addItem('weapon_blueprint', 1);
    }
    const sideRes = this.engine.questSystem.recordSecretFound();
    this.engine.audio.playSkillActivate();
    if (sideRes.completed) {
      this.engine.ui.toast(`Hoàn thành Nhiệm Vụ Phụ! (+${sideRes.bonusCredits} CR)`, 'legendary');
    } else {
      this.engine.ui.toast('Đã mở Hòm Bí Mật: +1 Rare Crystal & tiếp tế!', 'accent');
    }
  }

  _checkMissionProgression() {
    if (this.missionFinished || !this.currentMission) return;
    const qs = this.engine.questSystem;

    // Spawn Chapter Boss once pre-boss objectives are complete
    if (this.currentMission.bossId && !this.bossSpawned && qs.areNonBossObjectivesDone()) {
      this.bossSpawned = true;
      this.engine.bossController.spawnBoss(this.currentMission.bossId, this.currentMission.difficulty);
      return;
    }

    // Complete non-boss mission once all objectives done
    if (!this.currentMission.bossId && qs.areAllObjectivesDone()) {
      this._completeMission();
    }
  }

  onBossDefeated(bossDef, bossPos) {
    if (this.missionFinished) return;
    this.engine.saveManager.data.stats.bossKills += 1;
    this.engine.questSystem.recordEvent('boss', 1);

    // Slow Motion boss kill dramatic finish!
    this.engine.triggerSlowMotion(2.2, 0.25);

    // Award boss rewards & weapon unlock
    const save = this.engine.saveManager;
    save.addXp(bossDef.xpReward);
    save.addCredits(bossDef.creditReward);
    for (const lootId of bossDef.lootDrop || []) {
      this.engine.inventory.addItem(lootId, 1);
    }

    let unlockedWeaponName = null;
    if (bossDef.weaponUnlock && !this.engine.inventory.isWeaponUnlocked(bossDef.weaponUnlock)) {
      this.engine.inventory.unlockWeapon(bossDef.weaponUnlock, true);
      unlockedWeaponName = WEAPON_MAP[bossDef.weaponUnlock]?.name;
    }

    if (bossPos) {
      this.engine.effects.spawnExplosion(bossPos, 10, 0x2ee6d6);
    }

    this.engine.ui.toast(
      unlockedWeaponName
        ? `TIÊU DIỆT BOSS! Mở khóa vũ khí: ${unlockedWeaponName}`
        : `TIÊU DIỆT BOSS: ${bossDef.name}!`,
      'legendary',
    );

    // Delay debrief slightly so player enjoys the slow-mo boss explosion
    window.setTimeout(() => {
      if (!this.missionFinished && this.currentMission) {
        this._completeMission(bossDef);
      }
    }, 2300);
  }

  _completeMission(bossDef = null) {
    if (this.missionFinished || !this.currentMission) return;
    this.missionFinished = true;
    const mission = this.currentMission;
    const chapter = this.currentChapter;
    const save = this.engine.saveManager;

    if (!save.data.completedMissions.includes(mission.id)) {
      save.data.completedMissions.push(mission.id);
    }
    if (mission.order >= save.data.unlockedMissionIndex && mission.order < ALL_MISSIONS.length) {
      save.data.unlockedMissionIndex = mission.order + 1;
    }

    // Check if entire chapter cleared
    const chapterDone = chapter.missions.every((m) => save.data.completedMissions.includes(m.id));
    if (chapterDone && !save.data.completedChapters.includes(chapter.id)) {
      save.data.completedChapters.push(chapter.id);
    }

    // Unlock character / codex rewards
    const unlocks = [];
    if (mission.unlockCharacter && !this.engine.characterSystem.isUnlocked(mission.unlockCharacter)) {
      this.engine.characterSystem.unlockCharacter(mission.unlockCharacter, true);
      unlocks.push(`Đặc nhiệm mới: ${CHARACTER_MAP[mission.unlockCharacter]?.name}`);
    }
    if (bossDef?.weaponUnlock) {
      unlocks.push(`Vũ khí Boss: ${WEAPON_MAP[bossDef.weaponUnlock]?.name}`);
    }
    if (mission.codexUnlock && save.unlockCodex(mission.codexUnlock)) {
      unlocks.push('Hồ sơ Codex tối mật mới');
    }

    save.addCredits(mission.rewardCredits);
    const lvlRes = save.addXp(mission.rewardXp);
    if (lvlRes.leveledUp) unlocks.push(`Thăng cấp Level ${lvlRes.level} (+1 Điểm Kỹ Năng)`);

    const achs = this.engine.questSystem.checkAchievements();
    for (const a of achs) {
      unlocks.push(`Thành tích: ${a.title}`);
    }

    save.clearCheckpoint();
    this.engine.audio.stopBossMusic();
    this.engine.player.exitPointerLock();
    this.engine.setState('DEBRIEF');

    const elapsedSec = Math.round((performance.now() - this.missionStats.startTime) / 1000);
    const nextMission = ALL_MISSIONS.find((m) => m.order === mission.order + 1) || null;

    this.engine.ui.showMissionDebrief({
      victory: true,
      mission,
      chapter,
      chapterDone,
      elapsedSec,
      kills: this.missionStats.kills,
      headshots: this.missionStats.headshots,
      secrets: this.missionStats.secrets,
      rewardCredits: mission.rewardCredits + (bossDef?.creditReward || 0),
      rewardXp: mission.rewardXp + (bossDef?.xpReward || 0),
      unlocks,
      nextMission,
    });
  }

  onPlayerDeath() {
    if (this.missionFinished) return;
    this.engine.audio.stopBossMusic();
    this.engine.setState('DEBRIEF');
    this.engine.ui.showMissionDebrief({
      victory: false,
      mission: this.currentMission,
      chapter: this.currentChapter,
      kills: this.missionStats.kills,
      headshots: this.missionStats.headshots,
      secrets: this.missionStats.secrets,
    });
  }

  /**
   * Utility helper for players/testers to retry current mission cleanly.
   */
  retryCurrentMission() {
    if (this.currentMission) {
      this.startMission(this.currentMission.id, { skipIntro: true });
    }
  }
}

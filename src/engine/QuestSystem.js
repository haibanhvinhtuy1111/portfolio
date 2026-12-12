/**
 * QuestSystem — Tracks main mission objectives, side quests, secret discoveries, and global achievements.
 */

import { ACHIEVEMENTS } from '../data/codex.js';

export class QuestSystem {
  constructor(saveManager) {
    this.saveManager = saveManager;
    this.activeObjectives = [];
    this.sideQuest = null;
    this.twistTriggered = false;
  }

  startMissionQuests(mission) {
    this.activeObjectives = mission.objectives.map((obj, idx) => ({
      id: `obj_${idx}`,
      type: obj.type,
      label: obj.label,
      target: obj.target || 1,
      bossId: obj.bossId || null,
      current: 0,
      completed: false,
    }));
    this.sideQuest = {
      label: mission.sideQuest,
      current: 0,
      target: mission.secretCaches || 2,
      completed: false,
      bonusCredits: Math.round(mission.rewardCredits * 0.35),
    };
    this.twistTriggered = false;
  }

  recordEvent(type, amount = 1) {
    let changed = false;
    for (const obj of this.activeObjectives) {
      if (obj.completed) continue;
      if (obj.type === type) {
        obj.current = Math.min(obj.target, obj.current + amount);
        if (obj.current >= obj.target) {
          obj.completed = true;
        }
        changed = true;
      }
    }
    return changed;
  }

  recordSecretFound() {
    this.saveManager.data.stats.secretsFound += 1;
    if (this.sideQuest && !this.sideQuest.completed) {
      this.sideQuest.current = Math.min(this.sideQuest.target, this.sideQuest.current + 1);
      if (this.sideQuest.current >= this.sideQuest.target) {
        this.sideQuest.completed = true;
        this.saveManager.addCredits(this.sideQuest.bonusCredits);
        return { completed: true, bonusCredits: this.sideQuest.bonusCredits };
      }
    }
    this.saveManager.save();
    return { completed: false };
  }

  areNonBossObjectivesDone() {
    return this.activeObjectives
      .filter((o) => o.type !== 'boss')
      .every((o) => o.completed);
  }

  areAllObjectivesDone() {
    return this.activeObjectives.every((o) => o.completed);
  }

  checkAchievements() {
    const newlyUnlocked = [];
    const data = this.saveManager.data;
    const metrics = {
      kills: data.stats.kills,
      headshots: data.stats.headshots,
      bossKills: data.stats.bossKills,
      bestStreak: data.stats.bestStreak,
      weaponsOwned: data.unlockedWeapons.length,
      secretsFound: data.stats.secretsFound,
      chaptersCleared: data.completedChapters.length,
    };

    for (const ach of ACHIEVEMENTS) {
      if (data.achievements.includes(ach.id)) continue;
      if ((metrics[ach.metric] || 0) >= ach.target) {
        data.achievements.push(ach.id);
        newlyUnlocked.push(ach);
      }
    }
    if (newlyUnlocked.length > 0) {
      this.saveManager.save();
    }
    return newlyUnlocked;
  }
}

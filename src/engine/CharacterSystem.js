/**
 * CharacterSystem — Manages all 12 operatives, unlock progression, skins,
 * character upgrade tracks, unified stat aggregation, and active combat skills.
 */

import { CHARACTERS, CHARACTER_MAP } from '../data/characters.js';
import { computeSkillModifiers } from '../data/skills.js';

export class CharacterSystem {
  constructor(saveManager, inventorySystem) {
    this.saveManager = saveManager;
    this.inventorySystem = inventorySystem;
    this.activeSkillTimer = 0;
    this.cooldownTimer = 0;
  }

  get state() {
    return this.saveManager.data;
  }

  getActiveCharacter() {
    return CHARACTER_MAP[this.state.activeCharacterId] || CHARACTERS[0];
  }

  isUnlocked(charId) {
    return this.state.unlockedCharacters.includes(charId);
  }

  selectCharacter(charId) {
    if (!this.isUnlocked(charId)) return { ok: false, reason: 'Nhân vật chưa mở khóa.' };
    this.state.activeCharacterId = charId;
    this.saveManager.save();
    return { ok: true, message: `Đã chọn đặc nhiệm ${CHARACTER_MAP[charId].name}.` };
  }

  unlockCharacter(charId, free = false) {
    const char = CHARACTER_MAP[charId];
    if (!char) return { ok: false, reason: 'Nhân vật không tồn tại.' };
    if (this.isUnlocked(charId)) return { ok: false, reason: 'Đã mở khóa.' };
    if (!free) {
      if (this.state.credits < char.unlockCost) {
        return { ok: false, reason: `Cần ${char.unlockCost} CR để chiêu mộ ${char.name}.` };
      }
      this.state.credits -= char.unlockCost;
    }
    this.state.unlockedCharacters.push(charId);
    this.saveManager.save();
    return { ok: true, message: `Đã chiêu mộ đặc nhiệm ${char.name}!` };
  }

  buyOrEquipSkin(charId, skinId) {
    const char = CHARACTER_MAP[charId];
    const skin = char?.skins.find((s) => s.id === skinId);
    if (!char || !skin) return { ok: false, reason: 'Trang phục không tồn tại.' };

    const record = this.state.characterSkins[charId] || { owned: ['default'], equipped: 'default' };
    if (!record.owned.includes(skinId)) {
      if (this.state.credits < skin.cost) {
        return { ok: false, reason: `Cần ${skin.cost} CR để mở khóa trang phục.` };
      }
      this.state.credits -= skin.cost;
      record.owned.push(skinId);
    }
    record.equipped = skinId;
    this.state.characterSkins[charId] = record;
    this.saveManager.save();
    return { ok: true, message: `Đã trang bị ngoại trang ${skin.name}.` };
  }

  buyCharacterUpgrade(charId, upgradeId) {
    const char = CHARACTER_MAP[charId];
    const upg = char?.upgrades.find((u) => u.id === upgradeId);
    if (!char || !upg) return { ok: false, reason: 'Nâng cấp không tồn tại.' };
    const owned = this.state.characterUpgrades[charId] || [];
    if (owned.includes(upgradeId)) return { ok: false, reason: 'Đã nâng cấp.' };
    if (this.state.credits < upg.cost) {
      return { ok: false, reason: `Cần ${upg.cost} CR.` };
    }
    this.state.credits -= upg.cost;
    owned.push(upgradeId);
    this.state.characterUpgrades[charId] = owned;
    this.saveManager.save();
    return { ok: true, message: `Đã nâng cấp ${upg.name} cho ${char.name}!` };
  }

  unlockSkillNode(nodeId, skillNodeMap) {
    const node = skillNodeMap[nodeId];
    if (!node) return { ok: false, reason: 'Kỹ năng không tồn tại.' };
    if (this.state.unlockedSkills.includes(nodeId)) {
      return { ok: false, reason: 'Đã mở khóa kỹ năng này.' };
    }
    if (node.requires && !this.state.unlockedSkills.includes(node.requires)) {
      return { ok: false, reason: 'Cần mở khóa nhánh kỹ năng trước đó.' };
    }
    if (this.state.skillPoints < node.cost) {
      return { ok: false, reason: `Cần ${node.cost} Điểm Kỹ Năng.` };
    }
    this.state.skillPoints -= node.cost;
    this.state.unlockedSkills.push(nodeId);
    this.saveManager.save();
    return { ok: true, message: `Đã mở khóa kỹ năng: ${node.name}!` };
  }

  /**
   * Merge Operative Base Stats + Character Upgrades + Equipped Gear + Skill Tree + Active Buffs.
   */
  getTotalStats() {
    const char = this.getActiveCharacter();
    const skillMods = computeSkillModifiers(this.state.unlockedSkills);
    const gear = this.inventorySystem.getGearBonuses();
    const charUpgrades = this.state.characterUpgrades[char.id] || [];

    const upgBonus = { maxHealth: 0, maxArmor: 0, moveSpeed: 0, critChance: 0, damageMult: 0, energyRegen: 0 };
    for (const uid of charUpgrades) {
      const def = char.upgrades.find((u) => u.id === uid);
      if (!def) continue;
      for (const [k, v] of Object.entries(def.bonus)) {
        upgBonus[k] = (upgBonus[k] || 0) + v;
      }
    }

    const activeBuff = this.activeSkillTimer > 0 ? char.active.id : null;

    let damageMult =
      char.stats.damageMult +
      upgBonus.damageMult +
      gear.damageMult +
      (skillMods.damageMult - 1);
    let fireRateMult = skillMods.fireRateMult;
    let moveSpeed =
      char.stats.moveSpeed +
      upgBonus.moveSpeed +
      gear.moveSpeed +
      (skillMods.moveSpeed - 1);
    let critChance = char.stats.critChance + upgBonus.critChance + gear.critChance + skillMods.critChance;
    let damageReduce = Math.min(0.75, gear.damageReduce + skillMods.damageReduce);
    let reloadMult = skillMods.reloadMult;
    let recoilMult = skillMods.recoilMult;
    let magMult = skillMods.magMult;

    // Operative Passives
    if (char.id === 'kai_ryder') reloadMult -= 0.1;
    if (char.id === 'dante_wolf') magMult += 0.25;
    if (char.id === 'titan') {
      damageReduce = Math.min(0.75, damageReduce + 0.2);
      recoilMult -= 0.25;
    }

    // Active Skill Temporary Buffs
    if (activeBuff === 'tactical_overdrive') {
      damageMult += 0.25;
      fireRateMult += 0.45;
      recoilMult *= 0.5;
    } else if (activeBuff === 'rail_pierce') {
      critChance = 1.0;
      damageMult += 0.3;
    } else if (activeBuff === 'aegis_bastion') {
      damageReduce = Math.min(0.85, damageReduce + 0.55);
    } else if (activeBuff === 'shadow_dash') {
      moveSpeed += 0.65;
      reloadMult *= 0.5;
    } else if (activeBuff === 'bio_surge') {
      damageMult += 0.5;
      moveSpeed += 0.3;
    } else if (activeBuff === 'nanite_heal') {
      damageReduce = Math.min(0.8, damageReduce + 0.35);
    }

    return {
      maxHealth: Math.round(char.stats.maxHealth + upgBonus.maxHealth + gear.maxHealth + skillMods.maxHealth),
      maxArmor: Math.round(char.stats.maxArmor + upgBonus.maxArmor + gear.maxArmor + skillMods.maxArmor),
      maxStamina: 100 + skillMods.maxStamina,
      moveSpeed,
      critChance: Math.min(1, critChance),
      headshotMult: (char.id === 'maya_cross' ? 0.35 : 0) + skillMods.headshotMult,
      damageMult,
      fireRateMult,
      reloadMult: Math.max(0.45, reloadMult),
      recoilMult: Math.max(0.35, recoilMult),
      magMult,
      bossDamageMult: skillMods.bossDamageMult,
      mechDamageMult: (char.id === 'nova' ? 1.25 : 1) * skillMods.mechDamageMult,
      energyRegen: char.stats.energyRegen + upgBonus.energyRegen + gear.energyRegen + (skillMods.energyRegen - 1),
      armorRegen: skillMods.armorRegen,
      damageReduce,
      lifestealOnKill: skillMods.lifestealOnKill + (char.id === 'seraph' ? 12 : 0),
      canHackDoors: skillMods.canHackDoors || char.id === 'nova',
      grenadeEmp: skillMods.grenadeEmp,
      explosionRadiusMult: skillMods.explosionRadiusMult + (char.id === 'dante_wolf' ? 0.3 : 0),
      cooldownReduce: skillMods.cooldownReduce,
      radarRangeMult: skillMods.radarRangeMult + (char.id === 'jin_park' ? 0.5 : 0),
      stealthFactor: skillMods.stealthFactor + (char.id === 'ghost' ? 0.4 : 0),
      rewardMult: skillMods.rewardMult,
      dodgeChance: skillMods.dodgeChance,
      isCloaked: activeBuff === 'optic_cloak',
      infiniteAmmo: activeBuff === 'aegis_bastion',
      activeBuff,
    };
  }

  tick(dt) {
    if (this.activeSkillTimer > 0) this.activeSkillTimer = Math.max(0, this.activeSkillTimer - dt);
    if (this.cooldownTimer > 0) this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
  }

  canActivateSkill(currentEnergy) {
    const char = this.getActiveCharacter();
    return this.cooldownTimer <= 0 && currentEnergy >= char.active.energyCost;
  }

  activateSkill(currentEnergy) {
    const char = this.getActiveCharacter();
    if (!this.canActivateSkill(currentEnergy)) return null;
    const stats = this.getTotalStats();
    this.activeSkillTimer = char.active.duration;
    this.cooldownTimer = char.active.cooldown * (1 - stats.cooldownReduce);
    return {
      skill: char.active,
      character: char,
      energyCost: char.active.energyCost,
    };
  }

  resetCombatTimers() {
    this.activeSkillTimer = 0;
    this.cooldownTimer = 0;
  }
}

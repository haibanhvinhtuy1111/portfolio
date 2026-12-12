import test from 'node:test';
import assert from 'node:assert/strict';

import { WEAPONS, WEAPON_MAP, getEffectiveWeaponStats } from '../data/weapons.js';
import { CHARACTERS, CHARACTER_MAP } from '../data/characters.js';
import { ENEMIES, ENEMY_MAP } from '../data/enemies.js';
import { BOSSES, BOSS_MAP } from '../data/bosses.js';
import { ITEMS, ITEM_MAP, CRAFTING_RECIPES } from '../data/items.js';
import { SKILL_BRANCHES, SKILL_NODE_MAP } from '../data/skills.js';
import { ZONES, CHAPTERS, ALL_MISSIONS } from '../data/chapters.js';

import { SaveManager } from '../engine/SaveManager.js';
import { InventorySystem } from '../engine/InventorySystem.js';
import { CharacterSystem } from '../engine/CharacterSystem.js';
import { QuestSystem } from '../engine/QuestSystem.js';
import { computeJoystickVector } from '../engine/TouchControls.js';

test('Catalog completeness meets full game specification', () => {
  assert.equal(WEAPONS.length, 25, 'Must have 25 weapons');
  assert.equal(CHARACTERS.length, 12, 'Must have 12 characters');
  assert.equal(ENEMIES.length, 20, 'Must have 20 enemy archetypes');
  assert.equal(BOSSES.length, 10, 'Must have 10 chapter bosses');
  assert.equal(Object.keys(ZONES).length, 14, 'Must have 14 distinct zones');
  assert.equal(CHAPTERS.length, 10, 'Must have 10 story chapters');
  assert.equal(ALL_MISSIONS.length, 20, 'Must have 20 campaign missions');
  assert.equal(ITEMS.length, 12, 'Must have 12 loot/item types');
  assert.equal(SKILL_BRANCHES.length, 4, 'Must have 4 skill tree branches');
});

test('Referential integrity across chapters, missions, enemies, bosses, and crafting', () => {
  for (const m of ALL_MISSIONS) {
    assert.ok(ZONES[m.zoneId], `Mission ${m.id} has valid zone ${m.zoneId}`);
    for (const eid of m.enemies) {
      assert.ok(ENEMY_MAP[eid], `Mission ${m.id} enemy ${eid} exists`);
    }
    if (m.bossId) {
      assert.ok(BOSS_MAP[m.bossId], `Mission ${m.id} boss ${m.bossId} exists`);
    }
    if (m.unlockCharacter) {
      assert.ok(CHARACTER_MAP[m.unlockCharacter], `Mission ${m.id} unlockCharacter exists`);
    }
  }

  for (const b of BOSSES) {
    assert.ok(WEAPON_MAP[b.weaponUnlock], `Boss ${b.id} unlocks valid weapon`);
    for (const loot of b.lootDrop) {
      assert.ok(ITEM_MAP[loot], `Boss ${b.id} drops valid item ${loot}`);
    }
  }

  for (const rec of CRAFTING_RECIPES) {
    assert.ok(ITEM_MAP[rec.outputId], `Recipe ${rec.id} output exists`);
    for (const ing of rec.ingredients) {
      assert.ok(ITEM_MAP[ing.itemId], `Recipe ${rec.id} ingredient exists`);
    }
  }
});

test('InventorySystem handles buy, sell, crafting, gear equipping, and weapon upgrades', () => {
  const save = new SaveManager();
  const inv = new InventorySystem(save);

  const initialCredits = save.data.credits;
  const buyRes = inv.buyItem('medkit');
  assert.equal(buyRes.ok, true);
  assert.equal(save.data.credits, initialCredits - ITEM_MAP.medkit.buyPrice);

  // Craft Nano Repair (medkit + armor_plate + 120 CR)
  const craftRes = inv.craft('craft_nano_repair');
  assert.equal(craftRes.ok, true);
  assert.equal(inv.getItemCount('nano_repair'), 2);

  // Upgrade starter AR-15 Tactical from Lv.1 -> Lv.2
  const beforeStats = getEffectiveWeaponStats('ar15_tactical', 1);
  const upgRes = inv.upgradeWeapon('ar15_tactical');
  assert.equal(upgRes.ok, true);
  assert.equal(inv.getWeaponLevel('ar15_tactical'), 2);
  const afterStats = getEffectiveWeaponStats('ar15_tactical', 2);
  assert.ok(afterStats.damage > beforeStats.damage);

  // Equip gear bonus
  inv.addItem('shield_generator', 1);
  assert.equal(inv.equipGear('shield_generator').ok, true);
  assert.equal(inv.getGearBonuses().maxArmor, 45);
});

test('CharacterSystem aggregates skill tree, upgrades, gear, and active skill cooldowns', () => {
  const save = new SaveManager();
  const inv = new InventorySystem(save);
  const chars = new CharacterSystem(save, inv);

  const baseStats = chars.getTotalStats();
  const unlockRes = chars.unlockSkillNode('survival_1', SKILL_NODE_MAP);
  assert.equal(unlockRes.ok, true);
  const boostedStats = chars.getTotalStats();
  assert.equal(boostedStats.maxHealth, baseStats.maxHealth + 25);

  const act = chars.activateSkill(100);
  assert.ok(act);
  assert.equal(act.skill.id, 'tactical_overdrive');
  assert.equal(chars.canActivateSkill(100), false, 'Should be on cooldown');
  chars.tick(25);
  assert.equal(chars.canActivateSkill(100), true, 'Cooldown expired');
});

test('QuestSystem tracks main objectives, side quests, and unlocks achievements', () => {
  const save = new SaveManager();
  const qs = new QuestSystem(save);
  const m1 = ALL_MISSIONS[0];
  qs.startMissionQuests(m1);

  assert.equal(qs.areAllObjectivesDone(), false);
  qs.recordEvent('interact', 2);
  qs.recordEvent('eliminate', 8);
  assert.equal(qs.areAllObjectivesDone(), true);

  qs.recordSecretFound();
  const sideDone = qs.recordSecretFound();
  assert.equal(sideDone.completed, true);

  save.data.stats.kills = 5;
  const unlocked = qs.checkAchievements();
  assert.ok(unlocked.some((a) => a.id === 'first_blood'));
});

test('TouchControls virtual joystick computes clamped analog vector and forward auto-sprint', () => {
  const dead = computeJoystickVector(2, -1, 52);
  assert.equal(dead.magnitude, 0);
  assert.equal(dead.sprint, false);

  const forwardSprint = computeJoystickVector(0, -80, 52);
  assert.equal(forwardSprint.magnitude, 1);
  assert.equal(forwardSprint.y, -1);
  assert.equal(forwardSprint.sprint, true);

  const backWalk = computeJoystickVector(0, 80, 52);
  assert.equal(backWalk.y, 1);
  assert.equal(backWalk.sprint, false);

  const save = new SaveManager();
  assert.equal(save.data.settings.touchControls, 'auto');
  assert.equal(save.data.settings.aimAssist, true);
});

/**
 * SaveManager — Dual IndexedDB + LocalStorage persistence for PROJECT APOCALYPSE: LAST HUMAN.
 * Stores story progress, unlocked characters/weapons, weapon upgrades, inventory, credits, XP,
 * skills, achievements, story flags, checkpoint snapshots, and graphics/audio/control settings.
 */

import { CHARACTERS } from '../data/characters.js';
import { WEAPONS } from '../data/weapons.js';
import { CODEX_ENTRIES } from '../data/codex.js';

const DB_NAME = 'project_apocalypse_db';
const STORE_NAME = 'saves';
const SAVE_KEY = 'last_human_profile_v1';
const LS_KEY = 'apocalypse_last_human_save_v1';

export const GRAPHICS_PRESETS = {
  LOW: {
    preset: 'LOW',
    resolutionScale: 0.75,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    postFx: false,
    maxParticles: 120,
    maxDynamicLights: 2,
    weatherCount: 80,
  },
  MEDIUM: {
    preset: 'MEDIUM',
    resolutionScale: 1.0,
    shadows: true,
    shadowMapSize: 1024,
    bloom: false,
    postFx: false,
    maxParticles: 240,
    maxDynamicLights: 4,
    weatherCount: 220,
  },
  HIGH: {
    preset: 'HIGH',
    resolutionScale: 1.25,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    postFx: true,
    maxParticles: 400,
    maxDynamicLights: 6,
    weatherCount: 420,
  },
};

export function createDefaultSave() {
  const starterWeapons = WEAPONS.filter((w) => w.starterUnlocked).map((w) => w.id);
  const weaponLevels = {};
  for (const id of starterWeapons) weaponLevels[id] = 1;

  const starterCharacters = CHARACTERS.filter((c) => c.unlockedByDefault).map((c) => c.id);
  const characterSkins = {};
  const characterUpgrades = {};
  for (const c of CHARACTERS) {
    characterSkins[c.id] = { owned: ['default'], equipped: 'default' };
    characterUpgrades[c.id] = [];
  }

  return {
    version: 1,
    hasStarted: false,
    updatedAt: Date.now(),
    activeCharacterId: 'kai_ryder',
    unlockedCharacters: starterCharacters,
    characterSkins,
    characterUpgrades,
    unlockedWeapons: starterWeapons,
    weaponLevels,
    loadout: ['ar15_tactical', 'thunder_12', 'vector_9'],
    equippedGear: {
      armor_mod: null,
      chip: null,
      core: null,
    },
    inventory: {
      medkit: 3,
      armor_plate: 2,
      ammo_box: 2,
      grenade: 4,
      emp_bomb: 1,
      rare_crystal: 2,
      weapon_blueprint: 1,
    },
    credits: 650,
    xp: 0,
    level: 1,
    skillPoints: 2,
    unlockedSkills: [],
    completedMissions: [],
    completedChapters: [],
    unlockedMissionIndex: 1, // m1_1 unlocked initially (1-based order)
    storyFlags: {},
    unlockedCodex: CODEX_ENTRIES.filter((c) => c.unlockedByDefault).map((c) => c.id),
    achievements: [],
    stats: {
      kills: 0,
      headshots: 0,
      bossKills: 0,
      bestStreak: 0,
      secretsFound: 0,
      missionsPlayed: 0,
    },
    checkpoint: null,
    settings: {
      ...GRAPHICS_PRESETS.MEDIUM,
      autoQuality: true,
      masterVolume: 0.7,
      sfxVolume: 0.85,
      musicVolume: 0.45,
      mouseSensitivity: 1.0,
      touchControls: 'auto',
      touchSensitivity: 1.15,
      aimAssist: true,
      fov: 75,
    },
  };
}

export class SaveManager {
  constructor() {
    this.data = createDefaultSave();
    this.db = null;
  }

  async init() {
    const lsData = this._readLocalStorage();
    if (lsData) {
      this.data = this._mergeWithDefaults(lsData);
    }

    if (typeof indexedDB !== 'undefined') {
      try {
        this.db = await this._openDb();
        const idbData = await this._readIdb();
        if (idbData && (!lsData || (idbData.updatedAt || 0) >= (lsData.updatedAt || 0))) {
          this.data = this._mergeWithDefaults(idbData);
        }
      } catch {
        // Fallback silently to LocalStorage when IndexedDB is restricted
        this.db = null;
      }
    }
    return this.data;
  }

  _mergeWithDefaults(raw) {
    const def = createDefaultSave();
    return {
      ...def,
      ...raw,
      inventory: { ...def.inventory, ...(raw.inventory || {}) },
      equippedGear: { ...def.equippedGear, ...(raw.equippedGear || {}) },
      stats: { ...def.stats, ...(raw.stats || {}) },
      storyFlags: { ...(raw.storyFlags || {}) },
      weaponLevels: { ...def.weaponLevels, ...(raw.weaponLevels || {}) },
      characterSkins: { ...def.characterSkins, ...(raw.characterSkins || {}) },
      characterUpgrades: { ...def.characterUpgrades, ...(raw.characterUpgrades || {}) },
      settings: { ...def.settings, ...(raw.settings || {}) },
    };
  }

  _openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  _readIdb() {
    if (!this.db) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  _writeIdb(payload) {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(payload, SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  _readLocalStorage() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const text = localStorage.getItem(LS_KEY);
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }

  save() {
    this.data.updatedAt = Date.now();
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(this.data));
      } catch {
        // Ignore storage quota errors
      }
    }
    this._writeIdb(this.data);
  }

  saveCheckpoint(checkpointData) {
    this.data.hasStarted = true;
    this.data.checkpoint = {
      ...checkpointData,
      savedAt: Date.now(),
    };
    this.save();
  }

  clearCheckpoint() {
    this.data.checkpoint = null;
    this.save();
  }

  resetSave() {
    this.data = createDefaultSave();
    this.save();
    return this.data;
  }

  getXpForNextLevel(level = this.data.level) {
    return Math.round(250 * Math.pow(1.28, level - 1));
  }

  addXp(amount) {
    let leveledUp = false;
    this.data.xp += Math.max(0, Math.round(amount));
    while (this.data.xp >= this.getXpForNextLevel(this.data.level)) {
      this.data.xp -= this.getXpForNextLevel(this.data.level);
      this.data.level += 1;
      this.data.skillPoints += 1;
      leveledUp = true;
    }
    this.save();
    return { leveledUp, level: this.data.level, skillPoints: this.data.skillPoints };
  }

  addCredits(amount) {
    this.data.credits = Math.max(0, this.data.credits + Math.round(amount));
    this.save();
  }

  applyGraphicsPreset(presetName) {
    const preset = GRAPHICS_PRESETS[presetName];
    if (!preset) return;
    this.data.settings = {
      ...this.data.settings,
      ...preset,
    };
    this.save();
  }

  updateSettings(partial) {
    this.data.settings = {
      ...this.data.settings,
      ...partial,
    };
    this.save();
  }

  unlockCodex(codexId) {
    if (!codexId) return false;
    if (!this.data.unlockedCodex.includes(codexId)) {
      this.data.unlockedCodex.push(codexId);
      this.save();
      return true;
    }
    return false;
  }
}

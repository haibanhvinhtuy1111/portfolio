/**
 * InventorySystem — Manages loot pickups, 3-slot weapon loadout, gear slots,
 * consumables, weapon unlocking/upgrading, crafting recipes, and vendor buy/sell.
 */

import { ITEM_MAP, CRAFTING_RECIPES } from '../data/items.js';
import { WEAPON_MAP, getWeaponUpgradeCost } from '../data/weapons.js';

export class InventorySystem {
  constructor(saveManager) {
    this.saveManager = saveManager;
  }

  get state() {
    return this.saveManager.data;
  }

  getItemCount(itemId) {
    return this.state.inventory[itemId] || 0;
  }

  addItem(itemId, qty = 1) {
    if (!ITEM_MAP[itemId] || qty <= 0) return false;
    this.state.inventory[itemId] = (this.state.inventory[itemId] || 0) + qty;
    this.saveManager.save();
    return true;
  }

  removeItem(itemId, qty = 1) {
    const current = this.getItemCount(itemId);
    if (current < qty) return false;
    this.state.inventory[itemId] = current - qty;
    if (this.state.inventory[itemId] <= 0) {
      delete this.state.inventory[itemId];
    }
    this.saveManager.save();
    return true;
  }

  buyItem(itemId) {
    const item = ITEM_MAP[itemId];
    if (!item) return { ok: false, reason: 'Vật phẩm không tồn tại.' };
    if (this.state.credits < item.buyPrice) {
      return { ok: false, reason: 'Không đủ Credits.' };
    }
    this.state.credits -= item.buyPrice;
    this.addItem(itemId, 1);
    return { ok: true, message: `Đã mua ${item.name}.` };
  }

  sellItem(itemId) {
    const item = ITEM_MAP[itemId];
    if (!item || this.getItemCount(itemId) <= 0) {
      return { ok: false, reason: 'Không có vật phẩm để bán.' };
    }
    // Unequip if selling last equipped gear
    if (item.type === 'gear' && this.getItemCount(itemId) === 1) {
      if (this.state.equippedGear[item.slot] === itemId) {
        this.state.equippedGear[item.slot] = null;
      }
    }
    this.removeItem(itemId, 1);
    this.state.credits += item.sellPrice;
    this.saveManager.save();
    return { ok: true, message: `Đã bán ${item.name} (+${item.sellPrice} CR).` };
  }

  equipGear(itemId) {
    const item = ITEM_MAP[itemId];
    if (!item || item.type !== 'gear') return { ok: false, reason: 'Không phải trang bị.' };
    if (this.getItemCount(itemId) <= 0) return { ok: false, reason: 'Chưa sở hữu trang bị này.' };
    this.state.equippedGear[item.slot] = itemId;
    this.saveManager.save();
    return { ok: true, message: `Đã trang bị ${item.name}.` };
  }

  unequipGear(slot) {
    if (!this.state.equippedGear[slot]) return { ok: false };
    this.state.equippedGear[slot] = null;
    this.saveManager.save();
    return { ok: true, message: 'Đã tháo trang bị.' };
  }

  getGearBonuses() {
    const bonus = {
      maxHealth: 0,
      maxArmor: 0,
      damageReduce: 0,
      critChance: 0,
      energyRegen: 0,
      damageMult: 0,
      moveSpeed: 0,
    };
    for (const itemId of Object.values(this.state.equippedGear)) {
      if (!itemId) continue;
      const item = ITEM_MAP[itemId];
      if (!item?.gearBonus) continue;
      for (const [k, v] of Object.entries(item.gearBonus)) {
        bonus[k] = (bonus[k] || 0) + v;
      }
    }
    return bonus;
  }

  canCraft(recipeId) {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    if (this.state.credits < recipe.credits) return false;
    return recipe.ingredients.every((ing) => this.getItemCount(ing.itemId) >= ing.qty);
  }

  craft(recipeId) {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, reason: 'Công thức không tồn tại.' };
    if (!this.canCraft(recipeId)) return { ok: false, reason: 'Thiếu nguyên liệu hoặc Credits.' };

    this.state.credits -= recipe.credits;
    for (const ing of recipe.ingredients) {
      this.removeItem(ing.itemId, ing.qty);
    }
    this.addItem(recipe.outputId, recipe.outputQty);
    const out = ITEM_MAP[recipe.outputId];
    return { ok: true, message: `Chế tạo thành công ${recipe.outputQty}× ${out.name}!` };
  }

  // === WEAPONS ===
  isWeaponUnlocked(weaponId) {
    return this.state.unlockedWeapons.includes(weaponId);
  }

  getWeaponLevel(weaponId) {
    return this.state.weaponLevels[weaponId] || 1;
  }

  unlockWeapon(weaponId, free = false) {
    const w = WEAPON_MAP[weaponId];
    if (!w) return { ok: false, reason: 'Vũ khí không tồn tại.' };
    if (this.isWeaponUnlocked(weaponId)) return { ok: false, reason: 'Đã sở hữu vũ khí này.' };

    if (!free) {
      if (this.state.credits < w.unlockCost) {
        return { ok: false, reason: `Cần ${w.unlockCost} CR để mở khóa.` };
      }
      this.state.credits -= w.unlockCost;
    }

    this.state.unlockedWeapons.push(weaponId);
    this.state.weaponLevels[weaponId] = 1;
    this.saveManager.save();
    return { ok: true, message: `Mở khóa vũ khí: ${w.name}!` };
  }

  upgradeWeapon(weaponId) {
    const w = WEAPON_MAP[weaponId];
    if (!w || !this.isWeaponUnlocked(weaponId)) return { ok: false, reason: 'Chưa sở hữu vũ khí.' };
    const lvl = this.getWeaponLevel(weaponId);
    if (lvl >= w.maxLevel) return { ok: false, reason: 'Đã đạt cấp tối đa.' };

    const cost = getWeaponUpgradeCost(weaponId, lvl);
    if (this.state.credits < cost.credits) {
      return { ok: false, reason: `Thiếu Credits (cần ${cost.credits} CR).` };
    }
    if (this.getItemCount('rare_crystal') < cost.crystals) {
      return { ok: false, reason: `Thiếu Rare Crystal (cần ${cost.crystals}).` };
    }

    this.state.credits -= cost.credits;
    this.removeItem('rare_crystal', cost.crystals);
    this.state.weaponLevels[weaponId] = lvl + 1;
    this.saveManager.save();
    return { ok: true, message: `${w.name} đã nâng lên Cấp ${lvl + 1}!` };
  }

  equipWeaponToSlot(weaponId, slotIndex = 0) {
    if (!this.isWeaponUnlocked(weaponId)) return { ok: false, reason: 'Vũ khí chưa mở khóa.' };
    const idx = Math.max(0, Math.min(2, slotIndex));
    const existingIdx = this.state.loadout.indexOf(weaponId);
    if (existingIdx !== -1 && existingIdx !== idx) {
      // Swap slots so loadout always has 3 distinct weapons
      const tmp = this.state.loadout[idx];
      this.state.loadout[idx] = weaponId;
      this.state.loadout[existingIdx] = tmp;
    } else {
      this.state.loadout[idx] = weaponId;
    }
    this.saveManager.save();
    return { ok: true, message: `Đã trang bị ${WEAPON_MAP[weaponId].name} vào khe ${idx + 1}.` };
  }

  /**
   * Consume an item during combat and return its applied effect descriptor.
   */
  useConsumable(itemId) {
    const item = ITEM_MAP[itemId];
    if (!item || (item.type !== 'consumable' && item.type !== 'tactical')) {
      return { ok: false, reason: 'Vật phẩm không thể dùng trực tiếp.' };
    }
    if (this.getItemCount(itemId) <= 0) {
      return { ok: false, reason: `Hết ${item.name}.` };
    }
    this.removeItem(itemId, 1);
    return { ok: true, item, effect: item.effect };
  }
}

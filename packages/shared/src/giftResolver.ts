import { CAR_LEVELS, ITEM_SPECS, type CarLevelSpec } from './constants.js';
import type { GiftConfig, ItemId } from './types.js';

export interface ResolvedGiftItem {
  itemId: ItemId;
  label: string;
  matchedBy: 'name' | 'tier' | 'fallback';
}

/**
 * Resolves a gift event (using its consolidated streak totalDiamonds) into a race item.
 * Priority:
 *  1. `config.byGiftName` (case-insensitive trimmed match — handles regional TikTok gift names)
 *  2. `config.byDiamondTier` (matches inclusive [minDiamonds, maxDiamonds ?? Infinity])
 *  3. Fallback to `nitro_mini`
 */
export function resolveGiftItem(
  giftName: string,
  totalDiamonds: number,
  config: GiftConfig,
): ResolvedGiftItem {
  const normalizedName = giftName.trim().toLowerCase();

  for (const [key, override] of Object.entries(config.byGiftName)) {
    if (key.trim().toLowerCase() === normalizedName) {
      return {
        itemId: override.itemId,
        label: override.label ?? ITEM_SPECS[override.itemId].label,
        matchedBy: 'name',
      };
    }
  }

  for (const tier of config.byDiamondTier) {
    const withinMin = totalDiamonds >= tier.minDiamonds;
    const withinMax = tier.maxDiamonds === null || totalDiamonds <= tier.maxDiamonds;
    if (withinMin && withinMax) {
      return {
        itemId: tier.itemId,
        label: tier.name,
        matchedBy: 'tier',
      };
    }
  }

  // If totalDiamonds exceeds highest non-null tier, pick the highest tier
  const sortedTiers = [...config.byDiamondTier].sort((a, b) => b.minDiamonds - a.minDiamonds);
  const highest = sortedTiers[0];
  if (highest && totalDiamonds >= highest.minDiamonds) {
    return {
      itemId: highest.itemId,
      label: highest.name,
      matchedBy: 'tier',
    };
  }

  return {
    itemId: 'nitro_mini',
    label: ITEM_SPECS.nitro_mini.label,
    matchedBy: 'fallback',
  };
}

/**
 * Resolves car upgrade level (Lv1..Lv5) from cumulative diamonds gifted by a player in the current match.
 * Lv1: 0 (+0%), Lv2: >=50 (+2%), Lv3: >=200 (+4%), Lv4: >=1000 (+6%), Lv5: >=3000 (+8%).
 */
export function resolveCarLevel(cumulativeDiamonds: number): CarLevelSpec {
  let matched = CAR_LEVELS[0]!;
  for (const spec of CAR_LEVELS) {
    if (cumulativeDiamonds >= spec.minDiamonds) {
      matched = spec;
    }
  }
  return matched;
}

import type { GiftConfig, ItemId } from './types.js';

export const SERVER_TICK_HZ = 20;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_HZ;
export const MAX_SIMULTANEOUS_POPUPS = 5;
export const MAX_EVENT_QUEUE_SIZE = 500;

export interface CarLevelSpec {
  level: 1 | 2 | 3 | 4 | 5;
  minDiamonds: number;
  baseSpeedBonus: number; // +0.02 per level above Lv1, max +0.08
  skinName: string;
  accentHex: string;
}

export const CAR_LEVELS: readonly CarLevelSpec[] = [
  { level: 1, minDiamonds: 0, baseSpeedBonus: 0, skinName: 'Street Stock', accentHex: '#94A3B8' },
  { level: 2, minDiamonds: 50, baseSpeedBonus: 0.02, skinName: 'Sport Aero', accentHex: '#38BDF8' },
  { level: 3, minDiamonds: 200, baseSpeedBonus: 0.04, skinName: 'Carbon Track', accentHex: '#10B981' },
  { level: 4, minDiamonds: 1000, baseSpeedBonus: 0.06, skinName: 'Cyber Hyper', accentHex: '#FF2A54' },
  { level: 5, minDiamonds: 3000, baseSpeedBonus: 0.08, skinName: 'Apex Prototype', accentHex: '#FFB703' },
] as const;

export interface ItemSpec {
  id: ItemId;
  label: string;
  cooldownMs: number;
  durationMs: number;
  speedDelta: number; // positive buff or negative debuff
  colorHex: string;
}

export const ITEM_SPECS: Record<ItemId, ItemSpec> = {
  nitro_mini: {
    id: 'nitro_mini',
    label: 'Nitro Mini',
    cooldownMs: 2200,
    durationMs: 3000,
    speedDelta: 0.25,
    colorHex: '#00F0FF',
  },
  turbo: {
    id: 'turbo',
    label: 'Turbo',
    cooldownMs: 3200,
    durationMs: 4000,
    speedDelta: 0.4,
    colorHex: '#FF6B2B',
  },
  shield: {
    id: 'shield',
    label: 'Khiên',
    cooldownMs: 5000,
    durationMs: 10000,
    speedDelta: 0.25, // includes Nitro Mini (3s)
    colorHex: '#38BDF8',
  },
  rocket: {
    id: 'rocket',
    label: 'Tên lửa',
    cooldownMs: 4000,
    durationMs: 2500,
    speedDelta: -0.5,
    colorHex: '#FF2A54',
  },
  oil_mega_nitro: {
    id: 'oil_mega_nitro',
    label: 'Vệt dầu + Mega Nitro',
    cooldownMs: 5500,
    durationMs: 5000,
    speedDelta: 0.6,
    colorHex: '#10B981',
  },
  lightning: {
    id: 'lightning',
    label: 'Sét đánh',
    cooldownMs: 7000,
    durationMs: 3000,
    speedDelta: -0.3,
    colorHex: '#FACC15',
  },
  golden_supercar: {
    id: 'golden_supercar',
    label: 'Siêu xe vàng',
    cooldownMs: 10000,
    durationMs: 8000,
    speedDelta: 0.8,
    colorHex: '#FFB703',
  },
};

export const LANE_COLORS = [
  '#FF2A54',
  '#00F0FF',
  '#FFB703',
  '#10B981',
  '#FF6B2B',
  '#3B82F6',
  '#F43F5E',
  '#84CC16',
] as const;

export const DEFAULT_GIFT_CONFIG: GiftConfig = {
  version: 1,
  matchGoalDiamonds: 2500,
  byGiftName: {
    Rose: { itemId: 'nitro_mini', label: 'Nitro Mini (Hoa Hồng)' },
    'Hoa Hồng': { itemId: 'nitro_mini', label: 'Nitro Mini (Hoa Hồng)' },
    'Finger Heart': { itemId: 'turbo', label: 'Turbo (Tim Tay)' },
    Doughnut: { itemId: 'shield', label: 'Khiên + Nitro (Donut)' },
    Corgi: { itemId: 'rocket', label: 'Tên Lửa (Corgi)' },
    Galaxy: { itemId: 'oil_mega_nitro', label: 'Vệt Dầu + Mega Nitro (Galaxy)' },
    'Whale Diving': { itemId: 'lightning', label: 'Sét Đánh Toàn Sân' },
    Lion: { itemId: 'golden_supercar', label: 'Siêu Xe Vàng (Sư Tử)' },
  },
  byDiamondTier: [
    { minDiamonds: 1, maxDiamonds: 9, itemId: 'nitro_mini', name: 'Nitro Mini', description: '+25% tốc độ, 3s' },
    { minDiamonds: 10, maxDiamonds: 49, itemId: 'turbo', name: 'Turbo', description: '+40%, 4s, tia lửa ống xả' },
    {
      minDiamonds: 50,
      maxDiamonds: 99,
      itemId: 'shield',
      name: 'Khiên',
      description: 'Chặn 1 đòn/bẫy, 10s + Nitro Mini',
    },
    {
      minDiamonds: 100,
      maxDiamonds: 499,
      itemId: 'rocket',
      name: 'Tên lửa',
      description: 'Bắn xe trước −50% 2.5s (dẫn đầu đổi Turbo)',
    },
    {
      minDiamonds: 500,
      maxDiamonds: 1999,
      itemId: 'oil_mega_nitro',
      name: 'Vệt dầu + Mega Nitro',
      description: 'Thả dầu sau (−40%, 4s) và +60% trong 5s',
    },
    {
      minDiamonds: 2000,
      maxDiamonds: 4999,
      itemId: 'lightning',
      name: 'Sét đánh',
      description: 'Mọi xe khác −30% trong 3s, flash & shout-out',
    },
    {
      minDiamonds: 5000,
      maxDiamonds: null,
      itemId: 'golden_supercar',
      name: 'Siêu xe vàng',
      description: 'Hóa vàng 8s: miễn nhiễm, +80%, banner & camera',
    },
  ],
  engagementHooks: {
    enableLikes: false,
    likesMilestone: 1000,
    enableFollowBuff: false,
    enableShareBuff: false,
  },
  raceRules: {
    maxPlayers: 8,
    minPlayersToStart: 3,
    lobbyTimeoutSec: 120,
    countdownSec: 5,
    raceDurationSec: 75,
    finishSec: 8,
    intermissionSec: 10,
    joinMinDiamonds: 1,
    fillBots: false,
    maxSpeedMultiplier: 2.2,
    dataRetentionDays: 30,
  },
};

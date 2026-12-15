import { z } from 'zod';

export type RacePhase = 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'FINISH' | 'INTERMISSION';

export type ItemId =
  | 'nitro_mini'
  | 'turbo'
  | 'shield'
  | 'rocket'
  | 'oil_mega_nitro'
  | 'lightning'
  | 'golden_supercar';

export type ActiveEffectType =
  | 'nitro_mini'
  | 'turbo'
  | 'shield'
  | 'rocket_slow'
  | 'oil_slow'
  | 'mega_nitro'
  | 'lightning_slow'
  | 'golden_supercar';

export type ThemeId = 'neon' | 'desert' | 'snow';
export type BgMode = 'transparent' | 'green' | 'scene';
export type LayoutMode = 'portrait' | 'landscape';

export const ItemIdSchema = z.enum([
  'nitro_mini',
  'turbo',
  'shield',
  'rocket',
  'oil_mega_nitro',
  'lightning',
  'golden_supercar',
]);

export const GiftNameOverrideSchema = z.object({
  itemId: ItemIdSchema,
  label: z.string().min(1).max(80).optional(),
});

export const DiamondTierSchema = z.object({
  minDiamonds: z.number().int().min(1),
  maxDiamonds: z.number().int().min(1).nullable(),
  itemId: ItemIdSchema,
  name: z.string().min(1).max(60),
  description: z.string().min(1).max(200),
});

export const EngagementHooksSchema = z.object({
  enableLikes: z.boolean().default(false),
  likesMilestone: z.number().int().min(50).default(1000),
  enableFollowBuff: z.boolean().default(false),
  enableShareBuff: z.boolean().default(false),
});

export const RaceRulesSchema = z.object({
  maxPlayers: z.number().int().min(2).max(16).default(8),
  minPlayersToStart: z.number().int().min(1).max(16).default(3),
  lobbyTimeoutSec: z.number().int().min(5).max(600).default(120),
  countdownSec: z.number().int().min(1).max(30).default(5),
  raceDurationSec: z.number().int().min(10).max(240).default(75),
  finishSec: z.number().int().min(2).max(30).default(8),
  intermissionSec: z.number().int().min(2).max(30).default(10),
  joinMinDiamonds: z.number().int().min(1).default(1),
  fillBots: z.boolean().default(false),
  maxSpeedMultiplier: z.number().min(1.2).max(4.0).default(2.2),
  dataRetentionDays: z.number().int().min(1).max(365).default(30),
});

export const GiftConfigSchema = z.object({
  version: z.number().int().min(1).default(1),
  matchGoalDiamonds: z.number().int().min(100).default(2500),
  byGiftName: z.record(z.string(), GiftNameOverrideSchema).default({}),
  byDiamondTier: z.array(DiamondTierSchema).min(1),
  engagementHooks: EngagementHooksSchema.default({
    enableLikes: false,
    likesMilestone: 1000,
    enableFollowBuff: false,
    enableShareBuff: false,
  }),
  raceRules: RaceRulesSchema.default({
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
  }),
});

export type GiftConfig = z.infer<typeof GiftConfigSchema>;
export type RaceRules = z.infer<typeof RaceRulesSchema>;
export type DiamondTier = z.infer<typeof DiamondTierSchema>;

export interface RawGiftEvent {
  source: 'tiktok' | 'simulator' | 'admin';
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  giftId: string;
  giftName: string;
  diamondCount: number;
  repeatCount: number;
  giftType: number; // 1 = streakable
  repeatEnd: boolean;
  msgId: string;
  timestamp: number;
}

export interface EngagementEvent {
  type: 'member' | 'like' | 'follow' | 'share' | 'chat' | 'roomUser' | 'streamEnd';
  userId?: string;
  uniqueId?: string;
  nickname?: string;
  avatarUrl?: string;
  count?: number;
  comment?: string;
  viewerCount?: number;
  timestamp: number;
}

export interface ActiveEffectSnapshot {
  type: ActiveEffectType;
  remainingMs: number;
  durationMs: number;
}

export interface CarSnapshot {
  userId: string;
  uniqueId: string;
  nickname: string;
  initials: string;
  avatarUrl: string;
  laneIndex: number;
  liveryIndex: number;
  isBot: boolean;
  pos: number; // 0..1 track progress
  speed: number; // progress units per second
  speedMultiplier: number; // effective clamped multiplier
  level: 1 | 2 | 3 | 4 | 5;
  totalDiamonds: number;
  effects: ActiveEffectSnapshot[];
  shieldActive: boolean;
  goldenActive: boolean;
  finished: boolean;
  finishRank: number;
  finishTimeMs: number;
}

export interface QueueEntrySnapshot {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  diamonds: number;
  position: number; // 1-based queue order
}

export interface OilSlickSnapshot {
  id: string;
  laneIndex: number;
  pos: number;
  remainingMs: number;
  ownerUserId: string;
}

export interface PopupEventSnapshot {
  id: string;
  key: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  giftName: string;
  itemId: ItemId;
  itemLabel: string;
  count: number;
  totalDiamonds: number;
  remainingMs: number;
  shoutout: boolean;
  goldenBanner: boolean;
}

export interface FxTriggerEvent {
  id: number;
  kind:
    | 'rocket_hit'
    | 'shield_block'
    | 'oil_drop'
    | 'oil_hit'
    | 'lightning_strike'
    | 'golden_activate'
    | 'coin_rain'
    | 'photo_finish';
  actorUserId?: string;
  targetUserId?: string;
  actorName?: string;
  laneIndex?: number;
  pos?: number;
  createdAt: number;
}

export interface LeaderboardEntry {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  wins: number;
  races: number;
  totalDiamonds: number;
  points: number;
}

export interface PodiumEntry {
  rank: 1 | 2 | 3;
  userId: string;
  uniqueId: string;
  nickname: string;
  initials: string;
  avatarUrl: string;
  totalDiamonds: number;
  finishTimeMs: number;
  level: 1 | 2 | 3 | 4 | 5;
  isBot: boolean;
}

export interface RaceSnapshot {
  seq: number;
  serverTime: number;
  matchId: number;
  seed: number;
  phase: RacePhase;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  nextMatchInMs: number;
  theme: ThemeId;
  matchDiamonds: number;
  matchGoalDiamonds: number;
  viewerCount: number;
  likeCounter: number;
  likesMilestone: number;
  cars: CarSnapshot[];
  queue: QueueEntrySnapshot[];
  podium: PodiumEntry[];
  hazards: OilSlickSnapshot[];
  popups: PopupEventSnapshot[];
  fxEvents: FxTriggerEvent[];
  leaderboardDaily: LeaderboardEntry[];
  leaderboardWeekly: LeaderboardEntry[];
  giftTiers: DiamondTier[];
  rules: Pick<RaceRules, 'maxPlayers' | 'minPlayersToStart' | 'joinMinDiamonds' | 'maxSpeedMultiplier'>;
}

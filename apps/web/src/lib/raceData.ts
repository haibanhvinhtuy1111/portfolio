import fs from 'node:fs';
import path from 'node:path';
import {
  CAR_LEVELS,
  DEFAULT_GIFT_CONFIG,
  GiftConfigSchema,
  ITEM_SPECS,
  type GiftConfig,
  type LeaderboardEntry,
} from '@race/shared';

export interface SiteLeaderboardData {
  updatedAtIso: string;
  updatedAtDisplay: string;
  daily: LeaderboardEntry[];
  weekly: LeaderboardEntry[];
  topGifters: LeaderboardEntry[];
  isSampleData: boolean;
}

const SAMPLE_DAILY: LeaderboardEntry[] = [
  { userId: 's1', uniqueId: 'minh_biker99', nickname: 'Minh Biker 99', avatarUrl: '', wins: 4, races: 9, totalDiamonds: 2450, points: 540 },
  { userId: 's2', uniqueId: 'linh_tokyo', nickname: 'Linh Tokyo', avatarUrl: '', wins: 3, races: 8, totalDiamonds: 1890, points: 465 },
  { userId: 's3', uniqueId: 'tuan_r1m', nickname: 'Tuấn R1M', avatarUrl: '', wins: 2, races: 7, totalDiamonds: 1320, points: 390 },
  { userId: 's4', uniqueId: 'vy_speed', nickname: 'Vy Speed', avatarUrl: '', wins: 2, races: 7, totalDiamonds: 980, points: 345 },
  { userId: 's5', uniqueId: 'nam_ducati', nickname: 'Nam Ducati', avatarUrl: '', wins: 1, races: 6, totalDiamonds: 740, points: 280 },
  { userId: 's6', uniqueId: 'ngoc_thao', nickname: 'Ngọc Thảo', avatarUrl: '', wins: 1, races: 5, totalDiamonds: 510, points: 225 },
];

const SAMPLE_WEEKLY: LeaderboardEntry[] = [
  { userId: 's1', uniqueId: 'minh_biker99', nickname: 'Minh Biker 99', avatarUrl: '', wins: 19, races: 44, totalDiamonds: 14800, points: 2640 },
  { userId: 's3', uniqueId: 'tuan_r1m', nickname: 'Tuấn R1M', avatarUrl: '', wins: 16, races: 41, totalDiamonds: 12150, points: 2310 },
  { userId: 's2', uniqueId: 'linh_tokyo', nickname: 'Linh Tokyo', avatarUrl: '', wins: 14, races: 38, totalDiamonds: 11200, points: 2145 },
  { userId: 's7', uniqueId: 'hung_z1000', nickname: 'Hùng Z1000', avatarUrl: '', wins: 11, races: 32, totalDiamonds: 8900, points: 1790 },
  { userId: 's4', uniqueId: 'vy_speed', nickname: 'Vy Speed', avatarUrl: '', wins: 9, races: 29, totalDiamonds: 6420, points: 1510 },
  { userId: 's8', uniqueId: 'bao_winner', nickname: 'Bảo Winner', avatarUrl: '', wins: 8, races: 26, totalDiamonds: 5310, points: 1320 },
];

export function loadGiftConfig(): GiftConfig {
  const candidates = [
    path.resolve(process.cwd(), 'config/gifts.json'),
    path.resolve(process.cwd(), '../../config/gifts.json'),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        const raw = fs.readFileSync(file, 'utf8');
        return GiftConfigSchema.parse(JSON.parse(raw));
      } catch {
        break;
      }
    }
  }
  return DEFAULT_GIFT_CONFIG;
}

export function loadBuildTimeLeaderboard(): SiteLeaderboardData {
  const now = new Date();
  const updatedAtDisplay = now.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });

  // Optional static snapshot exported by server cron before rebuild
  const exportCandidates = [
    path.resolve(process.cwd(), 'data/leaderboard-export.json'),
    path.resolve(process.cwd(), '../../data/leaderboard-export.json'),
  ];
  for (const p of exportCandidates) {
    if (fs.existsSync(p)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as {
          daily?: LeaderboardEntry[];
          weekly?: LeaderboardEntry[];
          topGiftersWeekly?: LeaderboardEntry[];
        };
        if (parsed.daily && parsed.daily.length > 0) {
          return {
            updatedAtIso: now.toISOString(),
            updatedAtDisplay,
            daily: parsed.daily,
            weekly: parsed.weekly ?? parsed.daily,
            topGifters: parsed.topGiftersWeekly ?? parsed.weekly ?? parsed.daily,
            isSampleData: false,
          };
        }
      } catch {
        break;
      }
    }
  }

  return {
    updatedAtIso: now.toISOString(),
    updatedAtDisplay,
    daily: SAMPLE_DAILY,
    weekly: SAMPLE_WEEKLY,
    topGifters: [...SAMPLE_WEEKLY].sort((a, b) => b.totalDiamonds - a.totalDiamonds),
    isSampleData: true,
  };
}

export const SITE_META = {
  brand: 'TikTok Live Gift Race',
  siteUrl: (process.env['PUBLIC_SITE_URL'] ?? 'https://phamngochai.cv').replace(/\/$/, ''),
  tiktokLiveUrl: process.env['PUBLIC_TIKTOK_URL'] ?? 'https://www.tiktok.com/live',
};

export { CAR_LEVELS, ITEM_SPECS };

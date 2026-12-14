/**
 * TikTok Live Gift Catalog, Motorcycle Racing Liveries, Random Track Events & Demo Viewers.
 */

export const TIKTOK_GIFTS = [
  {
    id: 'rose',
    name: 'Hoa Hồng',
    emoji: '🌹',
    coins: 1,
    nitroPower: 0.14,
    bikeTier: 'Street 150cc',
    color: '#FF2A54',
    accent: '#FF8FA3',
  },
  {
    id: 'heart_me',
    name: 'Tim Tay',
    emoji: '🫰',
    coins: 5,
    nitroPower: 0.18,
    bikeTier: 'Sport 300cc',
    color: '#FF5A79',
    accent: '#FFD1DC',
  },
  {
    id: 'ice_cream',
    name: 'Kem Ốc Quế',
    emoji: '🍦',
    coins: 10,
    nitroPower: 0.22,
    bikeTier: 'Naked 400cc',
    color: '#00F0FF',
    accent: '#B8FBFF',
  },
  {
    id: 'helmet',
    name: 'Mũ Bảo Hiểm',
    emoji: '🪖',
    coins: 20,
    nitroPower: 0.26,
    bikeTier: 'Track 600cc',
    color: '#FFB703',
    accent: '#FFE599',
  },
  {
    id: 'nitro',
    name: 'Bình Nitro',
    emoji: '🔥',
    coins: 50,
    nitroPower: 0.34,
    bikeTier: 'Superbike 1000cc',
    color: '#FF6B2B',
    accent: '#FFD166',
  },
  {
    id: 'superbike',
    name: 'Siêu Mô Tô',
    emoji: '🏍️',
    coins: 299,
    nitroPower: 0.46,
    bikeTier: 'MotoGP Prototype',
    color: '#10B981',
    accent: '#A7F3D0',
  },
  {
    id: 'lion',
    name: 'Sư Tử Vàng',
    emoji: '🦁',
    coins: 29999,
    nitroPower: 0.65,
    bikeTier: 'Hyperbike V4-R',
    color: '#FACC15',
    accent: '#FEF08A',
  },
];

export const GIFT_MAP = Object.fromEntries(TIKTOK_GIFTS.map((g) => [g.id, g]));

export const BIKE_LIVERIES = [
  { body: '#FF2A54', stripe: '#FFF0F3', wheel: '#00F0FF', helmet: '#FFFFFF' },
  { body: '#00D9FF', stripe: '#E0FCFF', wheel: '#FFB703', helmet: '#0B132B' },
  { body: '#FFB703', stripe: '#14171F', wheel: '#FF2A54', helmet: '#14171F' },
  { body: '#10B981', stripe: '#ECFDF5', wheel: '#FACC15', helmet: '#FFFFFF' },
  { body: '#FF6B2B', stripe: '#FFF7ED', wheel: '#38BDF8', helmet: '#111827' },
  { body: '#3B82F6', stripe: '#EFF6FF', wheel: '#FB7185', helmet: '#FFFFFF' },
  { body: '#F43F5E', stripe: '#FEF08A', wheel: '#34D399', helmet: '#FFFBEB' },
  { body: '#22D3EE', stripe: '#0F172A', wheel: '#FF6B2B', helmet: '#F8FAFC' },
  { body: '#F97316', stripe: '#1E293B', wheel: '#00F0FF', helmet: '#FEF3C7' },
  { body: '#84CC16', stripe: '#142608', wheel: '#FF2A54', helmet: '#F7FEE7' },
];

export const RANDOM_EVENTS = [
  { id: 'nitro_surge', label: '🔥 BỐC ĐẦU NITRO!', speedDelta: 0.42, duration: 1.7, wheelie: true, color: '#FF6B2B' },
  { id: 'slipstream', label: '⚡ BẮT GIÓ ĐUÔI!', speedDelta: 0.3, duration: 1.9, wheelie: false, color: '#00F0FF' },
  { id: 'turbo_kick', label: '💨 NƯỚC RÚT CỰC GẮT!', speedDelta: 0.5, duration: 1.4, wheelie: true, color: '#FACC15' },
  { id: 'oil_slick', label: '🍌 TRƯỢT VŨNG DẦU!', speedDelta: -0.32, duration: 1.35, wheelie: false, color: '#FB7185' },
  { id: 'pothole', label: '⚠️ VẤP Ổ GÀ!', speedDelta: -0.24, duration: 1.15, wheelie: false, color: '#F59E0B' },
];

export const DEMO_VIEWERS = [
  { uniqueId: 'minh_biker99', nickname: 'Minh Biker 99' },
  { uniqueId: 'linh_xinh_hn', nickname: 'Linh Xinh HN' },
  { uniqueId: 'tuan_exciter', nickname: 'Tuấn Exciter' },
  { uniqueId: 'ngoc_thao_sg', nickname: 'Ngọc Thảo SG' },
  { uniqueId: 'hung_r1m', nickname: 'Hùng R1M' },
  { uniqueId: 'khanh_vlogs', nickname: 'Khánh Vlogs' },
  { uniqueId: 'vy_cute_2k4', nickname: 'Vy Cute 2k4' },
  { uniqueId: 'nam_cbr1000', nickname: 'Nam CBR1000' },
  { uniqueId: 'duc_ducati', nickname: 'Đức Ducati' },
  { uniqueId: 'phuong_anh', nickname: 'Phương Anh' },
  { uniqueId: 'bao_winnerx', nickname: 'Bảo WinnerX' },
  { uniqueId: 'trang_meow', nickname: 'Trang Meow' },
  { uniqueId: 'dat_moto_dn', nickname: 'Đạt Moto ĐN' },
  { uniqueId: 'quynh_nhi', nickname: 'Quỳnh Nhi' },
  { uniqueId: 'long_z1000', nickname: 'Long Z1000' },
  { uniqueId: 'thinh_speed', nickname: 'Thịnh Speed' },
];

export function matchGiftMeta(giftName = '', coins = 1) {
  const lower = String(giftName).toLowerCase();
  if (lower.includes('rose') || lower.includes('hoa hồng')) return TIKTOK_GIFTS[0];
  if (lower.includes('heart') || lower.includes('tim')) return TIKTOK_GIFTS[1];
  if (lower.includes('ice') || lower.includes('kem')) return TIKTOK_GIFTS[2];
  if (lower.includes('helmet') || lower.includes('mũ')) return TIKTOK_GIFTS[3];
  if (lower.includes('nitro') || lower.includes('fire') || lower.includes('lửa')) return TIKTOK_GIFTS[4];
  if (lower.includes('moto') || lower.includes('bike') || lower.includes('xe')) return TIKTOK_GIFTS[5];
  if (lower.includes('lion') || lower.includes('sư tử') || coins >= 5000) return TIKTOK_GIFTS[6];
  if (coins >= 200) return TIKTOK_GIFTS[5];
  if (coins >= 40) return TIKTOK_GIFTS[4];
  if (coins >= 15) return TIKTOK_GIFTS[3];
  if (coins >= 8) return TIKTOK_GIFTS[2];
  if (coins >= 3) return TIKTOK_GIFTS[1];
  return TIKTOK_GIFTS[0];
}

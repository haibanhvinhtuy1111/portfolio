/**
 * 4-Branch Skill Tree: ASSAULT, SURVIVAL, TECH, TACTICAL (20 upgrades total).
 * Every node applies direct mechanical modifiers to combat, survival, hacking, or movement.
 */

export const SKILL_BRANCHES = [
  {
    id: 'assault',
    name: 'ASSAULT',
    subtitle: 'Sát thương · Tốc độ bắn · Kiểm soát súng trường',
    color: '#FF5A36',
    nodes: [
      {
        id: 'assault_1',
        name: 'Đạn Xuyên Giáp Mk.I',
        cost: 1,
        requires: null,
        desc: '+10% sát thương cho mọi vũ khí.',
        effect: { damageMult: 0.1 },
      },
      {
        id: 'assault_2',
        name: 'Cò Bắn Cơ Khí',
        cost: 1,
        requires: 'assault_1',
        desc: '+12% tốc độ bắn (RPM) toàn bộ súng.',
        effect: { fireRateMult: 0.12 },
      },
      {
        id: 'assault_3',
        name: 'Thay Đạn Chiến Thuật',
        cost: 2,
        requires: 'assault_2',
        desc: 'Giảm 18% thời gian thay đạn và giảm 15% độ giật.',
        effect: { reloadMult: -0.18, recoilMult: -0.15 },
      },
      {
        id: 'assault_4',
        name: 'Băng Đạn Mở Rộng',
        cost: 2,
        requires: 'assault_3',
        desc: '+22% dung lượng băng đạn mọi vũ khí.',
        effect: { magMult: 0.22 },
      },
      {
        id: 'assault_5',
        name: 'Hỏa Lực Tối Thượng',
        cost: 3,
        requires: 'assault_4',
        desc: '+18% sát thương và +25% sát thương lên Boss.',
        effect: { damageMult: 0.18, bossDamageMult: 0.25 },
      },
    ],
  },
  {
    id: 'survival',
    name: 'SURVIVAL',
    subtitle: 'Máu · Giáp · Hồi phục sinh tồn',
    color: '#34D399',
    nodes: [
      {
        id: 'survival_1',
        name: 'Thể Lực Đặc Nhiệm',
        cost: 1,
        requires: null,
        desc: '+25 Máu tối đa và +20 Stamina.',
        effect: { maxHealth: 25, maxStamina: 20 },
      },
      {
        id: 'survival_2',
        name: 'Giáp Composite',
        cost: 1,
        requires: 'survival_1',
        desc: '+30 Giáp tối đa.',
        effect: { maxArmor: 30 },
      },
      {
        id: 'survival_3',
        name: 'Tự Hồi Phục Chiến Trường',
        cost: 2,
        requires: 'survival_2',
        desc: 'Hồi +3.5 Giáp/giây sau 4 giây không nhận sát thương.',
        effect: { armorRegen: 3.5 },
      },
      {
        id: 'survival_4',
        name: 'Kháng Nổ & Plasma',
        cost: 2,
        requires: 'survival_3',
        desc: 'Giảm 12% toàn bộ sát thương gánh chịu.',
        effect: { damageReduce: 0.12 },
      },
      {
        id: 'survival_5',
        name: 'Ý Chí Sống Sót Cuối Cùng',
        cost: 3,
        requires: 'survival_4',
        desc: '+45 Máu tối đa và hồi 10 HP sau mỗi mạng hạ gục.',
        effect: { maxHealth: 45, lifestealOnKill: 10 },
      },
    ],
  },
  {
    id: 'tech',
    name: 'TECH',
    subtitle: 'Hack robot · Drone · Mở khóa cửa an ninh',
    color: '#38BDF8',
    nodes: [
      {
        id: 'tech_1',
        name: 'Bộ Giải Mã HELIX',
        cost: 1,
        requires: null,
        desc: 'Tốc độ hack terminal nhanh gấp 2 và cho phép hack cửa khóa an ninh.',
        effect: { canHackDoors: true, hackSpeed: 1.0 },
      },
      {
        id: 'tech_2',
        name: 'Tụ Năng Lượng Lượng Tử',
        cost: 1,
        requires: 'tech_1',
        desc: '+30% tốc độ hồi năng lượng kỹ năng (phím Q).',
        effect: { energyRegen: 0.3 },
      },
      {
        id: 'tech_3',
        name: 'Xung Phá Giáp Robot',
        cost: 2,
        requires: 'tech_2',
        desc: '+20% sát thương lên kẻ địch cơ giới & vũ khí năng lượng.',
        effect: { mechDamageMult: 0.2 },
      },
      {
        id: 'tech_4',
        name: 'Đầu Đạn EMP Tự Chế',
        cost: 2,
        requires: 'tech_3',
        desc: 'Lựu đạn (phím G) có thêm hiệu ứng làm choáng EMP 3 giây và +25% bán kính nổ.',
        effect: { grenadeEmp: true, explosionRadiusMult: 0.25 },
      },
      {
        id: 'tech_5',
        name: 'Quyền Kiểm Soát Mạng Lưới',
        cost: 3,
        requires: 'tech_4',
        desc: 'Giảm 25% thời gian hồi chiêu kỹ năng Q và +35% tầm quét Radar.',
        effect: { cooldownReduce: 0.25, radarRangeMult: 0.35 },
      },
    ],
  },
  {
    id: 'tactical',
    name: 'TACTICAL',
    subtitle: 'Tốc độ · Né tránh · Tàng hình · Chí mạng',
    color: '#F59E0B',
    nodes: [
      {
        id: 'tactical_1',
        name: 'Bước Chạy Cơ Động',
        cost: 1,
        requires: null,
        desc: '+10% tốc độ di chuyển và giảm 25% tiêu hao Stamina khi chạy nhanh.',
        effect: { moveSpeed: 0.1, staminaCostMult: -0.25 },
      },
      {
        id: 'tactical_2',
        name: 'Điểm Bắn Chí Mạng',
        cost: 1,
        requires: 'tactical_1',
        desc: '+10% tỷ lệ chí mạng và +20% sát thương Headshot.',
        effect: { critChance: 0.1, headshotMult: 0.2 },
      },
      {
        id: 'tactical_3',
        name: 'Âm Lặng Chiến Thuật',
        cost: 2,
        requires: 'tactical_2',
        desc: 'Giảm 30% tầm phát hiện của kẻ địch khi ngồi (Ctrl).',
        effect: { stealthFactor: 0.3 },
      },
      {
        id: 'tactical_4',
        name: 'Phản Xạ Sát Thủ',
        cost: 2,
        requires: 'tactical_3',
        desc: 'Chuỗi hạ gục (Combo Kill) tăng thêm +15% điểm XP & Credits.',
        effect: { rewardMult: 0.15 },
      },
      {
        id: 'tactical_5',
        name: 'Bóng Ma BLACK ZERO',
        cost: 3,
        requires: 'tactical_4',
        desc: '+15% tỷ lệ chí mạng, +12% tốc chạy và né 10% đòn bắn địch.',
        effect: { critChance: 0.15, moveSpeed: 0.12, dodgeChance: 0.1 },
      },
    ],
  },
];

export const ALL_SKILL_NODES = SKILL_BRANCHES.flatMap((b) =>
  b.nodes.map((n) => ({ ...n, branchId: b.id, branchName: b.name, color: b.color })),
);

export const SKILL_NODE_MAP = Object.fromEntries(ALL_SKILL_NODES.map((n) => [n.id, n]));

/**
 * Aggregate all unlocked skill tree bonuses into a flat stat modifier object.
 */
export function computeSkillModifiers(unlockedIds = []) {
  const mods = {
    damageMult: 1,
    fireRateMult: 1,
    reloadMult: 1,
    recoilMult: 1,
    magMult: 1,
    bossDamageMult: 1,
    mechDamageMult: 1,
    maxHealth: 0,
    maxArmor: 0,
    maxStamina: 0,
    armorRegen: 0,
    damageReduce: 0,
    lifestealOnKill: 0,
    canHackDoors: false,
    hackSpeed: 1,
    energyRegen: 1,
    grenadeEmp: false,
    explosionRadiusMult: 1,
    cooldownReduce: 0,
    radarRangeMult: 1,
    moveSpeed: 1,
    staminaCostMult: 1,
    critChance: 0,
    headshotMult: 0,
    stealthFactor: 0,
    rewardMult: 1,
    dodgeChance: 0,
  };

  for (const id of unlockedIds) {
    const node = SKILL_NODE_MAP[id];
    if (!node) continue;
    const e = node.effect;
    if (e.damageMult) mods.damageMult += e.damageMult;
    if (e.fireRateMult) mods.fireRateMult += e.fireRateMult;
    if (e.reloadMult) mods.reloadMult += e.reloadMult;
    if (e.recoilMult) mods.recoilMult += e.recoilMult;
    if (e.magMult) mods.magMult += e.magMult;
    if (e.bossDamageMult) mods.bossDamageMult += e.bossDamageMult;
    if (e.mechDamageMult) mods.mechDamageMult += e.mechDamageMult;
    if (e.maxHealth) mods.maxHealth += e.maxHealth;
    if (e.maxArmor) mods.maxArmor += e.maxArmor;
    if (e.maxStamina) mods.maxStamina += e.maxStamina;
    if (e.armorRegen) mods.armorRegen += e.armorRegen;
    if (e.damageReduce) mods.damageReduce += e.damageReduce;
    if (e.lifestealOnKill) mods.lifestealOnKill += e.lifestealOnKill;
    if (e.canHackDoors) mods.canHackDoors = true;
    if (e.hackSpeed) mods.hackSpeed += e.hackSpeed;
    if (e.energyRegen) mods.energyRegen += e.energyRegen;
    if (e.grenadeEmp) mods.grenadeEmp = true;
    if (e.explosionRadiusMult) mods.explosionRadiusMult += e.explosionRadiusMult;
    if (e.cooldownReduce) mods.cooldownReduce += e.cooldownReduce;
    if (e.radarRangeMult) mods.radarRangeMult += e.radarRangeMult;
    if (e.moveSpeed) mods.moveSpeed += e.moveSpeed;
    if (e.staminaCostMult) mods.staminaCostMult += e.staminaCostMult;
    if (e.critChance) mods.critChance += e.critChance;
    if (e.headshotMult) mods.headshotMult += e.headshotMult;
    if (e.stealthFactor) mods.stealthFactor += e.stealthFactor;
    if (e.rewardMult) mods.rewardMult += e.rewardMult;
    if (e.dodgeChance) mods.dodgeChance += e.dodgeChance;
  }

  return mods;
}

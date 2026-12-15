import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import { LANE_COLORS } from '@race/shared';

export interface RaceAtlas {
  source: TextureSource;
  /** Car/moto bodies for Lv1..Lv5 (indices 0..4) plus Golden Supercar (index 5) */
  vehicles: Texture[];
  glow: Texture;
  shield: Texture;
  oil: Texture;
  rocket: Texture;
  flame: Texture;
  smoke: Texture;
  spark: Texture;
  coin: Texture;
  confetti: Texture;
  destroy: () => void;
}

/**
 * Generates a single packed 1024x512 procedural GPU Texture Atlas on startup.
 * Avoids external image fetches, minimizes GPU texture binds, and provides
 * pre-baked radial glow sprites instead of expensive WebGL blur filters.
 */
export function createRaceAtlas(): RaceAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural atlas');
  }

  // Row 0 (y=0..128): 6 vehicle tiers (160x80 cells)
  // Lv1..Lv5 rendered in neutral bright metallic white/silver so Pixi tint applies lane colors cleanly;
  // Index 5 is pre-colored radiant Golden Supercar!
  const vehicleSpecs = [
    { tier: 1, base: '#e2e8f0', trim: '#94a3b8', wing: false, neon: false, golden: false },
    { tier: 2, base: '#f1f5f9', trim: '#38bdf8', wing: true, neon: false, golden: false },
    { tier: 3, base: '#f8fafc', trim: '#10b981', wing: true, neon: true, golden: false },
    { tier: 4, base: '#ffffff', trim: '#ff2a54', wing: true, neon: true, golden: false },
    { tier: 5, base: '#ffffff', trim: '#ffb703', wing: true, neon: true, golden: false },
    { tier: 6, base: '#ffd166', trim: '#fff3b0', wing: true, neon: true, golden: true },
  ];

  vehicleSpecs.forEach((spec, i) => {
    const ox = i * 160;
    const oy = 0;
    drawVehicleSprite(ctx, ox, oy, 160, 80, spec);
  });

  // Row 1 (y=140): Glow sprite (128x128), Shield bubble (128x128), Oil slick (128x96), Rocket (96x48)
  drawGlowSprite(ctx, 0, 140, 128);
  drawShieldSprite(ctx, 140, 140, 128);
  drawOilSlickSprite(ctx, 280, 156, 128, 96);
  drawRocketSprite(ctx, 420, 180, 96, 48);

  // Row 2 (y=300): Particle sprites (64x64 cells)
  drawFlameParticle(ctx, 0, 300, 64);
  drawSmokeParticle(ctx, 72, 300, 64);
  drawSparkParticle(ctx, 144, 300, 64);
  drawCoinParticle(ctx, 216, 300, 64);
  drawConfettiParticle(ctx, 288, 300, 64);

  const baseTexture = Texture.from(canvas);
  const source = baseTexture.source;

  const slice = (x: number, y: number, w: number, h: number): Texture =>
    new Texture({ source, frame: new Rectangle(x, y, w, h) });

  const vehicles = vehicleSpecs.map((_, i) => slice(i * 160, 0, 160, 80));

  return {
    source,
    vehicles,
    glow: slice(0, 140, 128, 128),
    shield: slice(140, 140, 128, 128),
    oil: slice(280, 156, 128, 96),
    rocket: slice(420, 180, 96, 48),
    flame: slice(0, 300, 64, 64),
    smoke: slice(72, 300, 64, 64),
    spark: slice(144, 300, 64, 64),
    coin: slice(216, 300, 64, 64),
    confetti: slice(288, 300, 64, 64),
    destroy: () => {
      baseTexture.destroy(true);
    },
  };
}

function drawVehicleSprite(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  spec: { tier: number; base: string; trim: string; wing: boolean; neon: boolean; golden: boolean },
): void {
  ctx.save();
  ctx.translate(ox, oy);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.56, w * 0.39, h * 0.31, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear tires & front tires (top-down sport superbike/hypercar hybrid silhouette facing RIGHT)
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, 24, 12, 32, 12, 5);
  ctx.fill();
  roundRect(ctx, 24, h - 24, 32, 12, 5);
  ctx.fill();
  roundRect(ctx, 102, 14, 30, 11, 5);
  ctx.fill();
  roundRect(ctx, 102, h - 25, 30, 11, 5);
  ctx.fill();

  // Twin exhaust nozzles
  ctx.fillStyle = '#334155';
  roundRect(ctx, 12, 26, 14, 9, 3);
  ctx.fill();
  roundRect(ctx, 12, h - 35, 14, 9, 3);
  ctx.fill();

  // Main aerodynamic chassis
  const grad = ctx.createLinearGradient(20, 16, 148, h - 16);
  if (spec.golden) {
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.45, '#fef08a');
    grad.addColorStop(0.7, '#eab308');
    grad.addColorStop(1, '#fffbeb');
  } else {
    grad.addColorStop(0, '#cbd5e1');
    grad.addColorStop(0.5, spec.base);
    grad.addColorStop(1, '#94a3b8');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(106, 16);
  ctx.quadraticCurveTo(148, 22, 150, h / 2);
  ctx.quadraticCurveTo(148, h - 22, 106, h - 16);
  ctx.lineTo(22, h - 22);
  ctx.quadraticCurveTo(16, h / 2, 22, 22);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = spec.golden ? '#fff7d6' : 'rgba(15,23,42,0.55)';
  ctx.stroke();

  // Rear carbon spoiler for Lv2+
  if (spec.wing) {
    ctx.fillStyle = spec.golden ? '#b45309' : '#1e293b';
    roundRect(ctx, 18, 15, 13, h - 30, 4);
    ctx.fill();
    ctx.fillStyle = spec.trim;
    roundRect(ctx, 21, 17, 4, h - 34, 2);
    ctx.fill();
  }

  // Center racing stripe & side neon vents for Lv3+
  ctx.fillStyle = spec.trim;
  roundRect(ctx, 36, h / 2 - 4, 94, 8, 4);
  ctx.fill();

  if (spec.neon) {
    ctx.fillStyle = spec.golden ? '#ffffff' : spec.trim;
    roundRect(ctx, 48, 20, 46, 4, 2);
    ctx.fill();
    roundRect(ctx, 48, h - 24, 46, 4, 2);
    ctx.fill();
  }

  // Sleek tinted canopy / cockpit visor
  const visorGrad = ctx.createLinearGradient(58, 24, 118, h - 24);
  visorGrad.addColorStop(0, '#020617');
  visorGrad.addColorStop(0.5, spec.golden ? '#78350f' : '#1e293b');
  visorGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.moveTo(56, 28);
  ctx.quadraticCurveTo(96, 23, 118, h / 2);
  ctx.quadraticCurveTo(96, h - 23, 56, h - 28);
  ctx.quadraticCurveTo(48, h / 2, 56, 28);
  ctx.closePath();
  ctx.fill();

  // Specular highlight across visor
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(88, h / 2 - 5, 16, 4, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Headlight beams
  ctx.fillStyle = spec.golden ? '#fffbeb' : '#e0f2fe';
  ctx.beginPath();
  ctx.ellipse(142, 28, 6, 3.2, 0.25, 0, Math.PI * 2);
  ctx.ellipse(142, h - 28, 6, 3.2, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Level chevrons on nose for Lv4+
  if (spec.tier >= 4) {
    ctx.strokeStyle = spec.golden ? '#ffffff' : spec.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(122, h / 2 - 8);
    ctx.lineTo(132, h / 2);
    ctx.lineTo(122, h / 2 + 8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawGlowSprite(ctx: CanvasRenderingContext2D, ox: number, oy: number, size: number): void {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(ox, oy, size, size);
}

function drawShieldSprite(ctx: CanvasRenderingContext2D, ox: number, oy: number, size: number): void {
  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const r = size * 0.44;
  const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
  g.addColorStop(0, 'rgba(56,189,248,0.06)');
  g.addColorStop(0.75, 'rgba(56,189,248,0.28)');
  g.addColorStop(0.95, 'rgba(186,230,253,0.95)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(224,242,254,0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
}

function drawOilSlickSprite(ctx: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number): void {
  const cx = ox + w / 2;
  const cy = oy + h / 2;
  ctx.save();
  const g = ctx.createRadialGradient(cx - 10, cy - 6, 8, cx, cy, w * 0.46);
  g.addColorStop(0, '#312e81');
  g.addColorStop(0.45, '#0f172a');
  g.addColorStop(0.75, '#064e3b');
  g.addColorStop(1, 'rgba(2,6,23,0.95)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.44, h * 0.38, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52,211,153,0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawRocketSprite(ctx: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = '#ff2a54';
  ctx.beginPath();
  ctx.moveTo(16, h * 0.3);
  ctx.lineTo(w - 22, h * 0.28);
  ctx.lineTo(w - 4, h * 0.5);
  ctx.lineTo(w - 22, h * 0.72);
  ctx.lineTo(16, h * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.ellipse(14, h * 0.5, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlameParticle(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  const cx = ox + s / 2;
  const cy = oy + s / 2;
  const g = ctx.createRadialGradient(cx + 6, cy, 2, cx, cy, s * 0.44);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.44, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSmokeParticle(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  const cx = ox + s / 2;
  const cy = oy + s / 2;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, s * 0.45);
  g.addColorStop(0, 'rgba(226,232,240,0.65)');
  g.addColorStop(1, 'rgba(226,232,240,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawSparkParticle(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, ox + 6, oy + s / 2 - 4, s - 12, 8, 4);
  ctx.fill();
}

function drawCoinParticle(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  const cx = ox + s / 2;
  const cy = oy + s / 2;
  const g = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, s * 0.4);
  g.addColorStop(0, '#fef9c3');
  g.addColorStop(0.6, '#facc15');
  g.addColorStop(1, '#ca8a04');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawConfettiParticle(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, ox + 12, oy + 20, s - 24, s - 40, 4);
  ctx.fill();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

interface CachedAvatar {
  texture: Texture;
  avatarUrl: string;
  loading: boolean;
}

/**
 * Circular avatar texture cache with crisp initials fallback and explicit GPU cleanup
 * (`texture.destroy(true)`) whenever a racer leaves the match so VRAM never leaks over 6h+.
 */
export class AvatarTextureCache {
  private readonly entries = new Map<string, CachedAvatar>();
  private readonly size = 96;

  getTexture(userId: string, initials: string, avatarUrl: string, laneIndex: number): Texture {
    const existing = this.entries.get(userId);
    if (existing) {
      if (avatarUrl && existing.avatarUrl !== avatarUrl && !existing.loading) {
        this.loadRemoteAvatar(userId, initials, avatarUrl, laneIndex);
      }
      return existing.texture;
    }

    const fallbackTex = this.createInitialsTexture(initials, laneIndex);
    this.entries.set(userId, {
      texture: fallbackTex,
      avatarUrl: '',
      loading: false,
    });

    if (avatarUrl) {
      this.loadRemoteAvatar(userId, initials, avatarUrl, laneIndex);
    }

    return fallbackTex;
  }

  /** Destroys GPU textures for any userId no longer active in the current match. */
  pruneInactive(activeUserIds: Set<string>): void {
    for (const [userId, entry] of this.entries) {
      if (!activeUserIds.has(userId)) {
        entry.texture.destroy(true);
        this.entries.delete(userId);
      }
    }
  }

  sizeCount(): number {
    return this.entries.size;
  }

  destroyAll(): void {
    for (const entry of this.entries.values()) {
      entry.texture.destroy(true);
    }
    this.entries.clear();
  }

  private createInitialsTexture(initials: string, laneIndex: number): Texture {
    const s = this.size;
    const canvas = document.createElement('canvas');
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext('2d')!;
    const color = LANE_COLORS[laneIndex % LANE_COLORS.length] ?? '#00F0FF';

    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, color);
    grad.addColorStop(1, '#1e293b');
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.41, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials.slice(0, 2).toUpperCase(), s / 2, s / 2 + 2);

    return Texture.from(canvas);
  }

  private loadRemoteAvatar(
    userId: string,
    _initials: string,
    avatarUrl: string,
    laneIndex: number,
  ): void {
    const entry = this.entries.get(userId);
    if (!entry) return;
    entry.loading = true;
    entry.avatarUrl = avatarUrl;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const current = this.entries.get(userId);
      if (!current) return; // Racer already left and was cleaned up
      const s = this.size;
      const canvas = document.createElement('canvas');
      canvas.width = s;
      canvas.height = s;
      const ctx = canvas.getContext('2d')!;
      const borderColor = LANE_COLORS[laneIndex % LANE_COLORS.length] ?? '#00F0FF';

      ctx.save();
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 4, 4, s - 8, s - 8);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.45, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      const oldTex = current.texture;
      current.texture = Texture.from(canvas);
      current.loading = false;
      oldTex.destroy(true);
    };
    img.onerror = () => {
      const current = this.entries.get(userId);
      if (current) {
        current.loading = false;
      }
    };
    img.src = avatarUrl;
  }
}

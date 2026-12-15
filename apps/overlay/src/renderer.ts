import {
  Application,
  BitmapFont,
  BitmapText,
  Container,
  Graphics,
  Sprite,
  Texture,
  TilingSprite,
} from 'pixi.js';
import {
  LANE_COLORS,
  SERVER_TICK_MS,
  type CarSnapshot,
  type FxTriggerEvent,
  type RaceSnapshot,
  type ThemeId,
} from '@race/shared';
import { AvatarTextureCache, createRaceAtlas, type RaceAtlas } from './atlas.js';
import type { OverlayUrlConfig } from './config.js';
import { ParticlePool } from './particles.js';
import type { SoundEngine } from './sound.js';

const WORLD_TRACK_LENGTH = 5600;
const MAX_CAR_SLOTS = 16;
const MAX_OIL_SLOTS = 24;
const MAX_ROCKET_SLOTS = 8;
const MAX_SPEEDLINE_SLOTS = 28;

interface CarRenderSlot {
  root: Container;
  laneProgressBg: Graphics;
  laneProgressFill: Graphics;
  glow: Sprite;
  vehicle: Sprite;
  shield: Sprite;
  avatar: Sprite;
  label: BitmapText;
  userId: string;
  prevPos: number;
  currPos: number;
  displayPos: number;
  lastLevel: number;
  lastGolden: boolean;
}

interface FlyingRocket {
  sprite: Sprite;
  active: boolean;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  t: number;
}

interface SpeedLine {
  graphic: Graphics;
  x: number;
  y: number;
  speed: number;
  len: number;
}

interface ThemeTextures {
  sky: Texture;
  mid: Texture;
  road: Texture;
  laneLineColor: number;
  accentColor: number;
}

export interface RendererMetrics {
  fps: number;
  avgFrameMs: number;
  qualityTier: 'high' | 'medium' | 'low';
  avatarCacheSize: number;
}

/**
 * PixiJS v8 WebGL2 race renderer:
 *  - 60fps smooth interpolation over 20Hz server snapshots
 *  - Zero per-frame allocations (pre-allocated pools for cars, particles, oil, rockets, speed lines)
 *  - Multi-layer parallax themes (neon / desert / snow) + transparent & chroma-key green modes
 *  - Adaptive quality governor targeting 60fps (min 30fps on weak devices)
 */
export class RaceRenderer {
  private readonly cfg: OverlayUrlConfig;
  private readonly sound: SoundEngine;
  private app!: Application;
  private atlas!: RaceAtlas;
  private avatarCache = new AvatarTextureCache();
  private particles!: ParticlePool;

  private stageRoot = new Container();
  private bgLayer = new Container();
  private worldLayer = new Container();
  private trackLayer = new Container();
  private hazardLayer = new Container();
  private carLayer = new Container();
  private projectileLayer = new Container();
  private fxOverlayLayer = new Container();

  private skyTiling!: TilingSprite;
  private midTiling!: TilingSprite;
  private roadTiling!: TilingSprite;
  private laneLinesGfx = new Graphics();
  private finishLineGfx = new Graphics();
  private lightningGfx = new Graphics();
  private flashRect = new Graphics();

  private themeTextures = new Map<ThemeId, ThemeTextures>();
  private currentTheme: ThemeId = 'neon';

  private carSlots: CarRenderSlot[] = [];
  private oilSprites: Sprite[] = [];
  private rockets: FlyingRocket[] = [];
  private speedLines: SpeedLine[] = [];

  private latestSnapshot: RaceSnapshot | null = null;
  private snapshotReceivedAt = 0;
  private lastMatchId = -1;
  private lastPhase = '';
  private lastCountdownSec = -1;
  private processedFxIds = new Set<number>();

  private cameraX = 0;
  private cameraZoom = 1;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private lightningTimer = 0;
  private goldenZoomTimer = 0;
  private elapsedSec = 0;

  // Adaptive quality monitor
  private avgFrameMs = 16.6;
  private slowFrameStreak = 0;
  private fastFrameStreak = 0;
  private qualityTier: 'high' | 'medium' | 'low' = 'high';

  // Track vertical geometry
  private trackTopY = 0;
  private trackHeight = 0;

  constructor(cfg: OverlayUrlConfig, sound: SoundEngine) {
    this.cfg = cfg;
    this.sound = sound;
    this.currentTheme = cfg.themeOverride ?? 'neon';
  }

  async init(mountEl: HTMLElement): Promise<void> {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.app = new Application();
    await this.app.init({
      width: this.cfg.width,
      height: this.cfg.height,
      resolution: dpr,
      autoDensity: true,
      antialias: true,
      preference: 'webgl',
      powerPreference: 'high-performance',
      backgroundAlpha: this.cfg.bg === 'transparent' ? 0 : 1,
      backgroundColor: this.cfg.bg === 'green' ? 0x00ff00 : 0x070a14,
    });

    const canvas = this.app.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    mountEl.appendChild(canvas);

    // Install BitmapFont once for high-speed GPU-batched labels
    BitmapFont.install({
      name: 'RaceHudFont',
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        fontSize: 28,
        fontWeight: '800',
        fill: '#ffffff',
        stroke: { color: '#040711', width: 5, join: 'round' },
      },
      chars: [
        [' ', '~'],
        'ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼỀỀỂưăạảấầẩẫậắằẳẵặẹẻẽềềểỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪễệỉịọỏốồổỗộớờởỡợụủứừỬỮỰỲỴÝỶỸửữựỳỵỷỹ…·⚡★',
      ],
    });

    this.atlas = createRaceAtlas();
    this.particles = new ParticlePool(260, this.atlas.flame);

    // Track placement inside logical 1080x1920 (portrait) or 1920x1080 (landscape)
    if (this.cfg.layout === 'portrait') {
      this.trackTopY = 530;
      this.trackHeight = 930;
    } else {
      this.trackTopY = 260;
      this.trackHeight = 590;
    }

    this.buildThemes();
    this.buildSceneGraph();
    this.applyTheme(this.currentTheme);

    this.app.ticker.add((ticker) => {
      this.onFrame(ticker.deltaMS);
    });
  }

  ingestSnapshot(snapshot: RaceSnapshot): void {
    const now = performance.now();
    const isNewMatch = snapshot.matchId !== this.lastMatchId;
    const targetTheme = this.cfg.themeOverride ?? snapshot.theme;
    if (targetTheme !== this.currentTheme) {
      this.applyTheme(targetTheme);
    }

    // Track phase transitions & audio cues
    if (snapshot.phase !== this.lastPhase) {
      if (snapshot.phase === 'RACING') {
        this.sound.playBeep(true);
      } else if (snapshot.phase === 'FINISH') {
        this.sound.playFanfare();
        this.spawnFinishConfetti();
      }
      this.lastPhase = snapshot.phase;
    }

    if (snapshot.phase === 'COUNTDOWN') {
      const sec = Math.ceil(snapshot.phaseRemainingMs / 1000);
      if (sec !== this.lastCountdownSec && sec > 0 && sec <= 5) {
        this.lastCountdownSec = sec;
        this.sound.playBeep(false);
      }
    } else {
      this.lastCountdownSec = -1;
    }

    // Prune inactive avatar textures whenever match changes or racers rotate out
    const activeIds = new Set<string>();
    for (const c of snapshot.cars) {
      activeIds.add(c.userId);
    }
    this.avatarCache.pruneInactive(activeIds);

    if (isNewMatch) {
      this.lastMatchId = snapshot.matchId;
      this.processedFxIds.clear();
      this.particles.clear();
      this.cameraX = 0;
    }

    // Update interpolation targets per car slot (zero allocations)
    const count = Math.min(snapshot.cars.length, MAX_CAR_SLOTS);
    for (let i = 0; i < MAX_CAR_SLOTS; i++) {
      const slot = this.carSlots[i]!;
      if (i >= count) {
        slot.root.visible = false;
        slot.userId = '';
        continue;
      }

      const car = snapshot.cars[i]!;
      const sameUser = slot.userId === car.userId && !isNewMatch && this.latestSnapshot !== null;
      slot.userId = car.userId;
      slot.prevPos = sameUser ? slot.displayPos : car.pos;
      slot.currPos = car.pos;
      if (!sameUser) {
        slot.displayPos = car.pos;
      }

      this.syncCarVisuals(slot, car, count);
    }

    // Trigger one-shot FX events
    for (const fx of snapshot.fxEvents) {
      if (!this.processedFxIds.has(fx.id)) {
        this.processedFxIds.add(fx.id);
        this.triggerFxEvent(fx, snapshot);
      }
    }
    if (this.processedFxIds.size > 200) {
      this.processedFxIds.clear();
      for (const fx of snapshot.fxEvents) this.processedFxIds.add(fx.id);
    }

    this.latestSnapshot = snapshot;
    this.snapshotReceivedAt = now;
  }

  getMetrics(): RendererMetrics {
    return {
      fps: Math.round(1000 / Math.max(1, this.avgFrameMs)),
      avgFrameMs: Number(this.avgFrameMs.toFixed(1)),
      qualityTier: this.qualityTier,
      avatarCacheSize: this.avatarCache.sizeCount(),
    };
  }

  destroy(): void {
    this.avatarCache.destroyAll();
    this.atlas.destroy();
    for (const t of this.themeTextures.values()) {
      t.sky.destroy(true);
      t.mid.destroy(true);
      t.road.destroy(true);
    }
    this.themeTextures.clear();
    this.app.destroy(true);
  }

  // ---- Scene & Theme Setup ----

  private buildSceneGraph(): void {
    const { width, height } = this.cfg;
    this.app.stage.addChild(this.stageRoot);

    this.stageRoot.addChild(this.bgLayer);
    this.stageRoot.addChild(this.worldLayer);
    this.stageRoot.addChild(this.fxOverlayLayer);

    // Parallax tiling layers
    const initTheme = this.themeTextures.get(this.currentTheme)!;
    this.skyTiling = new TilingSprite({ texture: initTheme.sky, width, height: this.trackTopY + 40 });
    this.midTiling = new TilingSprite({
      texture: initTheme.mid,
      width,
      height: 220,
    });
    this.midTiling.y = this.trackTopY - 190;

    this.roadTiling = new TilingSprite({
      texture: initTheme.road,
      width,
      height: this.trackHeight,
    });
    this.roadTiling.y = this.trackTopY;

    if (this.cfg.bg === 'scene') {
      this.bgLayer.addChild(this.skyTiling, this.midTiling, this.roadTiling);
    } else if (this.cfg.bg === 'transparent') {
      this.roadTiling.alpha = 0.72;
      this.bgLayer.addChild(this.roadTiling);
    } else {
      // Green chroma key mode: keep track surface subtle & crisp over #00FF00
      this.roadTiling.alpha = 0.88;
      this.bgLayer.addChild(this.roadTiling);
    }

    this.bgLayer.addChild(this.laneLinesGfx);

    this.worldLayer.addChild(this.trackLayer);
    this.worldLayer.addChild(this.hazardLayer);
    this.worldLayer.addChild(this.particles.container);
    this.worldLayer.addChild(this.carLayer);
    this.worldLayer.addChild(this.projectileLayer);

    // Draw checkered finish line at WORLD_TRACK_LENGTH
    this.drawFinishLine();
    this.trackLayer.addChild(this.finishLineGfx);

    // Pre-allocate oil slick sprites
    for (let i = 0; i < MAX_OIL_SLOTS; i++) {
      const sp = new Sprite(this.atlas.oil);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.hazardLayer.addChild(sp);
      this.oilSprites.push(sp);
    }

    // Pre-allocate car slots
    for (let i = 0; i < MAX_CAR_SLOTS; i++) {
      const root = new Container();
      root.visible = false;

      const laneProgressBg = new Graphics();
      const laneProgressFill = new Graphics();

      const glow = new Sprite(this.atlas.glow);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.alpha = 0;

      const vehicle = new Sprite(this.atlas.vehicles[0]!);
      vehicle.anchor.set(0.5);

      const shield = new Sprite(this.atlas.shield);
      shield.anchor.set(0.5);
      shield.scale.set(1.15);
      shield.visible = false;

      const avatar = new Sprite(Texture.EMPTY);
      avatar.anchor.set(0.5);
      avatar.width = 44;
      avatar.height = 44;
      avatar.x = -88;

      const label = new BitmapText({
        text: '',
        style: { fontFamily: 'RaceHudFont', fontSize: 22 },
      });
      label.anchor.set(0.5, 1);
      label.y = -34;

      root.addChild(laneProgressBg, laneProgressFill, glow, vehicle, shield, avatar, label);
      this.carLayer.addChild(root);

      this.carSlots.push({
        root,
        laneProgressBg,
        laneProgressFill,
        glow,
        vehicle,
        shield,
        avatar,
        label,
        userId: '',
        prevPos: 0,
        currPos: 0,
        displayPos: 0,
        lastLevel: 1,
        lastGolden: false,
      });
    }

    // Pre-allocate flying rockets
    for (let i = 0; i < MAX_ROCKET_SLOTS; i++) {
      const sp = new Sprite(this.atlas.rocket);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.projectileLayer.addChild(sp);
      this.rockets.push({
        sprite: sp,
        active: false,
        startX: 0,
        startY: 0,
        endX: 0,
        endY: 0,
        t: 0,
      });
    }

    // Pre-allocate speed lines
    for (let i = 0; i < MAX_SPEEDLINE_SLOTS; i++) {
      const g = new Graphics();
      const len = 70 + Math.random() * 140;
      g.rect(0, 0, len, 2.5).fill({ color: 0xe0f2fe, alpha: 0.36 });
      g.visible = false;
      this.fxOverlayLayer.addChild(g);
      this.speedLines.push({
        graphic: g,
        x: Math.random() * width,
        y: this.trackTopY + Math.random() * this.trackHeight,
        speed: 1400 + Math.random() * 1200,
        len,
      });
    }

    // Lightning & flash overlay
    this.flashRect.rect(0, 0, width, height).fill({ color: 0xfef9c3 });
    this.flashRect.alpha = 0;
    this.fxOverlayLayer.addChild(this.lightningGfx, this.flashRect);

    this.drawLaneDividers(8);
  }

  private drawFinishLine(): void {
    const g = this.finishLineGfx;
    g.clear();
    const startX = this.posToWorldX(1);
    const cell = 24;
    const cols = 3;
    const rows = Math.ceil(this.trackHeight / cell);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isWhite = (r + c) % 2 === 0;
        g.rect(startX + c * cell, this.trackTopY + r * cell, cell, cell).fill({
          color: isWhite ? 0xffffff : 0x0f172a,
          alpha: 0.95,
        });
      }
    }
    // Glowing start/finish arch bar
    g.rect(startX - 4, this.trackTopY - 12, 8, this.trackHeight + 24).fill({
      color: 0xffb703,
      alpha: 0.95,
    });
  }

  private drawLaneDividers(laneCount: number): void {
    const g = this.laneLinesGfx;
    g.clear();
    const theme = this.themeTextures.get(this.currentTheme)!;
    const laneH = this.trackHeight / Math.max(1, laneCount);

    // Top & bottom neon curb rails
    g.rect(0, this.trackTopY - 4, this.cfg.width, 6).fill({ color: theme.accentColor, alpha: 0.9 });
    g.rect(0, this.trackTopY + this.trackHeight - 2, this.cfg.width, 6).fill({
      color: theme.accentColor,
      alpha: 0.9,
    });

    for (let i = 1; i < laneCount; i++) {
      const y = this.trackTopY + i * laneH;
      for (let x = 0; x < this.cfg.width; x += 56) {
        g.rect(x, y - 1.5, 30, 3).fill({ color: theme.laneLineColor, alpha: 0.34 });
      }
    }
  }

  private buildThemes(): void {
    this.themeTextures.set('neon', this.createThemeTextures('neon'));
    this.themeTextures.set('desert', this.createThemeTextures('desert'));
    this.themeTextures.set('snow', this.createThemeTextures('snow'));
  }

  private createThemeTextures(theme: ThemeId): ThemeTextures {
    // 1. Sky backdrop (512x540 tileable)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 540;
    const sctx = skyCanvas.getContext('2d')!;
    const skyGrad = sctx.createLinearGradient(0, 0, 0, 540);
    if (theme === 'neon') {
      skyGrad.addColorStop(0, '#050816');
      skyGrad.addColorStop(0.55, '#130b2e');
      skyGrad.addColorStop(1, '#1e1b4b');
    } else if (theme === 'desert') {
      skyGrad.addColorStop(0, '#2a0f18');
      skyGrad.addColorStop(0.55, '#9a3412');
      skyGrad.addColorStop(1, '#f59e0b');
    } else {
      skyGrad.addColorStop(0, '#041225');
      skyGrad.addColorStop(0.5, '#0b2948');
      skyGrad.addColorStop(1, '#1d4ed8');
    }
    sctx.fillStyle = skyGrad;
    sctx.fillRect(0, 0, 512, 540);

    // Stars or aurora bands
    sctx.fillStyle = theme === 'desert' ? 'rgba(255,237,213,0.22)' : 'rgba(224,242,254,0.65)';
    for (let i = 0; i < 42; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 53) % 260;
      const r = 1 + (i % 2);
      sctx.beginPath();
      sctx.arc(sx, sy, r, 0, Math.PI * 2);
      sctx.fill();
    }

    if (theme === 'snow') {
      const aurora = sctx.createLinearGradient(0, 80, 512, 220);
      aurora.addColorStop(0, 'rgba(16,185,129,0)');
      aurora.addColorStop(0.5, 'rgba(56,189,248,0.28)');
      aurora.addColorStop(1, 'rgba(16,185,129,0)');
      sctx.fillStyle = aurora;
      sctx.fillRect(0, 90, 512, 130);
    }

    // 2. Parallax midground skyline / mesas / mountains (512x220 tileable)
    const midCanvas = document.createElement('canvas');
    midCanvas.width = 512;
    midCanvas.height = 220;
    const mctx = midCanvas.getContext('2d')!;
    if (theme === 'neon') {
      const heights = [120, 180, 95, 165, 140, 200, 110, 155];
      heights.forEach((bh, idx) => {
        const bx = idx * 64;
        mctx.fillStyle = idx % 2 === 0 ? '#0b1026' : '#111633';
        mctx.fillRect(bx + 4, 220 - bh, 56, bh);
        // Glowing neon trim & windows
        mctx.fillStyle = idx % 2 === 0 ? '#00f0ff' : '#ff2a54';
        mctx.fillRect(bx + 6, 220 - bh, 52, 4);
        mctx.fillStyle = 'rgba(255,255,255,0.22)';
        for (let wy = 220 - bh + 14; wy < 208; wy += 16) {
          for (let wx = bx + 12; wx < bx + 52; wx += 12) {
            mctx.fillRect(wx, wy, 6, 8);
          }
        }
      });
    } else if (theme === 'desert') {
      mctx.fillStyle = '#7c2d12';
      mctx.beginPath();
      mctx.moveTo(0, 220);
      mctx.lineTo(0, 120);
      mctx.lineTo(70, 72);
      mctx.lineTo(150, 72);
      mctx.lineTo(200, 135);
      mctx.lineTo(290, 88);
      mctx.lineTo(390, 88);
      mctx.lineTo(445, 145);
      mctx.lineTo(512, 120);
      mctx.lineTo(512, 220);
      mctx.closePath();
      mctx.fill();
      mctx.fillStyle = '#b45309';
      mctx.fillRect(0, 185, 512, 35);
    } else {
      mctx.fillStyle = '#1e3a5f';
      mctx.beginPath();
      mctx.moveTo(0, 220);
      mctx.lineTo(90, 62);
      mctx.lineTo(185, 165);
      mctx.lineTo(280, 48);
      mctx.lineTo(390, 160);
      mctx.lineTo(465, 86);
      mctx.lineTo(512, 140);
      mctx.lineTo(512, 220);
      mctx.closePath();
      mctx.fill();
      // Snow caps
      mctx.fillStyle = '#e0f2fe';
      mctx.beginPath();
      mctx.moveTo(90, 62);
      mctx.lineTo(66, 102);
      mctx.lineTo(116, 102);
      mctx.closePath();
      mctx.moveTo(280, 48);
      mctx.lineTo(248, 96);
      mctx.lineTo(312, 96);
      mctx.closePath();
      mctx.fill();
    }

    // 3. Road asphalt texture (256x256 tileable)
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rctx = roadCanvas.getContext('2d')!;
    rctx.fillStyle = theme === 'neon' ? '#0c1222' : theme === 'desert' ? '#29201c' : '#132238';
    rctx.fillRect(0, 0, 256, 256);

    // Subtle asphalt grain + direction chevrons
    rctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 64; i++) {
      rctx.fillRect((i * 37) % 256, (i * 71) % 256, 3, 2);
    }
    rctx.strokeStyle =
      theme === 'neon'
        ? 'rgba(0,240,255,0.09)'
        : theme === 'desert'
          ? 'rgba(251,191,36,0.1)'
          : 'rgba(186,230,253,0.11)';
    rctx.lineWidth = 3;
    rctx.beginPath();
    rctx.moveTo(100, 96);
    rctx.lineTo(132, 128);
    rctx.lineTo(100, 160);
    rctx.stroke();

    return {
      sky: Texture.from(skyCanvas),
      mid: Texture.from(midCanvas),
      road: Texture.from(roadCanvas),
      laneLineColor: theme === 'neon' ? 0x00f0ff : theme === 'desert' ? 0xfbbf24 : 0xbae6fd,
      accentColor: theme === 'neon' ? 0xff2a54 : theme === 'desert' ? 0xf59e0b : 0x38bdf8,
    };
  }

  private applyTheme(theme: ThemeId): void {
    this.currentTheme = theme;
    const tex = this.themeTextures.get(theme);
    if (!tex) return;
    if (this.skyTiling) this.skyTiling.texture = tex.sky;
    if (this.midTiling) this.midTiling.texture = tex.mid;
    if (this.roadTiling) this.roadTiling.texture = tex.road;
    this.drawLaneDividers(Math.max(4, this.latestSnapshot?.cars.length ?? 8));
  }

  // ---- Car Visual Sync & FX Triggers ----

  private syncCarVisuals(slot: CarRenderSlot, car: CarSnapshot, laneCount: number): void {
    slot.root.visible = true;

    const laneH = this.trackHeight / Math.max(1, laneCount);
    slot.root.y = this.trackTopY + car.laneIndex * laneH + laneH * 0.56;

    const scaleBase = Math.min(0.92, (laneH / 112) * 0.84);
    slot.vehicle.scale.set(scaleBase);
    slot.shield.scale.set(scaleBase * 0.92);
    const avSize = Math.round(42 * Math.max(0.76, scaleBase));
    slot.avatar.width = avSize;
    slot.avatar.height = avSize;
    slot.avatar.x = -Math.round(84 * scaleBase);
    slot.label.scale.set(Math.max(0.74, scaleBase * 0.92));
    slot.label.y = -Math.round(28 * scaleBase);

    // Swap vehicle texture for Lv1..Lv5 or Golden Supercar
    if (car.goldenActive) {
      if (!slot.lastGolden) {
        slot.vehicle.texture = this.atlas.vehicles[5]!;
        slot.vehicle.tint = 0xffffff;
        slot.lastGolden = true;
      }
    } else {
      if (slot.lastGolden || slot.lastLevel !== car.level) {
        slot.vehicle.texture = this.atlas.vehicles[Math.min(4, Math.max(0, car.level - 1))]!;
        slot.lastGolden = false;
        slot.lastLevel = car.level;
      }
      const laneHex = LANE_COLORS[car.liveryIndex % LANE_COLORS.length] ?? '#00F0FF';
      slot.vehicle.tint = Number.parseInt(laneHex.slice(1), 16);
    }

    slot.shield.visible = car.shieldActive;
    slot.avatar.texture = this.avatarCache.getTexture(
      car.userId,
      car.initials,
      car.avatarUrl,
      car.liveryIndex,
    );

    const pct = Math.round(car.pos * 100);
    const botTag = car.isBot ? '[BOT] ' : '';
    const lvTag = car.level > 1 ? ` · Lv${car.level}` : '';
    slot.label.text = `${botTag}${car.nickname}${lvTag} (${pct}%)`;

    // Mini lane progress bar under nameplate
    const barW = 112;
    slot.laneProgressBg.clear();
    slot.laneProgressBg.roundRect(-barW / 2, 32, barW, 6, 3).fill({ color: 0x020617, alpha: 0.72 });
    slot.laneProgressFill.clear();
    slot.laneProgressFill
      .roundRect(-barW / 2, 32, Math.max(4, barW * car.pos), 6, 3)
      .fill({ color: car.goldenActive ? 0xffd166 : 0x00f0ff, alpha: 0.95 });
  }

  private triggerFxEvent(fx: FxTriggerEvent, snapshot: RaceSnapshot): void {
    const laneCount = Math.max(1, snapshot.cars.length);
    const laneH = this.trackHeight / laneCount;
    const worldX = this.posToWorldX(fx.pos ?? 0.5);
    const worldY = this.trackTopY + (fx.laneIndex ?? 0) * laneH + laneH * 0.54;

    switch (fx.kind) {
      case 'rocket_hit': {
        this.sound.playImpact();
        this.addShake(8);
        // Spawn flying rocket from actor to target
        const actor = snapshot.cars.find((c) => c.userId === fx.actorUserId);
        const target = snapshot.cars.find((c) => c.userId === fx.targetUserId);
        if (actor && target) {
          this.spawnRocket(
            this.posToWorldX(actor.pos),
            this.trackTopY + actor.laneIndex * laneH + laneH * 0.54,
            this.posToWorldX(target.pos),
            this.trackTopY + target.laneIndex * laneH + laneH * 0.54,
          );
        }
        // Impact explosion sparks
        for (let i = 0; i < 18; i++) {
          const ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
          const spd = 120 + Math.random() * 260;
          this.particles.spawn({
            texture: this.atlas.spark,
            x: worldX,
            y: worldY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.45,
            startScale: 0.55,
            endScale: 0.05,
            tint: i % 2 === 0 ? 0xff2a54 : 0xfacc15,
            additive: true,
          });
        }
        break;
      }
      case 'shield_block': {
        this.sound.playBeep(true);
        for (let i = 0; i < 14; i++) {
          const ang = (Math.PI * 2 * i) / 14;
          this.particles.spawn({
            texture: this.atlas.spark,
            x: worldX,
            y: worldY,
            vx: Math.cos(ang) * 200,
            vy: Math.sin(ang) * 200,
            life: 0.35,
            startScale: 0.48,
            endScale: 0.1,
            tint: 0x38bdf8,
            additive: true,
          });
        }
        break;
      }
      case 'oil_drop':
      case 'oil_hit': {
        this.sound.playImpact();
        for (let i = 0; i < 10; i++) {
          this.particles.spawn({
            texture: this.atlas.smoke,
            x: worldX,
            y: worldY,
            vx: -140 + Math.random() * 200,
            vy: -90 + Math.random() * 180,
            life: 0.55,
            startScale: 0.35,
            endScale: 0.8,
            tint: 0x10b981,
          });
        }
        break;
      }
      case 'lightning_strike': {
        this.sound.playLightning();
        this.addShake(9);
        this.flashAlpha = 0.65;
        this.lightningTimer = 0.38;
        this.drawLightningBolts();
        break;
      }
      case 'golden_activate': {
        this.sound.playFanfare();
        this.goldenZoomTimer = 4.5;
        this.addShake(5);
        for (let i = 0; i < 24; i++) {
          const ang = (Math.PI * 2 * i) / 24;
          const spd = 100 + Math.random() * 280;
          this.particles.spawn({
            texture: this.atlas.spark,
            x: worldX,
            y: worldY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.65,
            startScale: 0.6,
            endScale: 0.08,
            tint: 0xffd166,
            additive: true,
          });
        }
        break;
      }
      case 'coin_rain': {
        this.sound.playFanfare();
        for (let i = 0; i < 28; i++) {
          this.particles.spawn({
            texture: this.atlas.coin,
            x: this.cameraX + Math.random() * this.cfg.width,
            y: this.trackTopY - 60 - Math.random() * 180,
            vx: -40 + Math.random() * 80,
            vy: 220 + Math.random() * 240,
            life: 2.1,
            startScale: 0.45,
            endScale: 0.4,
            tint: 0xffffff,
            rotSpeed: 5,
            gravity: 280,
          });
        }
        break;
      }
      case 'photo_finish': {
        this.spawnFinishConfetti();
        break;
      }
    }
  }

  private spawnFinishConfetti(): void {
    const colors = [0xff2a54, 0x00f0ff, 0xffb703, 0x10b981, 0xf43f5e, 0xffffff];
    const finishWorldX = this.posToWorldX(1);
    for (let i = 0; i < 48; i++) {
      this.particles.spawn({
        texture: this.atlas.confetti,
        x: finishWorldX - 80 + Math.random() * 220,
        y: this.trackTopY + Math.random() * this.trackHeight * 0.5,
        vx: -160 + Math.random() * 320,
        vy: -240 - Math.random() * 180,
        life: 2.2,
        startScale: 0.45,
        endScale: 0.32,
        tint: colors[i % colors.length]!,
        rotSpeed: -8 + Math.random() * 16,
        gravity: 340,
      });
    }
  }

  private spawnRocket(sx: number, sy: number, ex: number, ey: number): void {
    for (const r of this.rockets) {
      if (!r.active) {
        r.active = true;
        r.startX = sx;
        r.startY = sy;
        r.endX = ex;
        r.endY = ey;
        r.t = 0;
        r.sprite.visible = true;
        r.sprite.rotation = Math.atan2(ey - sy, ex - sx);
        return;
      }
    }
  }

  private drawLightningBolts(): void {
    const g = this.lightningGfx;
    g.clear();
    const { width } = this.cfg;
    for (let b = 0; b < 3; b++) {
      let x = width * (0.2 + b * 0.3) + (Math.random() - 0.5) * 90;
      let y = 0;
      g.moveTo(x, y);
      while (y < this.trackTopY + this.trackHeight) {
        y += 55 + Math.random() * 65;
        x += (Math.random() - 0.5) * 70;
        g.lineTo(x, y);
      }
      g.stroke({ width: 5, color: 0xfef08a, alpha: 0.95 });
    }
  }

  private addShake(amount: number): void {
    this.shakeIntensity = Math.min(10, Math.max(this.shakeIntensity, amount));
  }

  // ---- 60 FPS Render Loop (Zero Allocations) ----

  private onFrame(deltaMs: number): void {
    const clampedMs = Math.min(60, Math.max(1, deltaMs));
    const dtSec = clampedMs / 1000;
    this.elapsedSec += dtSec;

    this.updateAdaptiveQuality(clampedMs);

    const snap = this.latestSnapshot;
    if (!snap) return;

    // Interpolation factor between 20Hz server ticks
    const sinceSnapMs = performance.now() - this.snapshotReceivedAt;
    const interpAlpha = Math.min(1.15, Math.max(0, sinceSnapMs / SERVER_TICK_MS));

    let leaderPos = 0;
    let anyHighBoost = false;
    let anyGolden = false;

    const count = Math.min(snap.cars.length, MAX_CAR_SLOTS);
    for (let i = 0; i < count; i++) {
      const slot = this.carSlots[i]!;
      const car = snap.cars[i]!;

      slot.displayPos = slot.prevPos + (slot.currPos - slot.prevPos) * Math.min(1, interpAlpha);
      if (snap.phase === 'RACING' && !car.finished && interpAlpha > 1) {
        // Gentle bounded dead-reckoning for micro-jitter
        slot.displayPos = Math.min(1, slot.displayPos + car.speed * ((interpAlpha - 1) * (SERVER_TICK_MS / 1000)));
      }

      if (slot.displayPos > leaderPos) leaderPos = slot.displayPos;

      const wx = this.posToWorldX(slot.displayPos);
      slot.root.x = wx;

      // Subtle engine vibration during racing
      if (snap.phase === 'RACING' && !car.finished) {
        slot.vehicle.y = Math.sin(this.elapsedSec * 28 + i * 1.7) * 1.6;
      } else {
        slot.vehicle.y = 0;
      }

      // Shield pulse
      if (car.shieldActive) {
        slot.shield.scale.set(1.12 + Math.sin(this.elapsedSec * 8 + i) * 0.06);
      }

      // Active boost aura & pooled exhaust particles
      const hasNitro = car.effects.some((e) => e.type === 'nitro_mini');
      const hasTurbo = car.effects.some((e) => e.type === 'turbo');
      const hasMega = car.effects.some((e) => e.type === 'mega_nitro');
      const isSlowed = car.effects.some(
        (e) => e.type === 'rocket_slow' || e.type === 'oil_slow' || e.type === 'lightning_slow',
      );

      if (car.goldenActive) {
        anyGolden = true;
        anyHighBoost = true;
      } else if (hasTurbo || hasMega) {
        anyHighBoost = true;
      }

      const showGlow = this.qualityTier !== 'low';
      if (showGlow && (car.goldenActive || hasMega || hasTurbo || hasNitro)) {
        slot.glow.alpha = 0.55 + Math.sin(this.elapsedSec * 14 + i) * 0.12;
        slot.glow.tint = car.goldenActive
          ? 0xffd166
          : hasMega
            ? 0x10b981
            : hasTurbo
              ? 0xff6b2b
              : 0x00f0ff;
        slot.glow.scale.set(car.goldenActive ? 1.55 : 1.15);
      } else {
        slot.glow.alpha = 0;
      }

      // Spawn pooled exhaust particles during racing
      if (snap.phase === 'RACING' && !car.finished) {
        const exhaustX = wx - 56;
        const exhaustY = slot.root.y;

        if (car.goldenActive || hasMega || hasTurbo || hasNitro) {
          this.particles.spawn({
            texture: this.atlas.flame,
            x: exhaustX,
            y: exhaustY + (Math.random() - 0.5) * 12,
            vx: -260 - Math.random() * 140,
            vy: (Math.random() - 0.5) * 40,
            life: 0.24,
            startScale: car.goldenActive || hasMega ? 0.62 : 0.44,
            endScale: 0.08,
            tint: car.goldenActive
              ? 0xffd166
              : hasMega
                ? 0x10b981
                : hasTurbo
                  ? 0xff6b2b
                  : 0x00f0ff,
            additive: true,
          });
          if (hasTurbo || car.goldenActive) {
            this.particles.spawn({
              texture: this.atlas.spark,
              x: exhaustX - 6,
              y: exhaustY + (Math.random() - 0.5) * 16,
              vx: -320 - Math.random() * 180,
              vy: (Math.random() - 0.5) * 110,
              life: 0.28,
              startScale: 0.36,
              endScale: 0.04,
              tint: 0xfef08a,
              additive: true,
            });
          }
        } else if (isSlowed && Math.random() < 0.35) {
          this.particles.spawn({
            texture: this.atlas.smoke,
            x: exhaustX,
            y: exhaustY,
            vx: -90,
            vy: -30 + Math.random() * 60,
            life: 0.45,
            startScale: 0.3,
            endScale: 0.72,
            tint: 0x94a3b8,
            alpha: 0.6,
          });
        }
      }
    }

    // Update oil slick sprites from snapshot
    const hazardCount = Math.min(snap.hazards.length, MAX_OIL_SLOTS);
    const laneH = this.trackHeight / Math.max(1, count);
    for (let i = 0; i < MAX_OIL_SLOTS; i++) {
      const sp = this.oilSprites[i]!;
      if (i < hazardCount) {
        const h = snap.hazards[i]!;
        sp.visible = true;
        sp.x = this.posToWorldX(h.pos);
        sp.y = this.trackTopY + h.laneIndex * laneH + laneH * 0.54;
        sp.scale.set(0.85);
      } else {
        sp.visible = false;
      }
    }

    // Update flying rockets
    for (const r of this.rockets) {
      if (!r.active) continue;
      r.t += dtSec * 3.4;
      if (r.t >= 1) {
        r.active = false;
        r.sprite.visible = false;
        continue;
      }
      r.sprite.x = r.startX + (r.endX - r.startX) * r.t;
      r.sprite.y = r.startY + (r.endY - r.startY) * r.t;
    }

    // Smooth leader-following camera
    const leadAnchorX = this.cfg.width * (this.cfg.layout === 'portrait' ? 0.64 : 0.68);
    const desiredCameraX = Math.max(0, this.posToWorldX(leaderPos) - leadAnchorX);
    this.cameraX += (desiredCameraX - this.cameraX) * Math.min(1, dtSec * 7.5);

    // Golden Supercar cinematic zoom
    if (this.goldenZoomTimer > 0) {
      this.goldenZoomTimer -= dtSec;
    }
    const targetZoom = anyGolden || this.goldenZoomTimer > 0 ? 1.06 : 1.0;
    this.cameraZoom += (targetZoom - this.cameraZoom) * Math.min(1, dtSec * 4.5);

    // Bounded screen shake decay
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.1) {
      shakeX = (Math.random() * 2 - 1) * this.shakeIntensity;
      shakeY = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.06, dtSec);
    } else {
      this.shakeIntensity = 0;
    }

    // Apply camera & parallax scroll
    this.worldLayer.x = -this.cameraX + shakeX;
    this.worldLayer.y = shakeY;
    this.stageRoot.scale.set(this.cameraZoom);
    this.stageRoot.x = (this.cfg.width * (1 - this.cameraZoom)) * 0.5;
    this.stageRoot.y = (this.cfg.height * (1 - this.cameraZoom)) * 0.5;

    this.skyTiling.tilePosition.x = -this.cameraX * 0.08;
    this.midTiling.tilePosition.x = -this.cameraX * 0.28;
    this.roadTiling.tilePosition.x = -this.cameraX;

    // Speed lines during turbo / mega / golden boosts (auto-disabled in LOW adaptive quality)
    const showSpeedLines = this.qualityTier === 'high' && snap.phase === 'RACING' && anyHighBoost;
    for (const line of this.speedLines) {
      line.graphic.visible = showSpeedLines;
      if (showSpeedLines) {
        line.x -= line.speed * dtSec;
        if (line.x + line.len < 0) {
          line.x = this.cfg.width + Math.random() * 140;
          line.y = this.trackTopY + Math.random() * this.trackHeight;
        }
        line.graphic.x = line.x;
        line.graphic.y = line.y;
      }
    }

    // Lightning flash & bolt decay
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtSec * 2.2);
      this.flashRect.alpha = this.flashAlpha;
    }
    if (this.lightningTimer > 0) {
      this.lightningTimer -= dtSec;
      this.lightningGfx.alpha = Math.max(0, this.lightningTimer / 0.38);
      if (this.lightningTimer <= 0) {
        this.lightningGfx.clear();
      }
    }

    this.particles.update(dtSec);
  }

  private updateAdaptiveQuality(frameMs: number): void {
    this.avgFrameMs = this.avgFrameMs * 0.92 + frameMs * 0.08;

    if (frameMs > 20) {
      this.slowFrameStreak++;
      this.fastFrameStreak = 0;
      if (this.slowFrameStreak >= 30) {
        this.slowFrameStreak = 0;
        if (this.qualityTier === 'high') {
          this.qualityTier = 'medium';
          this.particles.setQualityScale(0.45);
        } else if (this.qualityTier === 'medium') {
          this.qualityTier = 'low';
          this.particles.setQualityScale(0.2);
          if (this.app.renderer.resolution > 1.5) {
            this.app.renderer.resolution = 1.5;
          }
        }
      }
    } else if (frameMs < 14) {
      this.fastFrameStreak++;
      this.slowFrameStreak = 0;
      if (this.fastFrameStreak >= 180) {
        this.fastFrameStreak = 0;
        if (this.qualityTier === 'low') {
          this.qualityTier = 'medium';
          this.particles.setQualityScale(0.5);
        } else if (this.qualityTier === 'medium') {
          this.qualityTier = 'high';
          this.particles.setQualityScale(1.0);
        }
      }
    }
  }

  private posToWorldX(pos: number): number {
    return 180 + pos * WORLD_TRACK_LENGTH;
  }
}

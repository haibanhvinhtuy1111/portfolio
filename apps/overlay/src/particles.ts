import { Container, Sprite, type Texture } from 'pixi.js';

interface PooledParticle {
  sprite: Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  rotSpeed: number;
  gravity: number;
}

export interface ParticleSpawnParams {
  texture: Texture;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  startScale: number;
  endScale: number;
  tint: number;
  alpha?: number;
  rotSpeed?: number;
  gravity?: number;
  additive?: boolean;
}

/**
 * Zero-allocation pre-allocated PixiJS particle object pool.
 * Never instantiates sprites or particle objects inside the 60fps render loop.
 */
export class ParticlePool {
  readonly container = new Container();
  private readonly pool: PooledParticle[] = [];
  private cursor = 0;
  private qualityScale = 1;

  constructor(capacity: number, defaultTexture: Texture) {
    for (let i = 0; i < capacity; i++) {
      const sprite = new Sprite(defaultTexture);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      this.container.addChild(sprite);
      this.pool.push({
        sprite,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        life: 1,
        startScale: 1,
        endScale: 0,
        startAlpha: 1,
        rotSpeed: 0,
        gravity: 0,
      });
    }
  }

  setQualityScale(scale: number): void {
    this.qualityScale = Math.max(0.15, Math.min(1, scale));
  }

  spawn(params: ParticleSpawnParams): void {
    // Adaptive quality throttle skips excess spawns cleanly
    if (this.qualityScale < 0.99 && Math.random() > this.qualityScale) {
      return;
    }

    const len = this.pool.length;
    let slot: PooledParticle | null = null;
    for (let i = 0; i < len; i++) {
      const idx = (this.cursor + i) % len;
      const cand = this.pool[idx]!;
      if (!cand.active) {
        slot = cand;
        this.cursor = (idx + 1) % len;
        break;
      }
    }

    if (!slot) {
      // Recycle oldest slot at cursor without allocating
      slot = this.pool[this.cursor]!;
      this.cursor = (this.cursor + 1) % len;
    }

    slot.active = true;
    slot.x = params.x;
    slot.y = params.y;
    slot.vx = params.vx;
    slot.vy = params.vy;
    slot.age = 0;
    slot.life = Math.max(0.05, params.life);
    slot.startScale = params.startScale;
    slot.endScale = params.endScale;
    slot.startAlpha = params.alpha ?? 1;
    slot.rotSpeed = params.rotSpeed ?? 0;
    slot.gravity = params.gravity ?? 0;

    const sp = slot.sprite;
    sp.texture = params.texture;
    sp.tint = params.tint;
    sp.alpha = slot.startAlpha;
    sp.scale.set(slot.startScale);
    sp.position.set(slot.x, slot.y);
    sp.rotation = Math.atan2(params.vy, params.vx);
    sp.blendMode = params.additive ? 'add' : 'normal';
    sp.visible = true;
  }

  update(dtSec: number): void {
    const len = this.pool.length;
    for (let i = 0; i < len; i++) {
      const p = this.pool[i]!;
      if (!p.active) continue;

      p.age += dtSec;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }

      const t = p.age / p.life;
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;

      const sp = p.sprite;
      sp.position.set(p.x, p.y);
      sp.alpha = p.startAlpha * (1 - t);
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      sp.scale.set(sc);
      if (p.rotSpeed !== 0) {
        sp.rotation += p.rotSpeed * dtSec;
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]!;
      p.active = false;
      p.sprite.visible = false;
    }
  }
}

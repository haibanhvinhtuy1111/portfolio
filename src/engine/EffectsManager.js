/**
 * EffectsManager — Object-pooled 3D particles (InstancedMesh), tracer beams,
 * multi-stage shockwave explosions, zone weather particles, and 3D->2D floating damage numbers.
 * Zero per-frame object allocations in render loop for stable 60 FPS.
 */

import * as THREE from 'three';

const _dummy = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

export class EffectsManager {
  constructor(scene, camera, floatLayerEl, maxParticles = 240) {
    this.scene = scene;
    this.camera = camera;
    this.floatLayerEl = floatLayerEl;
    this.maxParticles = maxParticles;

    this.particles = [];
    this.tracers = [];
    this.shockwaves = [];
    this.weatherMesh = null;
    this.weatherSpeeds = null;
    this.weatherBounds = 45;
    this.weatherType = 'sparks';

    this._initParticlePool(maxParticles);
    this._initTracerPool(28);
    this._initShockwavePool(12);
  }

  _initParticlePool(count) {
    const geo = new THREE.DodecahedronGeometry(0.09, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, count);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1,
        gravity: 9.8,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _tmpColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  _initTracerPool(count) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5, 1, true);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x2ee6d6,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, life: 0, maxLife: 0.08 });
    }
  }

  _initShockwavePool(count) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.RingGeometry(0.4, 0.65, 24);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff6b35,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, life: 0, maxLife: 0.45, maxScale: 8 });
    }
  }

  setWeather(weatherType, count = 220, bounds = 46) {
    if (this.weatherMesh) {
      this.scene.remove(this.weatherMesh);
      this.weatherMesh.geometry.dispose();
      this.weatherMesh.material.dispose();
      this.weatherMesh = null;
    }
    this.weatherType = weatherType;
    this.weatherBounds = bounds;
    if (count <= 0) return;

    const positions = new Float32Array(count * 3);
    this.weatherSpeeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * bounds * 2;
      positions[i * 3 + 1] = Math.random() * 14 + 0.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * bounds * 2;
      this.weatherSpeeds[i] = 0.7 + Math.random() * 0.8;
    }

    const colorMap = {
      rain: 0x7dd3fc,
      snow: 0xe0f2fe,
      ash: 0xff8a4c,
      spores: 0x34d399,
      sparks: 0xfbbf24,
      quantum: 0x2ee6d6,
    };

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorMap[weatherType] || 0x2ee6d6,
      size: weatherType === 'rain' ? 0.14 : 0.22,
      transparent: true,
      opacity: weatherType === 'rain' ? 0.55 : 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.weatherMesh = new THREE.Points(geo, mat);
    this.scene.add(this.weatherMesh);
  }

  spawnBurst(origin, colorHex = 0xffb86c, count = 12, speed = 7, scale = 1.0, gravity = 11) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.copy(origin);
      p.vel.set(
        (Math.random() - 0.5) * speed * 2,
        Math.random() * speed * 1.2 + 1.2,
        (Math.random() - 0.5) * speed * 2,
      );
      p.maxLife = 0.28 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.scale = scale * (0.65 + Math.random() * 0.85);
      p.gravity = gravity;
      this.particleMesh.setColorAt(i, _tmpColor.setHex(colorHex));
      spawned++;
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  spawnExplosion(origin, radius = 6, colorHex = 0xff6b35) {
    this.spawnBurst(origin, colorHex, 28, radius * 2.1, 2.2, 6);
    this.spawnBurst(origin, 0xfef08a, 14, radius * 1.5, 1.5, 2);

    const sw = this.shockwaves.find((s) => s.life <= 0);
    if (sw) {
      sw.life = 0.45;
      sw.maxLife = 0.45;
      sw.maxScale = radius * 1.4;
      sw.mesh.position.set(origin.x, Math.max(0.15, origin.y * 0.3), origin.z);
      sw.mesh.material.color.setHex(colorHex);
      sw.mesh.material.opacity = 0.9;
      sw.mesh.scale.set(0.2, 0.2, 0.2);
      sw.mesh.visible = true;
    }
  }

  spawnTracer(start, end, colorHex = 0xffd27a, thickness = 1.0, duration = 0.085) {
    const t = this.tracers.find((tr) => tr.life <= 0);
    if (!t) return;
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;

    t.life = duration;
    t.maxLife = duration;
    t.mesh.position.copy(start).add(end).multiplyScalar(0.5);
    t.mesh.lookAt(end);
    t.mesh.scale.set(thickness, thickness, dist);
    t.mesh.material.color.setHex(colorHex);
    t.mesh.material.opacity = 0.92;
    t.mesh.visible = true;
  }

  spawnDamageNumber(worldPos, amount, { isHeadshot = false, isCrit = false } = {}) {
    if (!this.floatLayerEl) return;
    _projVec.copy(worldPos);
    _projVec.y += 0.35;
    _projVec.project(this.camera);
    if (_projVec.z > 1) return;

    const x = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = `dmg-num${isHeadshot ? ' dmg-num--headshot' : isCrit ? ' dmg-num--crit' : ''}`;
    el.textContent = isHeadshot ? `${amount} HEADSHOT` : isCrit ? `${amount}!` : `${amount}`;
    el.style.left = `${x + (Math.random() - 0.5) * 26}px`;
    el.style.top = `${y}px`;
    this.floatLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 680);
  }

  update(dt, playerPos) {
    // 1. Update pooled particles
    let dirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y *= -0.35;
      }
      const ratio = p.life / p.maxLife;
      const sc = p.scale * ratio;
      _dummy.position.copy(p.pos);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update tracer beams
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.mesh.visible = false;
      } else {
        t.mesh.material.opacity = (t.life / t.maxLife) * 0.9;
      }
    }

    // 3. Update shockwave rings
    for (const sw of this.shockwaves) {
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
      } else {
        const prog = 1 - sw.life / sw.maxLife;
        const sc = 0.3 + prog * sw.maxScale;
        sw.mesh.scale.set(sc, sc, sc);
        sw.mesh.material.opacity = (1 - prog) * 0.85;
      }
    }

    // 4. Update zone weather particles
    if (this.weatherMesh && this.weatherSpeeds) {
      const attr = this.weatherMesh.geometry.attributes.position;
      const arr = attr.array;
      const b = this.weatherBounds;
      const fallSpeed =
        this.weatherType === 'rain' ? 18 : this.weatherType === 'snow' ? 3.2 : this.weatherType === 'spores' ? -0.9 : 1.4;
      for (let i = 0; i < this.weatherSpeeds.length; i++) {
        const idx = i * 3;
        arr[idx + 1] -= fallSpeed * this.weatherSpeeds[i] * dt;
        if (this.weatherType === 'spores' || this.weatherType === 'quantum') {
          arr[idx] += Math.sin(arr[idx + 1] + i) * 0.6 * dt;
        }
        if (arr[idx + 1] < 0.2) {
          arr[idx + 1] = 14.5;
          arr[idx] = (playerPos?.x || 0) + (Math.random() - 0.5) * b * 1.4;
          arr[idx + 2] = (playerPos?.z || 0) + (Math.random() - 0.5) * b * 1.4;
        } else if (arr[idx + 1] > 15.0) {
          arr[idx + 1] = 0.4;
        }
      }
      attr.needsUpdate = true;
    }
  }

  clearAll() {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    for (const t of this.tracers) {
      t.life = 0;
      t.mesh.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.life = 0;
      sw.mesh.visible = false;
    }
  }
}

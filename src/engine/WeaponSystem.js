/**
 * WeaponSystem — Manages 3-slot weapon loadout, procedural 3D first-person weapon viewmodels,
 * hitscan & pooled 3D projectiles (rockets, grenades, plasma, arc lightning, cryo, gravity, ETERNITY),
 * headshot/weakpoint/crit damage calculation, recoil animation, ADS zoom, and reload cycles.
 */

import * as THREE from 'three';
import { getEffectiveWeaponStats } from '../data/weapons.js';
import { buildWeaponViewModel } from './ProceduralAssets.js';

const _raycaster = new THREE.Raycaster();
const _aimDir = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _endPoint = new THREE.Vector3();

export class WeaponSystem {
  constructor(scene, camera, playerController, inventorySystem, characterSystem, audioManager, effectsManager) {
    this.scene = scene;
    this.camera = camera;
    this.player = playerController;
    this.inventory = inventorySystem;
    this.characterSystem = characterSystem;
    this.audio = audioManager;
    this.effects = effectsManager;

    this.viewmodelAnchor = new THREE.Group();
    this.camera.add(this.viewmodelAnchor);

    this.activeSlot = 0;
    this.slotStates = []; // [{ weaponId, mag, reserve, stats }]
    this.activeModel = null;
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadProgress = 0;
    this.reloadDuration = 1.5;
    this.kickZ = 0;
    this.flashTimer = 0;
    this.swayTime = 0;

    // Pooled 3D projectiles (rockets, grenades, plasma orbs, player-thrown frag grenades)
    this.projectiles = [];
    this._initProjectilePool(24);
  }

  _initProjectilePool(count) {
    const geo = new THREE.SphereGeometry(0.16, 8, 8);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff6b35 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false,
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 100,
        splashRadius: 6,
        color: 0xff6b35,
        gravity: 0,
        emp: false,
        gravityPull: false,
        fromEnemy: false,
      });
    }
  }

  initLoadoutForMission() {
    const loadout = this.inventory.state.loadout;
    const mods = this.characterSystem.getTotalStats();
    this.slotStates = loadout.map((weaponId) => {
      const lvl = this.inventory.getWeaponLevel(weaponId);
      const stats = getEffectiveWeaponStats(weaponId, lvl, mods);
      return {
        weaponId,
        stats,
        mag: stats.magSize,
        reserve: stats.reserveMax,
      };
    });
    this.activeSlot = 0;
    this.reloading = false;
    this.fireCooldown = 0;
    this._mountActiveViewModel();
  }

  getActiveSlotState() {
    return this.slotStates[this.activeSlot] || this.slotStates[0];
  }

  refillAllAmmo() {
    const mods = this.characterSystem.getTotalStats();
    for (const s of this.slotStates) {
      const lvl = this.inventory.getWeaponLevel(s.weaponId);
      s.stats = getEffectiveWeaponStats(s.weaponId, lvl, mods);
      s.mag = s.stats.magSize;
      s.reserve = s.stats.reserveMax;
    }
  }

  switchSlot(target) {
    if (this.slotStates.length === 0) return;
    let next = this.activeSlot;
    if (target === 'next') next = (this.activeSlot + 1) % this.slotStates.length;
    else if (target === 'prev') next = (this.activeSlot + this.slotStates.length - 1) % this.slotStates.length;
    else next = Math.max(0, Math.min(this.slotStates.length - 1, target));

    if (next === this.activeSlot) return;
    this.activeSlot = next;
    this.reloading = false;
    this.reloadProgress = 0;
    this.audio.playUiClick(520);
    this._mountActiveViewModel();
  }

  _mountActiveViewModel() {
    while (this.viewmodelAnchor.children.length > 0) {
      this.viewmodelAnchor.remove(this.viewmodelAnchor.children[0]);
    }
    const slot = this.getActiveSlotState();
    if (!slot) return;
    this.activeModel = buildWeaponViewModel(slot.stats);
    this.viewmodelAnchor.add(this.activeModel);
    this.viewmodelAnchor.position.set(0.24, -0.22, -0.35);
  }

  startReload() {
    const slot = this.getActiveSlotState();
    if (!slot || this.reloading) return;
    if (slot.mag >= slot.stats.magSize || slot.reserve <= 0) return;

    const mods = this.characterSystem.getTotalStats();
    const lvl = this.inventory.getWeaponLevel(slot.weaponId);
    slot.stats = getEffectiveWeaponStats(slot.weaponId, lvl, mods);

    this.reloading = true;
    this.reloadDuration = slot.stats.reloadTime;
    this.reloadProgress = 0;
    this.audio.playReload();
  }

  /**
   * Throw a tactical frag grenade (G key) using pooled 3D parabolic projectile.
   */
  throwGrenade() {
    if (this.inventory.getItemCount('grenade') <= 0) return false;
    this.inventory.removeItem('grenade', 1);
    const stats = this.characterSystem.getTotalStats();

    this.camera.getWorldDirection(_aimDir);
    const start = this.camera.position.clone().addScaledVector(_aimDir, 0.9);
    const vel = _aimDir.clone().multiplyScalar(22);
    vel.y += 4.5;

    this._spawnProjectile({
      pos: start,
      vel,
      damage: Math.round(155 * stats.damageMult),
      splashRadius: 7.5 * stats.explosionRadiusMult,
      color: 0xff6b35,
      gravity: 19,
      emp: stats.grenadeEmp,
      fromEnemy: false,
    });
    this.audio.playWeaponFire('grenade_thump');
    return true;
  }

  /**
   * Spawn an enemy projectile (used by EnemyAI & BossController missile salvos).
   */
  spawnEnemyProjectile(origin, velocity, damage, color = 0xff3b5c, splashRadius = 0) {
    this._spawnProjectile({
      pos: origin,
      vel: velocity,
      damage,
      splashRadius,
      color,
      gravity: 0,
      emp: false,
      fromEnemy: true,
    });
  }

  _spawnProjectile(cfg) {
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    p.active = true;
    p.pos.copy(cfg.pos);
    p.vel.copy(cfg.vel);
    p.life = 4.2;
    p.damage = cfg.damage;
    p.splashRadius = cfg.splashRadius || 0;
    p.color = cfg.color || 0xff6b35;
    p.gravity = cfg.gravity || 0;
    p.emp = Boolean(cfg.emp);
    p.gravityPull = Boolean(cfg.gravityPull);
    p.fromEnemy = Boolean(cfg.fromEnemy);
    p.mesh.position.copy(p.pos);
    p.mesh.material.color.setHex(p.color);
    p.mesh.scale.setScalar(p.splashRadius > 0 ? 1.35 : 0.85);
    p.mesh.visible = true;
  }

  /**
   * Fire active weapon against enemies, boss, and level geometry.
   */
  tryFire(combatTargets, levelMeshes, onHitCallback) {
    const slot = this.getActiveSlotState();
    if (!slot || this.reloading || this.fireCooldown > 0) return false;
    if (slot.mag <= 0) {
      this.startReload();
      return false;
    }

    const charStats = this.characterSystem.getTotalStats();
    const lvl = this.inventory.getWeaponLevel(slot.weaponId);
    const w = getEffectiveWeaponStats(slot.weaponId, lvl, charStats);
    slot.stats = w;

    if (!charStats.infiniteAmmo) {
      slot.mag = Math.max(0, slot.mag - 1);
    }

    this.fireCooldown = 1 / w.fireRate;
    this.kickZ = Math.min(0.11, this.kickZ + 0.045 + w.recoil * 0.6);
    this.flashTimer = 0.055;
    this.player.addRecoil(w.recoil * (this.player.isAds ? 0.6 : 1), w.recoil * 0.38);
    this.audio.playWeaponFire(w.soundProfile);

    // Muzzle world position for tracers
    if (this.activeModel) {
      _muzzleWorld.copy(this.activeModel.userData.muzzleOffset || new THREE.Vector3(0, 0, -0.7));
      this.activeModel.localToWorld(_muzzleWorld);
    } else {
      _muzzleWorld.copy(this.camera.position);
    }

    // Physical projectile weapons (Rocket Launcher, Grenade Launcher, Gravity Gun)
    if (w.projectileType === 'rocket' || w.projectileType === 'grenade' || w.projectileType === 'gravity') {
      this.camera.getWorldDirection(_aimDir);
      const speed = w.projectileType === 'grenade' ? 28 : 44;
      const vel = _aimDir.clone().multiplyScalar(speed);
      if (w.projectileType === 'grenade') vel.y += 4.2;

      this._spawnProjectile({
        pos: _muzzleWorld.clone(),
        vel,
        damage: w.damage,
        splashRadius: (w.splashRadius || 6) * charStats.explosionRadiusMult,
        color: w.bulletColor,
        gravity: w.projectileType === 'grenade' ? 18 : 0,
        gravityPull: Boolean(w.gravityPull),
        emp: false,
        fromEnemy: false,
      });
      if (slot.mag === 0 && slot.reserve > 0) this.startReload();
      return true;
    }

    // Hitscan / Pellet / Rail / Arc / Laser / Eternity beams
    const pellets = w.pellets || 1;
    const spreadBase = (1 - w.accuracy) * (this.player.isAds ? 0.35 : 1.0);
    const meshesToHit = [...combatTargets, ...levelMeshes];

    for (let p = 0; p < pellets; p++) {
      this.camera.getWorldDirection(_aimDir);
      if (spreadBase > 0.001) {
        _aimDir.x += (Math.random() - 0.5) * spreadBase * 1.6;
        _aimDir.y += (Math.random() - 0.5) * spreadBase * 1.6;
        _aimDir.z += (Math.random() - 0.5) * spreadBase * 1.6;
        _aimDir.normalize();
      }

      _raycaster.set(this.camera.position, _aimDir);
      _raycaster.far = w.range;
      const hits = _raycaster.intersectObjects(meshesToHit, true);

      let endHitPoint = _endPoint.copy(this.camera.position).addScaledVector(_aimDir, w.range);
      const hitEntityIds = new Set();

      for (const hit of hits) {
        // Ignore shields unless blocked
        const entity = this._findEntityOwner(hit.object);
        if (!entity) {
          // Hit world geometry -> spark impact & stop ray
          endHitPoint = hit.point;
          this.effects.spawnBurst(hit.point, w.bulletColor, 6, 4.5, 0.7);
          break;
        }

        if (hitEntityIds.has(entity.uid)) continue;
        hitEntityIds.add(entity.uid);
        endHitPoint = hit.point;

        const zone = hit.object.userData.hitZone || 'body';
        const isHeadshot = zone === 'head' || zone === 'weakpoint';
        let dmg = w.damage;

        // Character & skill bonuses (Dr. Morgan energy boost, Ghost cloak first shot, Boss damage)
        if (this.characterSystem.getActiveCharacter().id === 'morgan' && w.category === 'energy') {
          dmg *= 1.3;
        }
        if (charStats.isCloaked) {
          dmg *= 2.2;
          this.characterSystem.activeSkillTimer = 0; // Break cloak on ambush strike
        }
        if (entity.isBoss) dmg *= charStats.bossDamageMult;
        if (entity.isMechanical) dmg *= charStats.mechDamageMult;

        if (isHeadshot) {
          dmg *= (entity.weakpointMult || 2.0) + charStats.headshotMult;
        }
        const isCrit = Math.random() < charStats.critChance + (w.critBonus || 0);
        if (isCrit) dmg *= 1.45;

        const finalDamage = Math.round(dmg);
        onHitCallback({
          entity,
          damage: finalDamage,
          point: hit.point,
          isHeadshot,
          isCrit,
          weapon: w,
        });

        this.effects.spawnBurst(hit.point, isHeadshot ? 0xfacc15 : w.bulletColor, isHeadshot ? 12 : 7, 5.5, 0.9);
        if (w.splashRadius) {
          this.effects.spawnExplosion(hit.point, w.splashRadius * 0.7, w.bulletColor);
        }

        if (!w.pierce) break;
      }

      const thickness = w.projectileType === 'rail' || w.projectileType === 'eternity' ? 2.4 : w.projectileType === 'laser' ? 1.8 : 0.9;
      this.effects.spawnTracer(_muzzleWorld, endHitPoint, w.bulletColor, thickness, w.projectileType === 'rail' ? 0.16 : 0.075);
    }

    if (slot.mag === 0 && slot.reserve > 0) {
      this.startReload();
    }
    return true;
  }

  _findEntityOwner(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.entity) return cur.userData.entity;
      cur = cur.parent;
    }
    return null;
  }

  update(dt, combatEntities, levelManager, onSplashDamage, onPlayerHit) {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Reload timer
    if (this.reloading) {
      this.reloadProgress += dt / this.reloadDuration;
      if (this.reloadProgress >= 1) {
        const slot = this.getActiveSlotState();
        if (slot) {
          const needed = slot.stats.magSize - slot.mag;
          const transfer = Math.min(needed, slot.reserve);
          slot.mag += transfer;
          slot.reserve -= transfer;
        }
        this.reloading = false;
        this.reloadProgress = 0;
      }
    }

    // Smooth ADS FOV & Viewmodel positioning
    const slot = this.getActiveSlotState();
    const baseFov = this.inventory.saveManager.data.settings.fov || 75;
    const targetFov = this.player.isAds && slot ? slot.stats.adsFov || 50 : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }

    this.kickZ = Math.max(0, this.kickZ - dt * 0.72);
    this.swayTime += dt * (this.player.isSprinting ? 10 : 3.2);

    const targetX = this.player.isAds ? 0.0 : 0.24 + Math.sin(this.swayTime) * 0.006;
    const targetY = this.reloading
      ? -0.34
      : this.player.isAds
        ? -0.135
        : -0.22 + Math.abs(Math.cos(this.swayTime)) * 0.008;
    const targetZ = (this.player.isAds ? -0.28 : -0.35) + this.kickZ;

    this.viewmodelAnchor.position.x += (targetX - this.viewmodelAnchor.position.x) * Math.min(1, dt * 16);
    this.viewmodelAnchor.position.y += (targetY - this.viewmodelAnchor.position.y) * Math.min(1, dt * 16);
    this.viewmodelAnchor.position.z += (targetZ - this.viewmodelAnchor.position.z) * Math.min(1, dt * 22);
    this.viewmodelAnchor.rotation.x = this.reloading ? -0.45 : this.kickZ * 1.4;

    if (this.activeModel) {
      const flash = this.activeModel.getObjectByName('muzzleFlash');
      if (flash) {
        if (this.flashTimer > 0) {
          this.flashTimer -= dt;
          flash.material.opacity = 0.95;
          flash.rotation.z = Math.random() * Math.PI * 2;
        } else {
          flash.material.opacity = 0;
        }
      }
      const rotary = this.activeModel.getObjectByName('rotaryBarrels');
      if (rotary && (this.player.mouseDownLeft || this.kickZ > 0.01)) {
        rotary.rotation.z += dt * 28;
      }
      const core = this.activeModel.getObjectByName('energyCore');
      if (core) core.rotation.y += dt * 3;
    }

    // Update pooled 3D projectiles
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this._detonateProjectile(p, combatEntities, onSplashDamage);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      // Floor / arena wall impact
      let hit = p.pos.y <= 0.15 || Math.abs(p.pos.x) > levelManager.arenaHalfSize - 1.2 || Math.abs(p.pos.z) > levelManager.arenaHalfSize - 1.2;

      if (!hit && p.fromEnemy) {
        if (p.pos.distanceTo(this.player.position) < 1.15) {
          onPlayerHit(p.damage, p.emp);
          hit = true;
        }
      } else if (!hit && !p.fromEnemy) {
        for (const ent of combatEntities) {
          if (!ent.alive) continue;
          const hitRadius = ent.isBoss ? 2.4 : 1.1;
          const dx = p.pos.x - ent.position.x;
          const dz = p.pos.z - ent.position.z;
          const dy = p.pos.y - (ent.position.y + (ent.isBoss ? 2.0 : 1.1));
          if (dx * dx + dy * dy + dz * dz < hitRadius * hitRadius) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this._detonateProjectile(p, combatEntities, onSplashDamage);
      }
    }
  }

  _detonateProjectile(p, combatEntities, onSplashDamage) {
    p.active = false;
    p.mesh.visible = false;
    if (p.splashRadius > 0) {
      this.effects.spawnExplosion(p.pos, p.splashRadius, p.color);
      this.audio.playExplosion();
      this.player.addCameraShake(0.12);
      if (!p.fromEnemy) {
        onSplashDamage(p.pos, p.splashRadius, p.damage, { emp: p.emp, gravityPull: p.gravityPull });
      } else if (p.pos.distanceTo(this.player.position) < p.splashRadius) {
        this.player.takeDamage(p.damage, p.emp);
      }
    } else {
      this.effects.spawnBurst(p.pos, p.color, 6, 4, 0.7);
    }
  }

  clearProjectiles() {
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }
}

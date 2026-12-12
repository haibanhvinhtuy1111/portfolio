/**
 * BossController — Multi-Phase Chapter Boss Encounter System for all 10 major bosses.
 * Handles Phase 1/2/3 transitions (100% -> 66% -> 33%), telegraphed special skills
 * (laser sweep, missile barrage, shockwave slam, EMP pulse, Fresnel shield phase, minion summons),
 * weakpoint multipliers, boss music, and slow-motion kill cinematics.
 */

import * as THREE from 'three';
import { BOSS_MAP } from '../data/bosses.js';
import { buildCombatantMesh } from './ProceduralAssets.js';

const _toPlayer = new THREE.Vector3();
const _shotOrigin = new THREE.Vector3();
const _shotVel = new THREE.Vector3();

export class BossController {
  constructor(scene, levelManager, enemyAI, weaponSystem, audioManager, effectsManager) {
    this.scene = scene;
    this.level = levelManager;
    this.enemyAI = enemyAI;
    this.weaponSystem = weaponSystem;
    this.audio = audioManager;
    this.effects = effectsManager;

    this.boss = null;
    this.onBanner = null;
    this.onBossDefeated = null;
  }

  clear() {
    if (this.boss?.mesh) {
      this.scene.remove(this.boss.mesh);
    }
    this.boss = null;
    this.audio.stopBossMusic();
  }

  spawnBoss(bossId, difficulty = 1.0) {
    this.clear();
    const def = BOSS_MAP[bossId];
    if (!def) return null;

    const mesh = buildCombatantMesh(def, true);
    mesh.position.copy(this.level.bossSpawn);
    const maxHp = Math.round(def.hp * (0.9 + difficulty * 0.1));

    const entity = {
      uid: `boss_${def.id}`,
      def,
      isBoss: true,
      isMechanical: true,
      weakpointMult: 2.25,
      mesh,
      position: mesh.position,
      hp: maxHp,
      maxHp,
      phase: 1,
      alive: true,
      shieldActive: false,
      shieldTimer: 0,
      abilityCooldown: 4.0,
      primaryCooldown: 1.2,
      abilityIndex: 0,
      walkPhase: 0,
      difficulty,
    };

    mesh.userData.entity = entity;
    this.scene.add(mesh);
    this.boss = entity;

    this.effects.spawnExplosion(mesh.position, 6.5, def.colors.glow);
    this.audio.playAlertSiren();
    this.audio.startBossMusic(def.musicBpm || 134);
    this.onBanner?.(def.name, def.introQuote);
    return entity;
  }

  getActiveMeshes() {
    return this.boss && this.boss.alive ? [this.boss.mesh] : [];
  }

  applyDamage(amount, isWeakpoint = false) {
    if (!this.boss || !this.boss.alive) return { killed: false, dealt: 0 };

    let dealt = amount;
    if (this.boss.shieldActive && !isWeakpoint) {
      dealt = Math.max(1, Math.round(amount * 0.35));
      if (this.boss.mesh.userData.shieldMat) {
        this.boss.mesh.userData.shieldMat.uniforms.uHitFlash.value = 1.0;
      }
    }

    this.boss.hp = Math.max(0, this.boss.hp - dealt);

    // Phase Transitions at 66% and 33% HP
    const ratio = this.boss.hp / this.boss.maxHp;
    if (this.boss.phase === 1 && ratio <= 0.66) {
      this.boss.phase = 2;
      this.boss.abilityCooldown = 1.2;
      this.effects.spawnExplosion(this.boss.position, 7.5, this.boss.def.colors.glow);
      this.audio.playAlertSiren();
      this.onBanner?.(`${this.boss.def.name} — GIAI ĐOẠN II`, 'Quá tải năng lượng! Tốc độ tấn công và kỹ năng tăng mạnh!');
    } else if (this.boss.phase === 2 && ratio <= 0.33) {
      this.boss.phase = 3;
      this.boss.abilityCooldown = 0.8;
      this.effects.spawnExplosion(this.boss.position, 9.0, 0xff3b5c);
      this.audio.playAlertSiren();
      this.onBanner?.(`${this.boss.def.name} — GIAI ĐOẠN CUỐI`, 'Mọi giới hạn bị phá bỏ — nhắm thẳng vào điểm yếu phát sáng!');
    }

    if (this.boss.hp <= 0) {
      this.boss.alive = false;
      this.audio.stopBossMusic();
      this.audio.playExplosion();
      this.effects.spawnExplosion(this.boss.position, 11, this.boss.def.colors.glow);
      this.effects.spawnExplosion(
        this.boss.position.clone().add(new THREE.Vector3(0, 2.5, 0)),
        8,
        0xfef08a,
      );
      this.scene.remove(this.boss.mesh);
      const defeatedDef = this.boss.def;
      this.onBossDefeated?.(defeatedDef, this.boss.position.clone());
      return { killed: true, dealt };
    }
    return { killed: false, dealt };
  }

  update(dt, elapsed, player) {
    if (!this.boss || !this.boss.alive) return;
    const b = this.boss;
    const playerPos = player.position;

    // Spin halo & update shield Fresnel shader
    if (b.mesh.userData.spinPart) {
      b.mesh.userData.spinPart.rotation.z += dt * (1.8 + b.phase * 1.1);
    }
    if (b.mesh.userData.shieldMat) {
      b.mesh.userData.shieldMat.uniforms.uTime.value = elapsed;
      b.mesh.userData.shieldMat.uniforms.uHitFlash.value = Math.max(
        0,
        b.mesh.userData.shieldMat.uniforms.uHitFlash.value - dt * 3,
      );
    }
    if (b.shieldActive) {
      b.shieldTimer -= dt;
      if (b.shieldTimer <= 0) {
        b.shieldActive = false;
        if (b.mesh.userData.shieldMesh) b.mesh.userData.shieldMesh.visible = false;
      }
    }

    // Track & advance toward player with imposing stride
    _toPlayer.subVectors(playerPos, b.position);
    const dist = Math.hypot(_toPlayer.x, _toPlayer.z) || 1;
    b.mesh.rotation.y = Math.atan2(_toPlayer.x, _toPlayer.z);

    const speed = b.def.speed * (1 + (b.phase - 1) * 0.16);
    if (dist > 11) {
      b.position.x += (_toPlayer.x / dist) * speed * dt;
      b.position.z += (_toPlayer.z / dist) * speed * dt;
      this.level.resolveCollision(b.position, 1.45);
      b.walkPhase += dt * speed * 1.3;
      if (b.mesh.userData.legL && b.mesh.userData.legR) {
        b.mesh.userData.legL.rotation.x = Math.sin(b.walkPhase) * 0.4;
        b.mesh.userData.legR.rotation.x = -Math.sin(b.walkPhase) * 0.4;
      }
    }

    // Primary twin cannon burst
    b.primaryCooldown -= dt;
    if (b.primaryCooldown <= 0 && dist < 44) {
      b.primaryCooldown = Math.max(0.55, 1.35 - b.phase * 0.22);
      _shotOrigin.set(b.position.x, b.position.y + 3.2, b.position.z);
      _shotVel.subVectors(playerPos, _shotOrigin).normalize().multiplyScalar(32);
      this.weaponSystem.spawnEnemyProjectile(_shotOrigin, _shotVel, b.def.damage, b.def.colors.glow, 0);
    }

    // Special Boss Phase Abilities
    b.abilityCooldown -= dt;
    if (b.abilityCooldown <= 0) {
      b.abilityCooldown = Math.max(4.2, 8.2 - b.phase * 1.3);
      const ability = b.def.abilities[b.abilityIndex % b.def.abilities.length];
      b.abilityIndex += 1;
      this._executeAbility(ability, player);
    }
  }

  _executeAbility(ability, player) {
    const b = this.boss;
    const origin = b.position.clone().add(new THREE.Vector3(0, 2.8, 0));

    if (ability === 'missile_barrage') {
      this.audio.playWeaponFire('rocket_launch');
      for (let i = -1; i <= 1; i++) {
        const dir = player.position.clone().sub(origin).normalize();
        dir.x += i * 0.16;
        dir.normalize();
        this.weaponSystem.spawnEnemyProjectile(origin, dir.multiplyScalar(25), b.def.damage + 6, 0xff6b35, 4.5);
      }
    } else if (ability === 'laser_sweep') {
      this.audio.playWeaponFire('laser_heavy');
      const end = player.position.clone();
      this.effects.spawnTracer(origin, end, b.def.colors.glow, 3.6, 0.35);
      if (this.level.hasLineOfSight(b.position, player.position)) {
        player.takeDamage(Math.round(b.def.damage * 1.1));
      }
    } else if (ability === 'shockwave_slam') {
      this.audio.playExplosion();
      this.effects.spawnExplosion(b.position, 12, b.def.colors.glow);
      player.addCameraShake(0.22);
      if (b.position.distanceTo(player.position) < 13) {
        player.takeDamage(Math.round(b.def.damage * 1.3));
      }
    } else if (ability === 'emp_pulse') {
      this.audio.playAlertSiren();
      this.effects.spawnExplosion(origin, 14, 0x38bdf8);
      if (b.position.distanceTo(player.position) < 22) {
        player.takeDamage(Math.round(b.def.damage * 0.85), true);
      }
    } else if (ability === 'shield_phase') {
      b.shieldActive = true;
      b.shieldTimer = 5.5;
      if (b.mesh.userData.shieldMesh) b.mesh.userData.shieldMesh.visible = true;
      this.audio.playSkillActivate();
    } else if (ability === 'summon_minions') {
      const pool = b.def.minionPool || ['combat_robot'];
      for (let i = 0; i < 2; i++) {
        const pos = b.position.clone().add(new THREE.Vector3(i === 0 ? -5 : 5, 0, 4));
        this.level.resolveCollision(pos, 1.0);
        this.enemyAI.spawnEnemy(pool[i % pool.length], pos, b.difficulty);
      }
      this.audio.playAlertSiren();
    }
  }
}

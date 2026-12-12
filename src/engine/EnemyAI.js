/**
 * EnemyAI — Tactical Multi-State AI Controller for all 20 enemy types.
 * Implements: PATROL, ALERT, CHASE, TAKE_COVER, FLANK, SUPPRESS, MELEE, CALL_BACKUP, RETREAT.
 * Features cover node selection, squad flank angles, LOS checks, EMP stun, cryo slow,
 * burn DoT, Quantum Phantom teleportation, Invisible Stalker cloak reveal, and loot drops.
 */

import * as THREE from 'three';
import { ENEMY_MAP } from '../data/enemies.js';
import { ITEM_MAP } from '../data/items.js';
import { buildCombatantMesh } from './ProceduralAssets.js';

const _toPlayer = new THREE.Vector3();
const _lateral = new THREE.Vector3();
const _shotOrigin = new THREE.Vector3();
const _shotVel = new THREE.Vector3();

let uidCounter = 1;

export class EnemyAI {
  constructor(scene, levelManager, weaponSystem, audioManager, effectsManager) {
    this.scene = scene;
    this.level = levelManager;
    this.weaponSystem = weaponSystem;
    this.audio = audioManager;
    this.effects = effectsManager;
    this.enemies = [];
    this.maxReinforcements = 4;
    this.reinforcementsSpawned = 0;
  }

  clear() {
    for (const e of this.enemies) {
      this.scene.remove(e.mesh);
    }
    this.enemies = [];
    this.reinforcementsSpawned = 0;
  }

  spawnEnemy(enemyTypeId, position, difficulty = 1.0) {
    const def = ENEMY_MAP[enemyTypeId] || ENEMY_MAP.combat_robot;
    const mesh = buildCombatantMesh(def, false);
    const y = def.flyHeight || 0;
    mesh.position.set(position.x, y, position.z);

    const maxHp = Math.round(def.hp * (0.85 + difficulty * 0.25));
    const entity = {
      uid: `en_${uidCounter++}`,
      typeId: def.id,
      def,
      isBoss: false,
      isMechanical: ['drone', 'spider', 'mech_soldier', 'phantom'].includes(def.bodyType),
      weakpointMult: def.weakpointMult || 2.0,
      mesh,
      position: mesh.position,
      hp: maxHp,
      maxHp,
      alive: true,
      state: 'PATROL',
      patrolTarget: position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12)),
      coverTarget: null,
      flankSign: Math.random() < 0.5 ? -1 : 1,
      attackCooldown: 0.6 + Math.random() * 0.9,
      stateTimer: 1.5 + Math.random() * 2,
      calledBackup: false,
      stunTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      teleportCooldown: 6,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      shieldHp: def.hasShield ? Math.round(maxHp * 0.35) : 0,
      difficulty,
    };

    mesh.userData.entity = entity;
    this.scene.add(mesh);
    this.enemies.push(entity);
    return entity;
  }

  spawnWave(enemyPool, count, difficulty = 1.0) {
    const spawns = this.level.spawnPoints;
    for (let i = 0; i < count; i++) {
      const typeId = enemyPool[i % enemyPool.length];
      const basePos = spawns[i % spawns.length].clone();
      basePos.x += (Math.random() - 0.5) * 4.5;
      basePos.z += (Math.random() - 0.5) * 4.5;
      this.spawnEnemy(typeId, basePos, difficulty);
    }
  }

  applyDamage(entity, amount, { empStun = 0, slowFactor = 0, burnDps = 0, hitPoint = null } = {}) {
    if (!entity.alive) return { killed: false, dealt: 0 };

    let dealt = amount;
    if (entity.shieldHp > 0) {
      const shieldAbsorb = Math.min(entity.shieldHp, Math.round(dealt * 0.75));
      entity.shieldHp -= shieldAbsorb;
      dealt = Math.max(1, dealt - shieldAbsorb);
      if (entity.mesh.userData.shieldMat) {
        entity.mesh.userData.shieldMat.uniforms.uHitFlash.value = 1.0;
      }
      if (entity.shieldHp <= 0 && entity.mesh.userData.shieldMesh) {
        entity.mesh.userData.shieldMesh.visible = false;
      }
    }

    entity.hp = Math.max(0, entity.hp - dealt);
    entity.hitFlash = 0.22;
    if (entity.state === 'PATROL') entity.state = 'ALERT';

    // Reveal invisible stalkers when struck
    if (entity.def.stealthOpacity) {
      entity.mesh.traverse((c) => {
        if (c.isMesh && c.material && c.material.transparent && !c.userData.isShield) {
          c.material.opacity = 0.92;
        }
      });
    }

    if (empStun > 0) entity.stunTimer = Math.max(entity.stunTimer, empStun);
    if (slowFactor > 0) entity.slowTimer = Math.max(entity.slowTimer, 3.2);
    if (burnDps > 0) {
      entity.burnTimer = 3.5;
      entity.burnDps = burnDps;
    }

    if (entity.hp <= 0) {
      entity.alive = false;
      this.effects.spawnExplosion(hitPoint || entity.position, 2.2, entity.def.colors.glow);
      this.scene.remove(entity.mesh);
      this._maybeDropLoot(entity);
      return { killed: true, dealt };
    }
    return { killed: false, dealt };
  }

  _maybeDropLoot(entity) {
    if (Math.random() > 0.42) return;
    const roll = Math.random();
    const dropId =
      roll < 0.34 ? 'medkit' : roll < 0.62 ? 'ammo_box' : roll < 0.84 ? 'armor_plate' : roll < 0.95 ? 'energy_core' : 'rare_crystal';
    const item = ITEM_MAP[dropId];
    if (item) {
      this.level.spawnWorldLootDrop(entity.position, dropId, item.name, dropId === 'rare_crystal' ? 0x38bdf8 : 0x34d399);
    }
  }

  applyAreaEffect(origin, radius, damage, { emp = false, gravityPull = false } = {}, onKill) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = e.position.distanceTo(origin);
      if (dist > radius) continue;

      if (gravityPull) {
        const pull = origin.clone().sub(e.position).setY(0).normalize().multiplyScalar(4.2);
        e.position.add(pull);
        this.level.resolveCollision(e.position, 0.7);
      }

      const falloff = 1 - (dist / radius) * 0.55;
      const res = this.applyDamage(e, Math.round(damage * falloff), { empStun: emp ? 4.5 : 0 });
      if (res.dealt > 0) {
        this.effects.spawnDamageNumber(e.position, res.dealt, { isCrit: emp });
      }
      if (res.killed) onKill?.(e);
    }
  }

  getActiveMeshes() {
    const out = [];
    for (const e of this.enemies) {
      if (e.alive) out.push(e.mesh);
    }
    return out;
  }

  getAliveCount() {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  update(dt, elapsed, player, characterStats, onEnemyBackupAlert, onEnemyDeathByDot) {
    const playerPos = player.position;

    for (const e of this.enemies) {
      if (!e.alive) continue;

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        const dotRes = this.applyDamage(e, e.burnDps * dt);
        if (dotRes.killed) {
          onEnemyDeathByDot?.(e);
          continue;
        }
      }

      // Shield shader pulse
      if (e.mesh.userData.shieldMat) {
        e.mesh.userData.shieldMat.uniforms.uTime.value = elapsed;
        e.mesh.userData.shieldMat.uniforms.uHitFlash.value = Math.max(
          0,
          e.mesh.userData.shieldMat.uniforms.uHitFlash.value - dt * 3,
        );
      }

      // Drone/Boss spinner animation
      if (e.mesh.userData.spinPart) {
        e.mesh.userData.spinPart.rotation.z += dt * 3.2;
      }

      // EMP Stun halts AI action
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.mesh.rotation.y += Math.sin(elapsed * 32) * 0.08;
        continue;
      }

      const slowMult = e.slowTimer > 0 ? 0.45 : 1.0;
      if (e.slowTimer > 0) e.slowTimer -= dt;

      _toPlayer.subVectors(playerPos, e.position);
      const flatDist = Math.hypot(_toPlayer.x, _toPlayer.z);
      const stealthScale = (characterStats.isCloaked ? 0.12 : 1) * (player.isCrouching ? 1 - characterStats.stealthFactor : 1);
      const detectRange = e.def.detectRange * stealthScale;
      const hasLos = flatDist < detectRange && this.level.hasLineOfSight(e.position, playerPos);

      // State Machine Transitions
      e.stateTimer -= dt;
      const hpRatio = e.hp / e.maxHp;

      if (e.state === 'PATROL') {
        if (hasLos || flatDist < 7.5 * stealthScale) {
          e.state = 'ALERT';
          e.stateTimer = 0.55;
          this.audio.playEnemyAlert(e.isMechanical);
        }
      } else if (e.state === 'ALERT' && e.stateTimer <= 0) {
        e.state = this._chooseCombatState(e, flatDist, hpRatio);
        e.stateTimer = 2.4 + Math.random() * 2.0;
      } else if (e.stateTimer <= 0) {
        // Re-evaluate tactical behavior dynamically
        if (hpRatio < 0.34 && e.def.canCallBackup && !e.calledBackup && this.reinforcementsSpawned < this.maxReinforcements) {
          e.state = 'CALL_BACKUP';
          e.calledBackup = true;
          e.stateTimer = 1.4;
          this._triggerReinforcement(e, onEnemyBackupAlert);
        } else if (hpRatio < 0.28 && (e.def.archetype === 'tactical' || e.def.archetype === 'suppress')) {
          e.state = 'RETREAT';
          e.coverTarget = this._findBestCover(e.position, playerPos);
          e.stateTimer = 2.6;
        } else {
          e.state = this._chooseCombatState(e, flatDist, hpRatio);
          e.stateTimer = 2.2 + Math.random() * 2.2;
          if (e.state === 'TAKE_COVER') {
            e.coverTarget = this._findBestCover(e.position, playerPos);
          }
        }
      }

      // Quantum Phantom / Helix Inquisitor tactical blink teleport
      if (e.def.canTeleport && e.state !== 'PATROL') {
        e.teleportCooldown -= dt;
        if (e.teleportCooldown <= 0 && flatDist < 28) {
          e.teleportCooldown = 6.5 + Math.random() * 3;
          const angle = Math.atan2(_toPlayer.z, _toPlayer.x) + (Math.random() < 0.5 ? 1.2 : -1.2);
          e.position.x = playerPos.x - Math.cos(angle) * 11;
          e.position.z = playerPos.z - Math.sin(angle) * 11;
          this.level.resolveCollision(e.position, 0.7);
          this.effects.spawnBurst(e.position, e.def.colors.glow, 10, 5, 1.1);
        }
      }

      // Execute Movement for Current AI State
      const moveSpeed = e.def.speed * slowMult;
      let moved = false;

      if (e.state === 'PATROL') {
        const dx = e.patrolTarget.x - e.position.x;
        const dz = e.patrolTarget.z - e.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.2) {
          e.patrolTarget.set(
            e.position.x + (Math.random() - 0.5) * 16,
            0,
            e.position.z + (Math.random() - 0.5) * 16,
          );
          this.level.resolveCollision(e.patrolTarget, 1.5);
        } else {
          e.position.x += (dx / d) * moveSpeed * 0.48 * dt;
          e.position.z += (dz / d) * moveSpeed * 0.48 * dt;
          e.mesh.rotation.y = Math.atan2(dx, dz);
          moved = true;
        }
      } else {
        // Face player in combat
        e.mesh.rotation.y = Math.atan2(_toPlayer.x, _toPlayer.z);

        if (e.state === 'CHASE' || e.state === 'MELEE') {
          if (flatDist > Math.max(1.9, e.def.attackRange * 0.72)) {
            e.position.x += (_toPlayer.x / flatDist) * moveSpeed * dt;
            e.position.z += (_toPlayer.z / flatDist) * moveSpeed * dt;
            moved = true;
          }
        } else if (e.state === 'FLANK') {
          _lateral.set(-_toPlayer.z / (flatDist || 1), 0, _toPlayer.x / (flatDist || 1)).multiplyScalar(e.flankSign);
          const approach = flatDist > 12 ? 0.55 : flatDist < 6 ? -0.35 : 0.15;
          e.position.x += (_lateral.x * 0.85 + (_toPlayer.x / (flatDist || 1)) * approach) * moveSpeed * dt;
          e.position.z += (_lateral.z * 0.85 + (_toPlayer.z / (flatDist || 1)) * approach) * moveSpeed * dt;
          moved = true;
        } else if ((e.state === 'TAKE_COVER' || e.state === 'RETREAT') && e.coverTarget) {
          const dx = e.coverTarget.x - e.position.x;
          const dz = e.coverTarget.z - e.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.0) {
            e.position.x += (dx / d) * moveSpeed * dt;
            e.position.z += (dz / d) * moveSpeed * dt;
            moved = true;
          }
        } else if (e.state === 'SUPPRESS') {
          // Strafe gently while laying down suppressive fire
          _lateral.set(-_toPlayer.z / (flatDist || 1), 0, _toPlayer.x / (flatDist || 1)).multiplyScalar(Math.sin(elapsed * 1.4) * 0.5);
          e.position.x += _lateral.x * moveSpeed * 0.65 * dt;
          e.position.z += _lateral.z * moveSpeed * 0.65 * dt;
          moved = true;
        }
      }

      if (e.def.flyHeight) {
        e.position.y = e.def.flyHeight + Math.sin(elapsed * 3 + e.walkPhase) * 0.35;
      }
      this.level.resolveCollision(e.position, 0.65 * (e.def.scale || 1));

      // Leg walking animation
      if (moved && e.mesh.userData.legL && e.mesh.userData.legR) {
        e.walkPhase += dt * moveSpeed * 1.8;
        e.mesh.userData.legL.rotation.x = Math.sin(e.walkPhase) * 0.55;
        e.mesh.userData.legR.rotation.x = -Math.sin(e.walkPhase) * 0.55;
      }

      // Combat Attacks (Melee or Ranged)
      if (e.state !== 'PATROL' && e.state !== 'CALL_BACKUP') {
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0 && flatDist <= e.def.attackRange && (hasLos || flatDist < 3.4)) {
          e.attackCooldown = (1 / e.def.fireRate) * (0.85 + Math.random() * 0.45);
          const dmg = Math.round(e.def.damage * (0.85 + e.difficulty * 0.14));

          if (e.def.attackRange <= 3.8) {
            // Melee lunge attack
            player.takeDamage(dmg);
          } else {
            // Ranged plasma/ballistic projectile
            _shotOrigin.set(e.position.x, e.position.y + 1.35 * (e.def.scale || 1), e.position.z);
            _shotVel
              .subVectors(playerPos, _shotOrigin)
              .normalize()
              .add(new THREE.Vector3((Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.09))
              .normalize()
              .multiplyScalar(28);
            this.weaponSystem.spawnEnemyProjectile(_shotOrigin, _shotVel, dmg, e.def.colors.glow, 0);
          }
        }
      }
    }
  }

  _chooseCombatState(e, dist, hpRatio) {
    const arch = e.def.archetype;
    if (arch === 'melee_rush') return 'MELEE';
    if (arch === 'flanker' || arch === 'stealth') return dist < 8 ? 'CHASE' : 'FLANK';
    if (arch === 'heavy') return dist > 14 ? 'CHASE' : 'SUPPRESS';
    if (arch === 'aerial') return 'FLANK';
    if (arch === 'suppress') return hpRatio < 0.5 ? 'TAKE_COVER' : 'SUPPRESS';
    // Tactical default
    if (dist > 22) return 'CHASE';
    return Math.random() < 0.45 ? 'TAKE_COVER' : Math.random() < 0.5 ? 'FLANK' : 'SUPPRESS';
  }

  _findBestCover(enemyPos, playerPos) {
    let best = null;
    let bestScore = Infinity;
    for (const node of this.level.coverNodes) {
      const distToEnemy = node.distanceTo(enemyPos);
      const distToPlayer = node.distanceTo(playerPos);
      if (distToPlayer < 6 || distToPlayer > 26) continue;
      const score = distToEnemy - distToPlayer * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best || enemyPos.clone();
  }

  _triggerReinforcement(caller, onAlert) {
    this.reinforcementsSpawned += 1;
    const spawnPos = this.level.spawnPoints[Math.floor(Math.random() * this.level.spawnPoints.length)].clone();
    this.spawnEnemy(caller.typeId, spawnPos, caller.difficulty);
    this.audio.playAlertSiren();
    this.effects.spawnBurst(caller.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xff5a36, 14, 6, 1.2);
    onAlert?.(`${caller.def.name} đã gọi viện binh!`);
  }
}

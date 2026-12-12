/**
 * LevelManager — Builds detailed 3D architectural zones for all 14 sectors of PROJECT APOCALYPSE.
 * Features procedural PBR materials, InstancedMesh pillars & ceiling ribs for low draw calls,
 * cover barricades, alt flank paths, locked security doors, secret rooms with rare caches,
 * interactive mission terminals, procedural GLSL sky dome, and quality-capped dynamic lighting.
 */

import * as THREE from 'three';
import { ZONES } from '../data/chapters.js';
import { getSurfaceMaterial, buildInteractiveProp } from './ProceduralAssets.js';
import atmosphereVert from '../shaders/atmosphere.vert.glsl?raw';
import atmosphereFrag from '../shaders/atmosphere.frag.glsl?raw';

const _mat4 = new THREE.Matrix4();

export class LevelManager {
  constructor(scene, effectsManager) {
    this.scene = scene;
    this.effectsManager = effectsManager;
    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    this.currentZone = null;
    this.colliders = []; // AABB boxes { minX, maxX, minZ, maxZ, maxY, id?, solid }
    this.coverNodes = []; // Tactical cover positions for EnemyAI
    this.spawnPoints = [];
    this.bossSpawn = new THREE.Vector3(0, 0, -28);
    this.playerSpawn = new THREE.Vector3(0, 1.75, 29);
    this.interactables = []; // { id, type, label, pos, mesh, used, locked, doorId, secret }
    this.skyUniforms = null;
    this.arenaHalfSize = 38;
  }

  clear() {
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    this.colliders = [];
    this.coverNodes = [];
    this.spawnPoints = [];
    this.interactables = [];
    this.skyUniforms = null;
  }

  /**
   * Load a mission's 3D zone with architecture, lighting, secret rooms, locked doors, and objectives.
   */
  loadMissionLevel(mission, graphicsSettings) {
    this.clear();
    const zone = ZONES[mission.zoneId] || ZONES.abandoned_hospital;
    this.currentZone = zone;
    const half = this.arenaHalfSize;

    // Fog & Atmosphere Sky Dome
    this.scene.fog = new THREE.FogExp2(zone.fogColor, zone.fogDensity);
    this.scene.background = new THREE.Color(zone.fogColor);
    this._buildSkyDome(zone);

    // Lighting strictly capped by graphicsSettings.maxDynamicLights
    this._buildLighting(zone, graphicsSettings);

    // Floor & perimeter walls with procedural PBR textures
    const floorMat = getSurfaceMaterial(zone.floorStyle, 14, 14);
    const wallMat = getSurfaceMaterial(zone.wallStyle, 10, 2);
    const trimMat = new THREE.MeshStandardMaterial({
      color: zone.accentLight,
      emissive: zone.accentLight,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.levelGroup.add(floor);

    // Perimeter Fortress Walls (with bevelled upper ribs)
    const wallH = zone.indoor ? 9.5 : 7.5;
    this._addWallBox(0, wallH / 2, -half, half * 2, wallH, 1.8, wallMat, true);
    this._addWallBox(0, wallH / 2, half, half * 2, wallH, 1.8, wallMat, true);
    this._addWallBox(-half, wallH / 2, 0, 1.8, wallH, half * 2, wallMat, true);
    this._addWallBox(half, wallH / 2, 0, 1.8, wallH, half * 2, wallMat, true);

    // Glowing architectural perimeter strips
    const stripGeo = new THREE.BoxGeometry(half * 1.9, 0.16, 0.16);
    const stripN = new THREE.Mesh(stripGeo, trimMat);
    stripN.position.set(0, 3.6, -half + 1.0);
    const stripS = stripN.clone();
    stripS.position.z = half - 1.0;
    this.levelGroup.add(stripN, stripS);

    // Indoor roof girders / arches using InstancedMesh (1 draw call!)
    if (zone.indoor) {
      const ceiling = new THREE.Mesh(
        new THREE.PlaneGeometry(half * 2, half * 2),
        new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.9, metalness: 0.2 }),
      );
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.y = wallH;
      this.levelGroup.add(ceiling);

      const ribGeo = new THREE.BoxGeometry(half * 1.95, 0.55, 0.75);
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.5, metalness: 0.65 });
      const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, 9);
      for (let i = 0; i < 9; i++) {
        _mat4.makeTranslation(0, wallH - 0.35, -32 + i * 8);
        ribInst.setMatrixAt(i, _mat4);
      }
      ribInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(ribInst);
    }

    // Instanced structural pillars creating main hall + left/right tactical flank corridors
    const pillarCoords = [
      [-14, -22], [14, -22], [-14, -8], [14, -8],
      [-14, 6], [14, 6], [-14, 20], [14, 20],
      [-26, -14], [26, -14], [-26, 12], [26, 12],
    ];
    const pillarGeo = new THREE.BoxGeometry(2.1, wallH, 2.1);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, wallMat, pillarCoords.length);
    pillarInst.castShadow = Boolean(graphicsSettings.shadows);
    pillarInst.receiveShadow = true;

    const lampGeo = new THREE.BoxGeometry(2.2, 0.22, 2.2);
    const lampInst = new THREE.InstancedMesh(lampGeo, trimMat, pillarCoords.length);

    pillarCoords.forEach(([px, pz], idx) => {
      _mat4.makeTranslation(px, wallH / 2, pz);
      pillarInst.setMatrixAt(idx, _mat4);
      _mat4.makeTranslation(px, 3.2, pz);
      lampInst.setMatrixAt(idx, _mat4);
      this._addCollider(px, pz, 2.2, 2.2, wallH);
      this.coverNodes.push(new THREE.Vector3(px, 0, pz + 2.4));
      this.coverNodes.push(new THREE.Vector3(px, 0, pz - 2.4));
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    lampInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(pillarInst, lampInst);

    // Tactical room dividers with wide flank doorways & secret vault chamber (NE corner)
    this._buildTacticalChambers(wallMat, trimMat, zone);

    // Zone-specific multi-part detailed props (hospital beds, subway train cars, city billboards, bio-tubes, reactors...)
    this._buildZoneProps(zone, trimMat);

    // Cover barricades & jersey barriers scattered strategically across combat lanes
    const coverLayout = [
      { x: 0, z: 16, w: 5.5, h: 1.35, d: 1.1 },
      { x: -7, z: 4, w: 4.2, h: 1.35, d: 1.1 },
      { x: 7, z: 4, w: 4.2, h: 1.35, d: 1.1 },
      { x: 0, z: -7, w: 6.2, h: 1.45, d: 1.2 },
      { x: -19, z: -2, w: 1.2, h: 1.35, d: 4.5 },
      { x: 19, z: -2, w: 1.2, h: 1.35, d: 4.5 },
      { x: -8, z: -18, w: 4.8, h: 1.4, d: 1.1 },
      { x: 8, z: -18, w: 4.8, h: 1.4, d: 1.1 },
    ];
    const barrierMat = getSurfaceMaterial('industrial_steel', 2, 1);
    for (const c of coverLayout) {
      this._addWallBox(c.x, c.h / 2, c.z, c.w, c.h, c.d, barrierMat, true);
      this.coverNodes.push(new THREE.Vector3(c.x, 0, c.z + 1.9));
      this.coverNodes.push(new THREE.Vector3(c.x, 0, c.z - 1.9));
    }

    // Spawn Interactive Mission Terminals (matching interact objective target count)
    const interactObj = mission.objectives.find((o) => o.type === 'interact');
    const terminalCount = interactObj ? interactObj.target : 0;
    const terminalSlots = [
      new THREE.Vector3(-22, 0, 4),
      new THREE.Vector3(22, 0, -10),
      new THREE.Vector3(0, 0, -24),
    ];
    for (let i = 0; i < terminalCount; i++) {
      const pos = terminalSlots[i % terminalSlots.length];
      const mesh = buildInteractiveProp('terminal', zone.accentLight);
      mesh.position.copy(pos);
      this.levelGroup.add(mesh);
      this.interactables.push({
        id: `term_${i}`,
        type: 'terminal',
        label: `[E] ${interactObj.label} (${i + 1}/${terminalCount})`,
        pos: pos.clone(),
        mesh,
        used: false,
      });
    }

    // Spawn Locked Security Door guarding Secret Vault (NE room: x in [22..36], z in [-36..-22])
    const doorPos = new THREE.Vector3(29, 0, -22);
    const doorMesh = buildInteractiveProp('door', 0xff5a36);
    doorMesh.position.copy(doorPos);
    this.levelGroup.add(doorMesh);
    const doorCollider = this._addCollider(doorPos.x, doorPos.z, 4.6, 1.0, 4.5, 'secret_door');
    this.interactables.push({
      id: 'secret_door',
      type: 'door',
      label: '[E] Hack / Mở Cửa An Ninh Kho Bí Mật',
      pos: doorPos.clone(),
      mesh: doorMesh,
      collider: doorCollider,
      used: false,
      locked: true,
    });

    // Spawn 2 Secret Caches (1 inside secret vault behind locked door, 1 in hidden western alcove)
    const cachePositions = [
      new THREE.Vector3(31, 0, -31),
      new THREE.Vector3(-31, 0, -29),
    ];
    cachePositions.forEach((pos, i) => {
      const mesh = buildInteractiveProp('cache', 0xfacc15);
      mesh.position.copy(pos);
      this.levelGroup.add(mesh);
      this.interactables.push({
        id: `secret_cache_${i}`,
        type: 'cache',
        label: '[E] Mở Hòm Dữ Liệu & Vật Phẩm Bí Mật',
        pos: pos.clone(),
        mesh,
        used: false,
        secret: true,
      });
    });

    // Tactical enemy spawn points (distributed in front hall, flanks, and rear sanctuary)
    this.spawnPoints = [
      new THREE.Vector3(0, 0, -14),
      new THREE.Vector3(-10, 0, -10),
      new THREE.Vector3(10, 0, -10),
      new THREE.Vector3(-24, 0, -4),
      new THREE.Vector3(24, 0, -4),
      new THREE.Vector3(-18, 0, -24),
      new THREE.Vector3(18, 0, -24),
      new THREE.Vector3(0, 0, -28),
      new THREE.Vector3(-25, 0, 14),
      new THREE.Vector3(25, 0, 14),
    ];
    this.bossSpawn.set(0, 0, -25);
    this.playerSpawn.set(0, 1.75, 29);

    // Weather FX
    this.effectsManager.setWeather(zone.weather, graphicsSettings.weatherCount || 200, half);
    return zone;
  }

  _buildSkyDome(zone) {
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(...zone.skyTop) },
      uHorizonColor: { value: new THREE.Color(...zone.skyHorizon) },
      uAccentColor: { value: new THREE.Color(...zone.skyAccent) },
      uTime: { value: 0 },
      uStarIntensity: { value: zone.stars },
      uPulse: { value: 0.3 },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(140, 24, 16),
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVert,
        fragmentShader: atmosphereFrag,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.levelGroup.add(sky);
  }

  _buildLighting(zone, settings) {
    const hemi = new THREE.HemisphereLight(zone.sunColor, zone.ambientColor, zone.ambientIntensity * 1.55);
    this.levelGroup.add(hemi);

    const dir = new THREE.DirectionalLight(zone.sunColor, zone.sunIntensity * 1.25);
    dir.position.set(18, 32, 14);
    if (settings.shadows) {
      dir.castShadow = true;
      dir.shadow.mapSize.set(settings.shadowMapSize || 1024, settings.shadowMapSize || 1024);
      dir.shadow.camera.near = 2;
      dir.shadow.camera.far = 95;
      const d = 42;
      dir.shadow.camera.left = -d;
      dir.shadow.camera.right = d;
      dir.shadow.camera.top = d;
      dir.shadow.camera.bottom = -d;
      dir.shadow.bias = -0.0005;
    }
    this.levelGroup.add(dir);

    // Accent point lights strictly capped by quality preset
    const lightPositions = [
      [0, 6.2, 18, zone.accentLight],
      [0, 6.2, -20, zone.accentLight],
      [-24, 5.5, -2, zone.sunColor],
      [24, 5.5, -2, zone.sunColor],
      [30, 4.8, -30, 0xfacc15],
      [-30, 4.8, -28, 0x2ee6d6],
    ];
    const maxPts = Math.min(lightPositions.length, settings.maxDynamicLights || 3);
    for (let i = 0; i < maxPts; i++) {
      const [lx, ly, lz, color] = lightPositions[i];
      const pl = new THREE.PointLight(color, 18, 32, 1.6);
      pl.position.set(lx, ly, lz);
      this.levelGroup.add(pl);
    }
  }

  _buildTacticalChambers(wallMat, trimMat, zone) {
    const h = 4.8;
    // Secret Vault walls (NE corner: doorway at x=29, z=-22)
    this._addWallBox(22, h / 2, -29.5, 1.2, h, 15.5, wallMat, true);
    this._addWallBox(24.5, h / 2, -22, 4.6, h, 1.2, wallMat, true);
    this._addWallBox(34.5, h / 2, -22, 5.8, h, 1.2, wallMat, true);

    // Hidden West Alcove (flanking secret passage)
    this._addWallBox(-22, h / 2, -28, 1.2, h, 10, wallMat, true);
    this._addWallBox(-29, h / 2, -22, 8.5, h, 1.2, wallMat, true);

    // Central tactical archway framing the Boss / Objective arena
    const archMat = new THREE.MeshStandardMaterial({ color: 0x19232d, roughness: 0.4, metalness: 0.7 });
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 1.4), archMat);
    archTop.position.set(0, 6.2, -14);
    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.18, 1.5), trimMat);
    archGlow.position.set(0, 5.7, -14);
    this.levelGroup.add(archTop, archGlow);

    // Elevated visual catwalk railing along back wall for vertical depth
    const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.45, 4.5), archMat);
    deck.position.set(0, 4.8, -34.5);
    this.levelGroup.add(deck);
    if (zone.propSet === 'nemesis' || zone.propSet === 'orbital') {
      const corePillar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 9, 12), trimMat);
      corePillar.position.set(0, 4.5, -34.5);
      this.levelGroup.add(corePillar);
    }
  }

  _buildZoneProps(zone, trimMat) {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2a3441, roughness: 0.4, metalness: 0.68 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: zone.accentLight,
      emissive: zone.accentLight,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.35,
      roughness: 0.15,
    });

    if (zone.propSet === 'hospital') {
      // Detailed abandoned surgical pods, overturned gurneys & flickering med-monitors
      const bedCoords = [[-28, 22], [-28, 6], [28, 22], [28, 6], [-28, -10]];
      for (const [bx, bz] of bedCoords) {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 1.05), metalMat);
        frame.position.y = 0.45;
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(2.05, 0.16, 0.94),
          new THREE.MeshStandardMaterial({ color: 0x3b4d54, roughness: 0.85 }),
        );
        pad.position.y = 0.86;
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), metalMat);
        stand.position.set(-1.1, 1.0, -0.4);
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.14), trimMat);
        monitor.position.set(-1.1, 1.55, -0.4);
        g.add(frame, pad, stand, monitor);
        g.position.set(bx, 0, bz);
        this.levelGroup.add(g);
        this._addCollider(bx, bz, 2.3, 1.2, 1.4);
      }
    } else if (zone.propSet === 'city' || zone.propSet === 'subway') {
      // Derelict armored transport / subway railcars + glowing neon pylons
      const cars = [[-26, 2], [26, 16]];
      for (const [cx, cz] of cars) {
        const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 9.2), metalMat);
        body.position.set(cx, 1.5, cz);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.25, 8.8), trimMat);
        stripe.position.set(cx, 1.9, cz);
        const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.8, 7.6), glassMat);
        windowStrip.position.set(cx, 2.35, cz);
        this.levelGroup.add(body, stripe, windowStrip);
        this._addCollider(cx, cz, 3.4, 9.4, 3.2);
      }
    } else if (zone.propSet === 'forest') {
      // Bioluminescent mutant canopy trunks & spore pods
      const trees = [[-24, 18], [24, 18], [-25, -8], [25, -8], [-6, -24], [6, -24]];
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x203528, roughness: 0.9 });
      for (const [tx, tz] of trees) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 7.2, 8), barkMat);
        trunk.position.set(tx, 3.6, tz);
        const pod = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), glassMat);
        pod.position.set(tx, 7.2, tz);
        this.levelGroup.add(trunk, pod);
        this._addCollider(tx, tz, 1.6, 1.6, 7);
      }
    } else {
      // Bio-containment / quantum reactor cylinders for Lab, Factory, Military, Arctic, Lunar, Orbital, NEMESIS
      const pods = [[-25, 18], [25, 18], [-25, -8], [25, -8]];
      for (const [px, pz] of pods) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.65, 12), metalMat);
        base.position.set(px, 0.325, pz);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 4.2, 12), glassMat);
        tube.position.set(px, 2.75, pz);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.15, 0.55, 12), metalMat);
        cap.position.set(px, 5.1, pz);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.8, 8), trimMat);
        core.position.set(px, 2.75, pz);
        this.levelGroup.add(base, tube, cap, core);
        this._addCollider(px, pz, 2.5, 2.5, 5.5);
      }
    }
  }

  _addWallBox(x, y, z, w, h, d, mat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.levelGroup.add(mesh);
    if (solid) {
      this._addCollider(x, z, w, d, y + h / 2);
    }
    return mesh;
  }

  _addCollider(cx, cz, w, d, maxY, id = null) {
    const col = {
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      maxY,
      solid: true,
    };
    this.colliders.push(col);
    return col;
  }

  openDoor(interactable) {
    if (!interactable || interactable.used) return;
    interactable.used = true;
    interactable.locked = false;
    if (interactable.collider) {
      interactable.collider.solid = false;
    }
    const barrier = interactable.mesh.getObjectByName('doorBarrier');
    if (barrier) barrier.visible = false;
  }

  spawnWorldLootDrop(pos, itemId, label, colorHex = 0x34d399) {
    const mesh = buildInteractiveProp('loot_drop', colorHex);
    mesh.position.set(pos.x, 0, pos.z);
    this.levelGroup.add(mesh);
    this.interactables.push({
      id: `drop_${Date.now()}_${Math.random()}`,
      type: 'loot_drop',
      itemId,
      label: `[E] Nhặt ${label}`,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      mesh,
      used: false,
    });
  }

  /**
   * Resolve circle-vs-AABB collision for PlayerController and EnemyAI with smooth wall sliding.
   */
  resolveCollision(pos, radius = 0.55) {
    const limit = this.arenaHalfSize - 1.2 - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    for (const c of this.colliders) {
      if (!c.solid) continue;
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box center fallback
          pos.z += radius;
        }
      }
    }
  }

  /**
   * Simple 2D line-of-sight check against solid tall colliders (h > 2.2m) for tactical EnemyAI.
   */
  hasLineOfSight(from, to) {
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      for (const c of this.colliders) {
        if (!c.solid || c.maxY < 2.2) continue;
        if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
          return false;
        }
      }
    }
    return true;
  }

  update(dt, elapsed) {
    if (this.skyUniforms) {
      this.skyUniforms.uTime.value = elapsed;
    }
    for (const item of this.interactables) {
      if (item.used) continue;
      const beacon = item.mesh.getObjectByName('beacon');
      if (beacon) {
        beacon.rotation.y += dt * 1.8;
        beacon.position.y += Math.sin(elapsed * 3.5) * 0.0018;
      }
      if (item.mesh.userData.barrierMat) {
        item.mesh.userData.barrierMat.uniforms.uTime.value = elapsed;
      }
    }
  }
}

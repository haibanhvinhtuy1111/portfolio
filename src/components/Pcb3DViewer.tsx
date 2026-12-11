import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { pick } from '../data/uiCopy.ts';
import pcbFragShader from '../shaders/pcbCopper.frag.glsl?raw';
import pcbVertShader from '../shaders/pcbCopper.vert.glsl?raw';
import type { KittingStatus, Locale, ReconciledBomLine, Theme } from '../types/portfolio.ts';
import { soundEngine } from '../utils/soundEngine.ts';

export type PcbViewMode = 'assembly' | 'xray' | 'pick-place';

interface Pcb3DViewerProps {
  lines: ReconciledBomLine[];
  selectedPart: string | null;
  locale: Locale;
  theme: Theme;
  onSelectPart: (partNumber: string) => void;
}

interface ComponentPlacement {
  partNumber: string;
  label: string;
  pos: [number, number, number];
  size: [number, number, number];
  kind: 'mcu' | 'usbc' | 'ldo' | 'res' | 'cap' | 'led';
}

const LAYOUT_SPECS: ComponentPlacement[] = [
  { partNumber: 'STM32F103C8T6', label: 'U1 · LQFP-48', pos: [0, 0.24, 0], size: [1.55, 0.22, 1.55], kind: 'mcu' },
  { partNumber: 'USB-C-16P-SMD', label: 'J1 · USB-C', pos: [-3.25, 0.26, 0], size: [0.95, 0.34, 1.18], kind: 'usbc' },
  { partNumber: 'AMS1117-3.3', label: 'U2 · SOT-223', pos: [-1.85, 0.21, -1.1], size: [0.92, 0.2, 0.62], kind: 'ldo' },
  { partNumber: 'RC0402JR-0710KL', label: 'R1–R12 · 0402', pos: [1.95, 0.16, -0.95], size: [0.68, 0.12, 0.36], kind: 'res' },
  { partNumber: 'CC0603KRX7R9BB104', label: 'C1–C8 · 0603', pos: [1.95, 0.17, 0.92], size: [0.76, 0.14, 0.42], kind: 'cap' },
  { partNumber: 'LED-0603-GRN-525', label: 'D1 · LED 0603', pos: [3.05, 0.18, 0], size: [0.52, 0.16, 0.34], kind: 'led' },
];

function statusHex(status: KittingStatus | undefined, isDark: boolean): number {
  if (status === 'shortage') return isDark ? 0xf06e60 : 0xb5372b;
  if (status === 'low-buffer') return isDark ? 0xe2964f : 0xa95721;
  return isDark ? 0x2ec4b6 : 0x0b6b61;
}

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function Pcb3DViewer({
  lines,
  selectedPart,
  locale,
  theme,
  onSelectPart,
}: Pcb3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<PcbViewMode>('assembly');
  const [webglFailed] = useState<boolean>(() => !supportsWebGL());
  const [placingIndex, setPlacingIndex] = useState<number>(0);

  const modeRef = useRef<PcbViewMode>(mode);
  const selectedRef = useRef<string | null>(selectedPart);
  const onSelectRef = useRef(onSelectPart);

  const lineMap = useMemo(() => {
    const map = new Map<string, ReconciledBomLine>();
    for (const line of lines) {
      map.set(line.partNumber, line);
    }
    return map;
  }, [lines]);

  const lineMapRef = useRef(lineMap);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    selectedRef.current = selectedPart;
  }, [selectedPart]);

  useEffect(() => {
    onSelectRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    lineMapRef.current = lineMap;
  }, [lineMap]);

  useEffect(() => {
    if (webglFailed) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const isDark = theme === 'dark';
    const scene = new THREE.Scene();

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0, 6.2, 7.6);
    camera.lookAt(0, 0, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio Lighting (Warm key + cool rim — refined industrial hardware feel)
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.72 : 0.92);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff7eb, isDark ? 1.55 : 1.35);
    keyLight.position.set(5, 9, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(isDark ? 0x2ec4b6 : 0x0b6b61, isDark ? 0.85 : 0.45);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Pivot Group for smooth interactive drag-to-orbit
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    // Custom GLSL FR-4 PCB Substrate with Copper Bus & X-Ray Scanline
    const boardUniforms = {
      uTime: { value: 0 },
      uXray: { value: 0 },
      uBaseColor: { value: new THREE.Color(isDark ? 0x102826 : 0x163834) },
      uTraceColor: { value: new THREE.Color(isDark ? 0x2ec4b6 : 0x39b8aa) },
      uCopperColor: { value: new THREE.Color(isDark ? 0xe2964f : 0xd68438) },
    };

    const pcbGeo = new THREE.BoxGeometry(7.8, 0.22, 4.4);
    const pcbMat = new THREE.ShaderMaterial({
      vertexShader: pcbVertShader,
      fragmentShader: pcbFragShader,
      uniforms: boardUniforms,
      transparent: true,
    });
    const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
    boardGroup.add(pcbMesh);

    // Brushed Copper Board Edge Trim & Corner Fiducial Mounting Holes
    const copperMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xe2964f : 0xc07232,
      metalness: 0.78,
      roughness: 0.28,
    });
    const solderMat = new THREE.MeshStandardMaterial({
      color: 0xd8dee4,
      metalness: 0.85,
      roughness: 0.22,
    });

    const cornerCoords: Array<[number, number]> = [
      [-3.55, -1.85],
      [3.55, -1.85],
      [-3.55, 1.85],
      [3.55, 1.85],
    ];
    const ringGeo = new THREE.TorusGeometry(0.18, 0.045, 10, 24);
    for (const [cx, cz] of cornerCoords) {
      const fiducial = new THREE.Mesh(ringGeo, copperMat);
      fiducial.rotation.x = Math.PI / 2;
      fiducial.position.set(cx, 0.125, cz);
      boardGroup.add(fiducial);
    }

    // 45-degree raised copper trace buses on top surface
    const traceLines: Array<Array<[number, number]>> = [
      [[-2.75, 0], [-1.35, 0], [-0.8, 0]],
      [[-1.85, -0.78], [-1.2, -0.35], [-0.75, -0.35]],
      [[0.78, -0.35], [1.32, -0.95], [1.62, -0.95]],
      [[0.78, 0.35], [1.32, 0.92], [1.6, 0.92]],
      [[0.78, 0], [2.75, 0]],
    ];
    for (const polyline of traceLines) {
      for (let i = 0; i < polyline.length - 1; i += 1) {
        const [x1, z1] = polyline[i];
        const [x2, z2] = polyline[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.018, 0.055), copperMat);
        seg.position.set((x1 + x2) / 2, 0.118, (z1 + z2) / 2);
        seg.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        boardGroup.add(seg);
      }
    }

    // Build Interactive 3D SMD Components
    const interactiveMeshes: THREE.Object3D[] = [];
    const componentEntries: Array<{
      spec: ComponentPlacement;
      group: THREE.Group;
      ringMat: THREE.MeshBasicMaterial;
      baseY: number;
    }> = [];

    for (const spec of LAYOUT_SPECS) {
      const compGroup = new THREE.Group();
      compGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      compGroup.userData.partNumber = spec.partNumber;

      const bodyColor =
        spec.kind === 'usbc'
          ? 0xbfc7cf
          : spec.kind === 'cap'
            ? 0xb5834b
            : spec.kind === 'led'
              ? 0x2ec4b6
              : 0x1d2227;

      const bodyMat = new THREE.MeshStandardMaterial({
        color: bodyColor,
        metalness: spec.kind === 'usbc' ? 0.85 : 0.25,
        roughness: spec.kind === 'usbc' ? 0.24 : 0.45,
        emissive: spec.kind === 'led' ? new THREE.Color(0x0b6b61) : new THREE.Color(0x000000),
        emissiveIntensity: spec.kind === 'led' ? 0.45 : 0,
      });

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]),
        bodyMat,
      );
      body.userData.partNumber = spec.partNumber;
      compGroup.add(body);
      interactiveMeshes.push(body);

      // Detailed metallic terminals / leads per package type
      if (spec.kind === 'mcu') {
        const pinGeo = new THREE.BoxGeometry(0.06, 0.05, 0.16);
        for (let p = -5; p <= 5; p += 1) {
          const offset = p * 0.12;
          const north = new THREE.Mesh(pinGeo, solderMat);
          north.position.set(offset, -0.06, -spec.size[2] / 2 - 0.06);
          const south = north.clone();
          south.position.z = spec.size[2] / 2 + 0.06;
          compGroup.add(north, south);

          const east = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), solderMat);
          east.position.set(spec.size[0] / 2 + 0.06, -0.06, offset);
          const west = east.clone();
          west.position.x = -spec.size[0] / 2 - 0.06;
          compGroup.add(east, west);
        }
        // Pin-1 copper dot
        const pin1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), copperMat);
        pin1.position.set(-0.52, spec.size[1] / 2 + 0.015, -0.52);
        compGroup.add(pin1);
      } else if (spec.kind === 'res' || spec.kind === 'cap' || spec.kind === 'led') {
        const capGeo = new THREE.BoxGeometry(0.14, spec.size[1] + 0.01, spec.size[2] + 0.01);
        const leftEnd = new THREE.Mesh(capGeo, solderMat);
        leftEnd.position.x = -spec.size[0] / 2 + 0.05;
        const rightEnd = leftEnd.clone();
        rightEnd.position.x = spec.size[0] / 2 - 0.05;
        compGroup.add(leftEnd, rightEnd);
      } else if (spec.kind === 'ldo') {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.22), solderMat);
        tab.position.set(0, -0.05, -spec.size[2] / 2 - 0.09);
        compGroup.add(tab);
      }

      // Status / Selection indicator footprint frame on PCB surface
      const ringGeoFoot = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(spec.size[0] + 0.22, 0.02, spec.size[2] + 0.22),
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: statusHex(lineMapRef.current.get(spec.partNumber)?.status, isDark),
      });
      const frame = new THREE.LineSegments(ringGeoFoot, ringMat);
      frame.position.y = -spec.size[1] / 2 + 0.02;
      compGroup.add(frame);

      boardGroup.add(compGroup);
      componentEntries.push({ spec, group: compGroup, ringMat, baseY: spec.pos[1] });
    }

    // 3D SMT Pick-and-Place Vacuum Nozzle Head (visible in pick-place simulation mode)
    const gantryGroup = new THREE.Group();
    const nozzleShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.06, 1.35, 16),
      solderMat,
    );
    nozzleShaft.position.y = 0.68;
    const nozzleCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.34, 20),
      copperMat,
    );
    nozzleCollar.position.y = 1.15;
    gantryGroup.add(nozzleShaft, nozzleCollar);
    gantryGroup.visible = false;
    boardGroup.add(gantryGroup);

    // Interactive Drag-to-Orbit & Raycasting
    let targetRotX = 0.14;
    let targetRotY = -0.26;
    let currentRotX = targetRotX;
    let currentRotY = targetRotY;
    let dragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      dragDistance = 0;
      prevX = event.clientX;
      prevY = event.clientY;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - prevX;
      const dy = event.clientY - prevY;
      dragDistance += Math.hypot(dx, dy);
      prevX = event.clientX;
      prevY = event.clientY;
      targetRotY += dx * 0.0075;
      targetRotX = Math.max(-0.48, Math.min(0.55, targetRotX + dy * 0.006));
    };

    const onPointerUp = (event: PointerEvent) => {
      const wasClick = dragging && dragDistance < 6;
      dragging = false;
      if (!wasClick) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      const part = hits[0]?.object?.userData?.partNumber as string | undefined;
      if (part) {
        soundEngine.play('click');
        onSelectRef.current(part);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastPlacedIdx = -1;
    const clock = new THREE.Clock();

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      boardUniforms.uTime.value = elapsed;

      const targetXray = modeRef.current === 'xray' ? 1 : 0;
      boardUniforms.uXray.value += (targetXray - boardUniforms.uXray.value) * 0.1;

      if (!dragging && !reducedMotion) {
        targetRotY += 0.0014;
      }

      currentRotX += (targetRotX - currentRotX) * 0.09;
      currentRotY += (targetRotY - currentRotY) * 0.09;
      boardGroup.rotation.x = currentRotX;
      boardGroup.rotation.y = currentRotY;

      const isPickPlace = modeRef.current === 'pick-place';
      gantryGroup.visible = isPickPlace;

      // Cycle Pick-and-Place head across the 6 SMD components every 1.45 seconds
      const cycleDuration = 1.45;
      const rawStep = (elapsed / cycleDuration) % componentEntries.length;
      const activeStep = Math.floor(rawStep);
      const stepPhase = rawStep - activeStep;

      if (isPickPlace && activeStep !== lastPlacedIdx) {
        lastPlacedIdx = activeStep;
        setPlacingIndex(activeStep);
        soundEngine.play('pip');
      }

      for (let i = 0; i < componentEntries.length; i += 1) {
        const entry = componentEntries[i];
        const status = lineMapRef.current.get(entry.spec.partNumber)?.status;
        const isSelected = selectedRef.current === entry.spec.partNumber;
        entry.ringMat.color.setHex(
          isSelected ? (isDark ? 0xffffff : 0x141513) : statusHex(status, isDark),
        );

        if (isPickPlace) {
          if (i < activeStep) {
            entry.group.position.y = entry.baseY;
          } else if (i === activeStep) {
            const lift = stepPhase < 0.55 ? 1.1 * (1 - stepPhase / 0.55) : 0;
            entry.group.position.y = entry.baseY + lift;
            gantryGroup.position.set(
              entry.spec.pos[0],
              entry.baseY + lift + entry.spec.size[1] / 2 + 0.04,
              entry.spec.pos[2],
            );
          } else {
            entry.group.position.y = entry.baseY + 1.15;
          }
        } else {
          const hoverLift = isSelected ? 0.16 + Math.sin(elapsed * 4) * 0.03 : 0;
          entry.group.position.y += (entry.baseY + hoverLift - entry.group.position.y) * 0.14;
        }
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.dispose();
      pcbGeo.dispose();
      pcbMat.dispose();
    };
  }, [theme, webglFailed]);

  const activeSpec =
    LAYOUT_SPECS.find((s) => s.partNumber === selectedPart) ?? LAYOUT_SPECS[0];
  const activeLine = lineMap.get(activeSpec.partNumber);

  const handleModeChange = (next: PcbViewMode) => {
    soundEngine.play('switch');
    setMode(next);
  };

  return (
    <div className="pcb3d-stage">
      <div className="pcb3d-toolbar">
        <div className="pcb3d-title-wrap">
          <span className="pcb3d-badge">WEBGL · GLSL 3D TWIN</span>
          <span className="pcb3d-sub">
            {pick(
              locale,
              'Kéo để xoay bo mạch · Click linh kiện để kiểm tra tồn kho',
              'Drag to orbit PCB · Click any SMD component to inspect stock',
              '拖拽旋转 3D 电路板 · 点击贴片元件同步联动下方库存行',
            )}
          </span>
        </div>

        <div className="segmented" role="tablist" aria-label="3D PCB inspection mode">
          <button
            id="pcb-mode-assembly"
            type="button"
            role="tab"
            aria-selected={mode === 'assembly'}
            className="segmented-btn"
            onClick={() => handleModeChange('assembly')}
          >
            {pick(locale, 'Lắp ráp 3D', 'Assembly 3D', '3D 贴装视图')}
          </button>
          <button
            id="pcb-mode-xray"
            type="button"
            role="tab"
            aria-selected={mode === 'xray'}
            className="segmented-btn"
            onClick={() => handleModeChange('xray')}
          >
            {pick(locale, 'X-Ray Đồng', 'Copper X-Ray', '铜箔 X 光透视')}
          </button>
          <button
            id="pcb-mode-pickplace"
            type="button"
            role="tab"
            aria-selected={mode === 'pick-place'}
            className="segmented-btn"
            onClick={() => handleModeChange('pick-place')}
          >
            {pick(locale, 'Mô phỏng Gắp-Đặt', 'Pick & Place Sim', '贴片机仿真')}
          </button>
        </div>
      </div>

      <div className="pcb3d-viewport-wrap">
        {!webglFailed ? (
          <div ref={mountRef} className="pcb3d-canvas-host" aria-label="Interactive 3D SMT PCB assembly" />
        ) : (
          <div className="pcb3d-fallback">
            <p className="pcb3d-sub">WebGL fallback mode — select a component chip below to inspect.</p>
          </div>
        )}

        {/* Quick Component Chip Selector HUD */}
        <div className="pcb3d-hud">
          <div className="pcb3d-hud-info">
            <span className="pcb3d-hud-part">{activeSpec.partNumber}</span>
            <span className="pcb3d-hud-meta">
              {activeSpec.label}
              {activeLine ? ` · ${activeLine.feederSlot} · ${activeLine.coveragePct}%` : ''}
              {mode === 'pick-place'
                ? ` · ${pick(locale, 'Đang gắp:', 'Placing:', '正在贴装：')} ${LAYOUT_SPECS[placingIndex]?.label}`
                : ''}
            </span>
          </div>

          <div className="pcb3d-chip-strip">
            {LAYOUT_SPECS.map((spec) => {
              const st = lineMap.get(spec.partNumber)?.status ?? 'ready';
              return (
                <button
                  key={spec.partNumber}
                  type="button"
                  className="pcb3d-chip"
                  data-selected={activeSpec.partNumber === spec.partNumber}
                  data-status={st}
                  onClick={() => {
                    soundEngine.play('click');
                    onSelectPart(spec.partNumber);
                  }}
                >
                  {spec.label.split(' · ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

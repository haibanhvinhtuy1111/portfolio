import { useEffect, useRef } from 'react';
import type { Theme } from '../types/portfolio.ts';

interface PcbTraceCanvasProps {
  theme: Theme;
  captionRight: string;
}

interface TracePath {
  points: Array<[number, number]>;
  speed: number;
  offset: number;
  copper?: boolean;
}

// Normalized coordinates (0..1) modeling a clean 45-degree routed SMT control board
const TRACES: TracePath[] = [
  { points: [[0.06, 0.24], [0.22, 0.24], [0.29, 0.36], [0.43, 0.36]], speed: 0.28, offset: 0.0 },
  { points: [[0.06, 0.44], [0.24, 0.44], [0.29, 0.48], [0.43, 0.48]], speed: 0.22, offset: 0.32, copper: true },
  { points: [[0.06, 0.72], [0.26, 0.72], [0.34, 0.6], [0.43, 0.6]], speed: 0.26, offset: 0.68 },
  { points: [[0.57, 0.36], [0.71, 0.36], [0.78, 0.24], [0.93, 0.24]], speed: 0.3, offset: 0.14 },
  { points: [[0.57, 0.5], [0.73, 0.5], [0.8, 0.58], [0.93, 0.58]], speed: 0.24, offset: 0.52, copper: true },
  { points: [[0.57, 0.64], [0.68, 0.64], [0.75, 0.78], [0.93, 0.78]], speed: 0.21, offset: 0.84 },
];

const SMD_PADS: Array<{ x: number; y: number; w: number; h: number; label: string }> = [
  { x: 0.12, y: 0.16, w: 0.075, h: 0.16, label: 'R04' },
  { x: 0.12, y: 0.64, w: 0.075, h: 0.16, label: 'C12' },
  { x: 0.82, y: 0.16, w: 0.08, h: 0.16, label: 'U02' },
  { x: 0.82, y: 0.7, w: 0.08, h: 0.16, label: 'J01' },
];

function pointAlongPath(pts: Array<[number, number]>, t: number): [number, number] {
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }

  let target = t * total;
  for (let i = 0; i < segLengths.length; i += 1) {
    if (target <= segLengths[i] || i === segLengths.length - 1) {
      const ratio = segLengths[i] > 0 ? target / segLengths[i] : 0;
      return [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * ratio,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ratio,
      ];
    }
    target -= segLengths[i];
  }
  return pts[0];
}

export function PcbTraceCanvas({ theme, captionRight }: PcbTraceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0.5, y: 0.5, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDark = theme === 'dark';

    const colors = isDark
      ? {
          trace: 'rgba(242, 240, 232, 0.14)',
          accent: '#2EC4B6',
          accentGlow: 'rgba(46, 196, 182, 0.32)',
          copper: '#E2964F',
          pad: 'rgba(242, 240, 232, 0.22)',
          icFill: '#182026',
          icStroke: 'rgba(46, 196, 182, 0.45)',
          label: 'rgba(242, 240, 232, 0.55)',
          via: '#0D1012',
        }
      : {
          trace: 'rgba(20, 21, 19, 0.13)',
          accent: '#0B6B61',
          accentGlow: 'rgba(11, 107, 97, 0.22)',
          copper: '#A95721',
          pad: 'rgba(20, 21, 19, 0.2)',
          icFill: '#FDFCF9',
          icStroke: 'rgba(11, 107, 97, 0.45)',
          label: 'rgba(20, 21, 19, 0.54)',
          via: '#F5F3EE',
        };

    let width = 320;
    let height = 148;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(220, rect.width);
      height = Math.max(120, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timestamp: number) => {
      const seconds = timestamp * 0.001;
      ctx.clearRect(0, 0, width, height);

      // Draw corner alignment fiducials (authentic SMT optical targets)
      const fiducials: Array<[number, number]> = [
        [14, 14],
        [width - 14, 14],
        [14, height - 14],
        [width - 14, height - 14],
      ];
      ctx.strokeStyle = colors.trace;
      ctx.lineWidth = 1;
      for (const [fx, fy] of fiducials) {
        ctx.beginPath();
        ctx.arc(fx, fy, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, fy, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = colors.copper;
        ctx.fill();
      }

      // Draw copper/emerald 45-degree routed traces + animated signal pulses
      for (const trace of TRACES) {
        const scaled = trace.points.map<[number, number]>(([nx, ny]) => [nx * width, ny * height]);

        // Pointer proximity subtly boosts trace clarity
        let boosted = false;
        if (pointerRef.current.active) {
          const px = pointerRef.current.x * width;
          const py = pointerRef.current.y * height;
          for (const [tx, ty] of scaled) {
            if (Math.hypot(px - tx, py - ty) < 58) {
              boosted = true;
              break;
            }
          }
        }

        ctx.beginPath();
        ctx.moveTo(scaled[0][0], scaled[0][1]);
        for (let i = 1; i < scaled.length; i += 1) {
          ctx.lineTo(scaled[i][0], scaled[i][1]);
        }
        ctx.strokeStyle = boosted ? (trace.copper ? colors.copper : colors.accent) : colors.trace;
        ctx.lineWidth = boosted ? 1.7 : 1.25;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Via pads at trace endpoints
        for (const [vx, vy] of [scaled[0], scaled[scaled.length - 1]]) {
          ctx.beginPath();
          ctx.arc(vx, vy, 3, 0, Math.PI * 2);
          ctx.fillStyle = trace.copper ? colors.copper : colors.accent;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(vx, vy, 1.3, 0, Math.PI * 2);
          ctx.fillStyle = colors.via;
          ctx.fill();
        }

        // Moving signal pulse along trace
        const phase = reducedMotion ? trace.offset : (seconds * trace.speed + trace.offset) % 1;
        const [sx, sy] = pointAlongPath(scaled, phase);
        ctx.beginPath();
        ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = trace.copper ? 'rgba(226, 150, 79, 0.25)' : colors.accentGlow;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = trace.copper ? colors.copper : colors.accent;
        ctx.fill();
      }

      // Draw SMD passive footprints
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pad of SMD_PADS) {
        const px = pad.x * width;
        const py = pad.y * height;
        const pw = pad.w * width;
        const ph = pad.h * height;

        ctx.fillStyle = colors.icFill;
        ctx.strokeStyle = colors.pad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = colors.label;
        ctx.fillText(pad.label, px + pw / 2, py + ph / 2);
      }

      // Draw central QFP MCU footprint ("SMT × DEV")
      const icW = width * 0.16;
      const icH = height * 0.48;
      const icX = width * 0.5 - icW / 2;
      const icY = height * 0.5 - icH / 2;

      ctx.fillStyle = colors.icFill;
      ctx.strokeStyle = colors.icStroke;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(icX, icY, icW, icH, 5);
      ctx.fill();
      ctx.stroke();

      // Pin 1 orientation dot
      ctx.beginPath();
      ctx.arc(icX + 7, icY + 7, 2, 0, Math.PI * 2);
      ctx.fillStyle = colors.copper;
      ctx.fill();

      ctx.fillStyle = colors.accent;
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText('MCU', width * 0.5, height * 0.5 - 6);
      ctx.fillStyle = colors.label;
      ctx.font = '500 8px "JetBrains Mono", monospace';
      ctx.fillText('SMT·04', width * 0.5, height * 0.5 + 8);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    rafId = window.requestAnimationFrame(drawFrame);

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [theme]);

  return (
    <div className="pcb-plate">
      <div className="pcb-plate-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="pcb-plate-canvas"
          aria-label="Interactive SMT PCB copper trace visualization"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            pointerRef.current = {
              x: (event.clientX - rect.left) / rect.width,
              y: (event.clientY - rect.top) / rect.height,
              active: true,
            };
          }}
          onPointerLeave={() => {
            pointerRef.current.active = false;
          }}
        />
      </div>
      <div className="pcb-plate-caption">
        <span>
          <strong>PCB-04</strong> · 45° TRACE ROUTER
        </span>
        <span>{captionRight}</span>
      </div>
    </div>
  );
}

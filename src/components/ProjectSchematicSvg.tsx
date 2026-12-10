import type { ProjectSchematic } from '../types/portfolio.ts';

interface ProjectSchematicSvgProps {
  variant: ProjectSchematic;
  compact?: boolean;
}

export function ProjectSchematicSvg({ variant, compact = false }: ProjectSchematicSvgProps) {
  const height = compact ? 86 : 112;

  switch (variant) {
    case 'payroll-wave':
      return (
        <svg viewBox="0 0 360 92" width="100%" height={height} fill="none" aria-hidden="true">
          <line x1="16" y1="74" x2="344" y2="74" stroke="var(--border-medium)" strokeWidth="1" />
          <line x1="16" y1="44" x2="344" y2="44" stroke="var(--border-hairline)" strokeDasharray="3 4" />
          <rect x="28" y="48" width="18" height="26" rx="3" fill="var(--bg-subtle)" />
          <rect x="58" y="34" width="18" height="40" rx="3" fill="var(--bg-subtle)" />
          <rect x="88" y="40" width="18" height="34" rx="3" fill="var(--bg-subtle)" />
          <rect x="118" y="24" width="18" height="50" rx="3" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
          <rect x="148" y="32" width="18" height="42" rx="3" fill="var(--bg-subtle)" />
          <rect x="178" y="18" width="18" height="56" rx="3" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
          <rect x="208" y="28" width="18" height="46" rx="3" fill="var(--bg-subtle)" />
          <path
            d="M37 46 L67 31 L97 38 L127 21 L157 29 L187 15 L217 25 L258 19 L298 14 L334 22"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="187" cy="15" r="3.5" fill="var(--copper)" />
          <circle cx="298" cy="14" r="3.5" fill="var(--accent)" />
          <text x="252" y="54" fill="var(--ink-muted)" fontSize="9.5" fontFamily="var(--font-mono)">
            OT 1.5x · 2.0x
          </text>
          <text x="252" y="67" fill="var(--accent-ink)" fontSize="10" fontWeight="600" fontFamily="var(--font-mono)">
            CHART.JS / PWA
          </text>
        </svg>
      );

    case 'shift-matrix':
      return (
        <svg viewBox="0 0 360 92" width="100%" height={height} fill="none" aria-hidden="true">
          <text x="16" y="19" fill="var(--ink-muted)" fontSize="9" fontFamily="var(--font-mono)">
            DAY SHIFT
          </text>
          <text x="16" y="49" fill="var(--ink-muted)" fontSize="9" fontFamily="var(--font-mono)">
            NIGHT +30%
          </text>
          <text x="16" y="79" fill="var(--ink-muted)" fontSize="9" fontFamily="var(--font-mono)">
            LOCAL SYNC
          </text>
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
            <g key={idx} transform={`translate(${94 + idx * 36}, 0)`}>
              <rect
                x="0"
                y="8"
                width="26"
                height="16"
                rx="3"
                fill={idx === 2 || idx === 5 ? 'var(--accent-soft)' : 'var(--bg-subtle)'}
                stroke={idx === 2 || idx === 5 ? 'var(--accent)' : 'var(--border-hairline)'}
              />
              <rect
                x="0"
                y="38"
                width="26"
                height="16"
                rx="3"
                fill={idx === 1 || idx === 3 || idx === 4 ? 'var(--copper-soft)' : 'var(--bg-subtle)'}
                stroke={idx === 1 || idx === 3 || idx === 4 ? 'var(--copper)' : 'var(--border-hairline)'}
              />
              <rect
                x="0"
                y="68"
                width="26"
                height="14"
                rx="3"
                fill={idx < 5 ? 'var(--accent-soft)' : 'var(--bg-subtle)'}
              />
            </g>
          ))}
        </svg>
      );

    case 'lecture-tree':
      return (
        <svg viewBox="0 0 360 92" width="100%" height={height} fill="none" aria-hidden="true">
          <rect x="16" y="28" width="94" height="36" rx="7" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <text x="27" y="44" fill="var(--ink-primary)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
            TELEGRAM
          </text>
          <text x="27" y="56" fill="var(--ink-muted)" fontSize="8.5" fontFamily="var(--font-mono)">
            GramJS Feed
          </text>
          <path d="M110 46 H148" stroke="var(--accent)" strokeWidth="1.6" strokeDasharray="3 3" />
          <rect x="148" y="24" width="84" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" />
          <text x="161" y="44" fill="var(--accent-ink)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
            /api/files
          </text>
          <text x="161" y="57" fill="var(--ink-secondary)" fontSize="8.5" fontFamily="var(--font-mono)">
            Serverless
          </text>
          <path d="M232 46 H260 M260 22 V70 M260 22 H276 M260 46 H276 M260 70 H276" stroke="var(--border-strong)" strokeWidth="1.4" />
          <rect x="276" y="12" width="68" height="20" rx="4" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <rect x="276" y="36" width="68" height="20" rx="4" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <rect x="276" y="60" width="68" height="20" rx="4" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <text x="285" y="25" fill="var(--ink-secondary)" fontSize="8.5" fontFamily="var(--font-mono)">
            PDF · 01
          </text>
          <text x="285" y="49" fill="var(--ink-secondary)" fontSize="8.5" fontFamily="var(--font-mono)">
            MP4 · 02
          </text>
          <text x="285" y="73" fill="var(--copper)" fontSize="8.5" fontFamily="var(--font-mono)">
            SEARCH
          </text>
        </svg>
      );

    case 'stream-pipeline':
      return (
        <svg viewBox="0 0 360 92" width="100%" height={height} fill="none" aria-hidden="true">
          <rect x="16" y="14" width="118" height="64" rx="8" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <polygon points="68,36 68,56 86,46" fill="var(--accent)" />
          <rect x="28" y="64" width="94" height="4" rx="2" fill="var(--bg-subtle)" />
          <rect x="28" y="64" width="58" height="4" rx="2" fill="var(--copper)" />
          <path d="M134 46 H166" stroke="var(--accent)" strokeWidth="1.6" />
          <rect x="166" y="18" width="84" height="56" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" />
          <text x="178" y="41" fill="var(--accent-ink)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
            NEXT 14
          </text>
          <text x="178" y="55" fill="var(--ink-secondary)" fontSize="8.5" fontFamily="var(--font-mono)">
            App Router
          </text>
          <path d="M250 46 H276" stroke="var(--border-strong)" strokeWidth="1.5" />
          <rect x="276" y="18" width="68" height="24" rx="5" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <rect x="276" y="50" width="68" height="24" rx="5" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <text x="287" y="33" fill="var(--ink-primary)" fontSize="8.5" fontFamily="var(--font-mono)">
            HLS.JS
          </text>
          <text x="284" y="65" fill="var(--copper)" fontSize="8.5" fontFamily="var(--font-mono)">
            REST API
          </text>
        </svg>
      );

    case 'bom-engine':
      return (
        <svg viewBox="0 0 360 92" width="100%" height={height} fill="none" aria-hidden="true">
          <rect x="14" y="14" width="92" height="26" rx="5" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <text x="24" y="30" fill="var(--ink-primary)" fontSize="9" fontFamily="var(--font-mono)">
            BOM.XLSX
          </text>
          <rect x="14" y="52" width="92" height="26" rx="5" fill="var(--bg-surface)" stroke="var(--border-medium)" />
          <text x="24" y="68" fill="var(--ink-primary)" fontSize="9" fontFamily="var(--font-mono)">
            REEL STOCK
          </text>
          <path d="M106 27 H132 L144 42 H154 M106 65 H132 L144 50 H154" stroke="var(--accent)" strokeWidth="1.5" />
          <rect x="154" y="22" width="98" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" />
          <text x="166" y="42" fill="var(--accent-ink)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
            PYTHON + AHK
          </text>
          <text x="166" y="56" fill="var(--ink-secondary)" fontSize="8.5" fontFamily="var(--font-mono)">
            +1.5% Attrition
          </text>
          <path d="M252 46 H276" stroke="var(--copper)" strokeWidth="1.6" />
          <rect x="276" y="16" width="70" height="24" rx="5" fill="var(--accent-soft)" />
          <text x="288" y="31" fill="var(--accent-ink)" fontSize="8.5" fontWeight="600" fontFamily="var(--font-mono)">
            KIT OK
          </text>
          <rect x="276" y="50" width="70" height="24" rx="5" fill="var(--danger-soft)" />
          <text x="284" y="65" fill="var(--danger)" fontSize="8.5" fontWeight="600" fontFamily="var(--font-mono)">
            SHORTAGE
          </text>
        </svg>
      );
  }
}

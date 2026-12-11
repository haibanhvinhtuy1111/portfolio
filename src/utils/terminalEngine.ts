import type { BomSampleData, Locale, ProfileData, ProjectItem, Theme } from '../types/portfolio.ts';
import { reconcileBom } from './bomReconciler.ts';

export interface TerminalSideEffect {
  type: 'set-locale' | 'set-theme' | 'set-sfx' | 'open-project' | 'open-cv' | 'open-ai' | 'jump' | 'clear';
  value?: string;
}

export interface TerminalCommandResult {
  lines: string[];
  effect?: TerminalSideEffect;
}

export interface TerminalContext {
  locale: Locale;
  theme: Theme;
  sfxEnabled: boolean;
  profile: ProfileData;
  projects: ProjectItem[];
  bomSample: BomSampleData;
}

export const TERMINAL_COMMANDS = [
  'help',
  'whoami',
  'ls',
  'projects',
  'open',
  'cat profile.json',
  'smt',
  'lang',
  'theme',
  'sfx',
  'cv',
  'ai',
  'clear',
] as const;

export function executeTerminalCommand(
  rawInput: string,
  ctx: TerminalContext,
): TerminalCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) return { lines: [] };

  const parts = trimmed.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  switch (cmd) {
    case 'help':
      return {
        lines: [
          'PHAMNGOCHAI.CV WORKSTATION SHELL v4.0',
          '------------------------------------------------------------',
          '  whoami                   Show engineer summary & focus',
          '  ls / projects            List all 5 shipped projects',
          '  open <id>                Open Case Study (e.g. open haixemphim)',
          '  cat profile.json         Inspect structured profile metadata',
          '  smt [--qty N]            Run SMT BOM reconciler right in shell',
          '  lang <vi|en|zh>          Switch interface language (VI/EN/中文)',
          '  theme <light|dark>       Switch Light / Dark visual theme',
          '  sfx <on|off>             Toggle Web Audio hardware micro-SFX',
          '  cv                       Launch Tailored A4 CV Studio',
          '  ai                       Open AI Engineering Twin copilot',
          '  clear                    Clear terminal buffer',
        ],
      };

    case 'clear':
      return { lines: [], effect: { type: 'clear' } };

    case 'whoami':
      return {
        lines: [
          `${ctx.profile.name} (@${ctx.profile.githubUsername})`,
          `Role:      ${ctx.profile.headline[ctx.locale]}`,
          `Location:  ${ctx.profile.location[ctx.locale]} (GMT+7)`,
          `Languages: VI (Native) · ZH (FDI Work) · EN (Technical Docs)`,
          `Stack:     TypeScript, React, Next.js, Three.js, Rust/WASM, Python, AutoHotkey`,
        ],
      };

    case 'ls':
    case 'projects':
      return {
        lines: [
          'CODE    ID                  CATEGORY                    STACK',
          '------------------------------------------------------------------------',
          ...ctx.projects.map(
            (p) =>
              `${p.code.padEnd(7)} ${p.id.padEnd(19)} ${p.categoryLabel.padEnd(27)} ${p.stack.slice(0, 3).join(', ')}`,
          ),
          '',
          'Tip: run `open haixemphim` or `open smt-automation` to inspect Case Study.',
        ],
      };

    case 'open': {
      const target = (args[0] ?? '').toLowerCase();
      const match = ctx.projects.find(
        (p) => p.id.toLowerCase() === target || p.code.toLowerCase() === target,
      );
      if (!match) {
        return {
          lines: [
            `Project "${target || '(empty)'}" not found.`,
            `Available IDs: ${ctx.projects.map((p) => p.id).join(', ')}`,
          ],
        };
      }
      return {
        lines: [`Opening Case Study drawer for ${match.code} (${match.title[ctx.locale]})...`],
        effect: { type: 'open-project', value: match.id },
      };
    }

    case 'cat': {
      if (args[0] === 'profile.json') {
        return {
          lines: JSON.stringify(
            {
              name: ctx.profile.name,
              domain: ctx.profile.domain,
              github: ctx.profile.githubUsername,
              focus: ctx.profile.meta.focus[ctx.locale],
              domainOps: ctx.profile.meta.domain[ctx.locale],
              languages: ctx.profile.meta.languages[ctx.locale],
            },
            null,
            2,
          ).split('\n'),
        };
      }
      return { lines: ['Supported file: `cat profile.json`'] };
    }

    case 'smt': {
      let qty = ctx.bomSample.defaultBuildQty;
      let attrition = ctx.bomSample.defaultAttritionPct;
      for (let i = 0; i < args.length; i += 1) {
        if (args[i] === '--qty' && args[i + 1]) {
          qty = Math.max(10, Number(args[i + 1]) || qty);
        }
        if (args[i] === '--attrition' && args[i + 1]) {
          attrition = Math.max(0, Number(args[i + 1]) || attrition);
        }
      }
      const res = reconcileBom(ctx.bomSample.components, {
        workOrder: ctx.bomSample.workOrder,
        buildQty: qty,
        attritionPct: attrition,
      });
      return {
        lines: [
          `WO: ${res.workOrder} | Build: ${res.buildQty} pcs | Attrition: +${res.attritionPct}%`,
          `Readiness: ${res.readinessPct}% | Max Buildable: ${res.maxBuildableBoards} pcs | Shortages: ${res.shortageCount}`,
          '------------------------------------------------------------------------',
          'PART NUMBER          FEEDER   REQ       ON-HAND   BALANCE   STATUS',
          ...res.lines.map(
            (line) =>
              `${line.partNumber.padEnd(20)} ${line.feederSlot.padEnd(8)} ${String(line.totalRequired).padEnd(9)} ${String(line.onHandQty).padEnd(9)} ${(line.balance >= 0 ? '+' : '') + String(line.balance).padEnd(9)} ${line.status.toUpperCase()}`,
          ),
        ],
      };
    }

    case 'lang': {
      const next = (args[0] ?? '').toLowerCase();
      if (next === 'vi' || next === 'en' || next === 'zh') {
        return {
          lines: [`Switched locale -> ${next.toUpperCase()}`],
          effect: { type: 'set-locale', value: next },
        };
      }
      return { lines: ['Usage: lang <vi|en|zh>'] };
    }

    case 'theme': {
      const next = (args[0] ?? '').toLowerCase();
      if (next === 'light' || next === 'dark') {
        return {
          lines: [`Switched theme -> ${next}`],
          effect: { type: 'set-theme', value: next },
        };
      }
      return { lines: ['Usage: theme <light|dark>'] };
    }

    case 'sfx': {
      const next = (args[0] ?? '').toLowerCase();
      if (next === 'on' || next === 'off') {
        return {
          lines: [`Hardware micro-SFX -> ${next.toUpperCase()}`],
          effect: { type: 'set-sfx', value: next },
        };
      }
      return { lines: [`Hardware micro-SFX is currently ${ctx.sfxEnabled ? 'ON' : 'OFF'}. Usage: sfx <on|off>`] };
    }

    case 'cv':
      return {
        lines: ['Launching Tailored A4 CV Studio...'],
        effect: { type: 'open-cv' },
      };

    case 'ai':
      return {
        lines: ['Opening AI Engineering Twin copilot...'],
        effect: { type: 'open-ai' },
      };

    default:
      return {
        lines: [`Command not found: "${cmd}". Type \`help\` to list available commands.`],
      };
  }
}

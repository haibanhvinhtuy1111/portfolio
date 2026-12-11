import assert from 'node:assert/strict';
import test from 'node:test';
import bomSampleJson from '../data/bomSample.json' with { type: 'json' };
import profileJson from '../data/profile.json' with { type: 'json' };
import projectsJson from '../data/projects.json' with { type: 'json' };
import type { BomSampleData, ProfileData, ProjectItem } from '../types/portfolio.ts';
import { executeTerminalCommand } from './terminalEngine.ts';

const baseCtx = {
  locale: 'vi' as const,
  theme: 'light' as const,
  sfxEnabled: false,
  profile: profileJson as ProfileData,
  projects: projectsJson as ProjectItem[],
  bomSample: bomSampleJson as BomSampleData,
};

test('executeTerminalCommand runs smt --qty and outputs live reconciliation table', () => {
  const result = executeTerminalCommand('smt --qty 1000 --attrition 2', baseCtx);
  assert.equal(result.lines[0].includes('Build: 1000 pcs'), true);
  assert.equal(result.lines.some((line) => line.includes('USB-C-16P-SMD')), true);
});

test('executeTerminalCommand emits side effects for lang, theme, and open project', () => {
  const langRes = executeTerminalCommand('lang zh', baseCtx);
  assert.deepEqual(langRes.effect, { type: 'set-locale', value: 'zh' });

  const openRes = executeTerminalCommand('open haixemphim', baseCtx);
  assert.deepEqual(openRes.effect, { type: 'open-project', value: 'haixemphim' });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import profileJson from '../data/profile.json' with { type: 'json' };
import projectsJson from '../data/projects.json' with { type: 'json' };
import skillsJson from '../data/skills.json' with { type: 'json' };
import type { ProfileData, ProjectItem, SkillsData } from '../types/portfolio.ts';
import { answerLocally } from './localTwinEngine.ts';

const ctx = {
  profile: profileJson as ProfileData,
  skills: skillsJson as SkillsData,
  projects: projectsJson as ProjectItem[],
  notes: [],
};

test('answerLocally routes Next.js movie project questions with accurate citation', () => {
  const res = answerLocally('Hải dùng gì trong dự án haixemphim?', 'vi', ctx);
  assert.equal(res.engine, 'local');
  assert.match(res.text, /Next\.js/i);
  assert.equal(res.citations[0]?.id, 'haixemphim');
});

test('answerLocally responds in Chinese for SMT FDI questions', () => {
  const res = answerLocally('用中文介绍 SMT 物料经验', 'zh', ctx);
  assert.match(res.text, /SMT/);
  assert.match(res.text, /中文/);
  assert.equal(res.citations.some((c) => c.id === 'smt-lab'), true);
});

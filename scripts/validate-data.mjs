import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(__dirname, '..', 'src', 'data');

function loadJson(filename) {
  const fullPath = resolve(dataDir, filename);
  return JSON.parse(readFileSync(fullPath, 'utf-8'));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[data-validation] ${message}`);
  }
}

function assertLocalized(field, path) {
  assert(
    field && typeof field.vi === 'string' && field.vi.trim().length > 0 && typeof field.en === 'string' && field.en.trim().length > 0,
    `${path} must include non-empty "vi" and "en" strings`
  );
}

const profile = loadJson('profile.json');
const skills = loadJson('skills.json');
const projects = loadJson('projects.json');
const bom = loadJson('bomSample.json');

assert(typeof profile.name === 'string' && profile.name.length > 0, 'profile.name is required');
assertLocalized(profile.headline, 'profile.headline');
assertLocalized(profile.bio, 'profile.bio');
assert(Array.isArray(profile.contacts) && profile.contacts.length >= 2, 'profile.contacts must have at least 2 entries');
assert(Array.isArray(profile.journey) && profile.journey.length >= 2, 'profile.journey must have at least 2 entries');

assert(Array.isArray(skills.pillars) && skills.pillars.length >= 2, 'skills.pillars must have at least 2 pillars');
assert(Array.isArray(skills.languages) && skills.languages.length >= 2, 'skills.languages must have at least 2 entries');

assert(Array.isArray(projects) && projects.length >= 4, 'projects.json must contain projects');
const projectIds = new Set();
for (const project of projects) {
  assert(!projectIds.has(project.id), `Duplicate project id: ${project.id}`);
  projectIds.add(project.id);
  assertLocalized(project.title, `projects[${project.id}].title`);
  assertLocalized(project.description, `projects[${project.id}].description`);
  assert(Array.isArray(project.stack) && project.stack.length > 0, `projects[${project.id}].stack cannot be empty`);
  assert(typeof project.repoUrl === 'string' && project.repoUrl.startsWith('https://'), `projects[${project.id}].repoUrl invalid`);
}

for (const pillar of skills.pillars) {
  for (const tag of pillar.tags) {
    for (const refId of tag.projectIds) {
      assert(projectIds.has(refId), `Skill "${tag.label}" references unknown projectId "${refId}"`);
    }
  }
}

assert(Array.isArray(bom.components) && bom.components.length >= 4, 'bomSample.json must include components');
for (const item of bom.components) {
  assert(item.qtyPerBoard > 0, `BOM item ${item.partNumber} qtyPerBoard must be > 0`);
  assert(item.reelSize > 0, `BOM item ${item.partNumber} reelSize must be > 0`);
}

console.log(
  `[data-validation] OK — verified profile, ${skills.pillars.length} skill pillars, ${projects.length} projects, and ${bom.components.length} BOM components.`
);

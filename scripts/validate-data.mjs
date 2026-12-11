import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const dataDir = resolve(rootDir, 'src', 'data');
const notesDir = resolve(rootDir, 'src', 'content', 'notes');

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
  for (const lang of ['vi', 'en', 'zh']) {
    assert(
      field && typeof field[lang] === 'string' && field[lang].trim().length > 0,
      `${path} must include a non-empty "${lang}" string`,
    );
  }
}

function assertLocalizedList(field, path) {
  for (const lang of ['vi', 'en', 'zh']) {
    assert(
      field && Array.isArray(field[lang]) && field[lang].length > 0,
      `${path} must include a non-empty "${lang}" array`,
    );
  }
}

const profile = loadJson('profile.json');
const skills = loadJson('skills.json');
const projects = loadJson('projects.json');
const bom = loadJson('bomSample.json');

assert(typeof profile.name === 'string' && profile.name.length > 0, 'profile.name is required');
assertLocalized(profile.location, 'profile.location');
assertLocalized(profile.availability, 'profile.availability');
assertLocalized(profile.headline, 'profile.headline');
assertLocalized(profile.bio, 'profile.bio');
assertLocalized(profile.meta.focus, 'profile.meta.focus');
assertLocalized(profile.meta.domain, 'profile.meta.domain');
assertLocalized(profile.meta.languages, 'profile.meta.languages');

assert(Array.isArray(profile.contacts) && profile.contacts.length >= 2, 'profile.contacts must have at least 2 entries');
for (const contact of profile.contacts) {
  assertLocalized(contact.hint, `profile.contacts[${contact.id}].hint`);
}

assert(Array.isArray(profile.journey) && profile.journey.length >= 2, 'profile.journey must have at least 2 entries');
for (const entry of profile.journey) {
  assertLocalized(entry.role, `profile.journey[${entry.id}].role`);
  assertLocalized(entry.context, `profile.journey[${entry.id}].context`);
  assertLocalized(entry.summary, `profile.journey[${entry.id}].summary`);
  assertLocalizedList(entry.highlights, `profile.journey[${entry.id}].highlights`);
}

assert(Array.isArray(skills.pillars) && skills.pillars.length >= 2, 'skills.pillars must have at least 2 pillars');
assert(Array.isArray(skills.languages) && skills.languages.length >= 2, 'skills.languages must have at least 2 entries');
for (const lang of skills.languages) {
  assertLocalized(lang.name, `skills.languages[${lang.code}].name`);
  assertLocalized(lang.level, `skills.languages[${lang.code}].level`);
  assertLocalized(lang.context, `skills.languages[${lang.code}].context`);
}

assert(Array.isArray(projects) && projects.length >= 4, 'projects.json must contain projects');
const projectIds = new Set();
for (const project of projects) {
  assert(!projectIds.has(project.id), `Duplicate project id: ${project.id}`);
  projectIds.add(project.id);
  assertLocalized(project.title, `projects[${project.id}].title`);
  assertLocalized(project.tagline, `projects[${project.id}].tagline`);
  assertLocalized(project.description, `projects[${project.id}].description`);
  assertLocalized(project.role, `projects[${project.id}].role`);
  assertLocalized(project.challenge, `projects[${project.id}].challenge`);
  assertLocalized(project.solution, `projects[${project.id}].solution`);
  assertLocalizedList(project.architecture, `projects[${project.id}].architecture`);
  assertLocalizedList(project.impact, `projects[${project.id}].impact`);
  assert(Array.isArray(project.stack) && project.stack.length > 0, `projects[${project.id}].stack cannot be empty`);
  assert(typeof project.repoUrl === 'string' && project.repoUrl.startsWith('https://'), `projects[${project.id}].repoUrl invalid`);
}

for (const pillar of skills.pillars) {
  assertLocalized(pillar.title, `skills.pillars[${pillar.id}].title`);
  assertLocalized(pillar.description, `skills.pillars[${pillar.id}].description`);
  if (pillar.highlights) {
    assertLocalizedList(pillar.highlights, `skills.pillars[${pillar.id}].highlights`);
  }
  for (const tag of pillar.tags) {
    assertLocalized(tag.note, `skills.tags[${tag.id}].note`);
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

let noteCount = 0;
if (existsSync(notesDir)) {
  const mdFiles = readdirSync(notesDir).filter((file) => file.endsWith('.md'));
  noteCount = mdFiles.length;
  assert(noteCount >= 2, 'src/content/notes must contain at least 2 Markdown engineering notes');
}

console.log(
  `[data-validation] OK — verified VI/EN/ZH profile, ${skills.pillars.length} skill pillars, ${projects.length} projects, ${bom.components.length} BOM components, and ${noteCount} engineering notes.`,
);

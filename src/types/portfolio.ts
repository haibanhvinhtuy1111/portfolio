export type Locale = 'vi' | 'en' | 'zh';
export type Theme = 'light' | 'dark';

export interface LocalizedText {
  vi: string;
  en: string;
  zh: string;
}

export interface LocalizedList {
  vi: string[];
  en: string[];
  zh: string[];
}

export interface MetricItem {
  value: string;
  label: LocalizedText;
  detail: LocalizedText;
}

export interface ContactChannel {
  id: 'email' | 'github' | 'zalo' | 'telegram';
  label: string;
  value: string;
  href: string;
  copyable?: boolean;
  external?: boolean;
  hint: LocalizedText;
}

export interface JourneyEntry {
  id: string;
  period: string;
  track: 'engineering' | 'smt' | 'product';
  role: LocalizedText;
  context: LocalizedText;
  summary: LocalizedText;
  highlights: LocalizedList;
}

export interface ProfileData {
  name: string;
  monogram: string;
  domain: string;
  githubUsername: string;
  avatarUrl: string;
  location: LocalizedText;
  timezone: string;
  availability: LocalizedText;
  headline: LocalizedText;
  bio: LocalizedText;
  meta: {
    focus: LocalizedText;
    domain: LocalizedText;
    languages: LocalizedText;
    domainUrl: string;
  };
  metrics: MetricItem[];
  journey: JourneyEntry[];
  contacts: ContactChannel[];
}

export interface SkillTag {
  id: string;
  label: string;
  projectIds: string[];
  note: LocalizedText;
}

export interface SkillPillar {
  id: string;
  index: string;
  eyebrow: string;
  title: LocalizedText;
  description: LocalizedText;
  highlights?: LocalizedList;
  tags: SkillTag[];
}

export interface LanguageProficiency {
  code: string;
  name: LocalizedText;
  level: LocalizedText;
  percent: number;
  context: LocalizedText;
}

export interface SkillsData {
  pillars: SkillPillar[];
  languages: LanguageProficiency[];
}

export type ProjectCategory = 'webapp' | 'automation';
export type ProjectSchematic =
  | 'payroll-wave'
  | 'shift-matrix'
  | 'lecture-tree'
  | 'stream-pipeline'
  | 'bom-engine';

export interface ProjectItem {
  id: string;
  code: string;
  category: ProjectCategory;
  categoryLabel: string;
  schematic: ProjectSchematic;
  featured?: boolean;
  year: string;
  title: LocalizedText;
  tagline: LocalizedText;
  description: LocalizedText;
  role: LocalizedText;
  challenge: LocalizedText;
  solution: LocalizedText;
  architecture: LocalizedList;
  impact: LocalizedList;
  stack: string[];
  demoUrl?: string;
  repoUrl: string;
  repoName?: string;
}

export interface BomLineInput {
  partNumber: string;
  description: string;
  package: string;
  feederSlot: string;
  qtyPerBoard: number;
  onHandQty: number;
  reelSize: number;
}

export interface BomSampleData {
  workOrder: string;
  line: string;
  boardRevision: string;
  defaultBuildQty: number;
  defaultAttritionPct: number;
  components: BomLineInput[];
}

export type KittingStatus = 'ready' | 'low-buffer' | 'shortage';

export interface ReconciledBomLine extends BomLineInput {
  baseRequired: number;
  attritionAllowance: number;
  totalRequired: number;
  balance: number;
  reelsNeeded: number;
  coveragePct: number;
  status: KittingStatus;
}

export interface BomSummary {
  workOrder: string;
  buildQty: number;
  attritionPct: number;
  totalParts: number;
  readyCount: number;
  lowBufferCount: number;
  shortageCount: number;
  readinessPct: number;
  maxBuildableBoards: number;
  lines: ReconciledBomLine[];
}

export interface GitHubRepoStats {
  publicRepos: number;
  latestPush: string | null;
  topLanguages: Array<{ name: string; count: number }>;
  repoUpdatedAt: Record<string, string>;
  source: 'live' | 'fallback';
}

export interface EngineeringNote {
  slug: string;
  code: string;
  publishedAt: string;
  readMinutes: number;
  tags: string[];
  title: LocalizedText;
  summary: LocalizedText;
  bodyMarkdown: string;
}

export interface ContactSubmission {
  name: string;
  contact: string;
  topic: 'software' | 'automation' | 'smt' | 'other';
  message: string;
  companyWebsite?: string;
  locale?: Locale;
}

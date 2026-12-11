import noteMesAhk from '../content/notes/mes-autohotkey-ergonomics.md?raw';
import notePayrollPwa from '../content/notes/offline-first-payroll-pwa.md?raw';
import noteSmtPython from '../content/notes/smt-bom-reconciliation-python.md?raw';
import type { EngineeringNote } from '../types/portfolio.ts';
import { parseFrontmatter } from '../utils/markdown.ts';

function buildNote(rawMarkdown: string): EngineeringNote {
  const { meta, body } = parseFrontmatter(rawMarkdown);
  return {
    slug: meta.slug ?? 'note',
    code: meta.code ?? 'NOTE',
    publishedAt: meta.publishedAt ?? '2026',
    readMinutes: Number(meta.readMinutes ?? '3') || 3,
    tags: (meta.tags ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    title: {
      vi: meta.title_vi ?? meta.slug ?? 'Engineering Note',
      en: meta.title_en ?? meta.title_vi ?? 'Engineering Note',
      zh: meta.title_zh ?? meta.title_en ?? 'Engineering Note',
    },
    summary: {
      vi: meta.summary_vi ?? '',
      en: meta.summary_en ?? '',
      zh: meta.summary_zh ?? '',
    },
    bodyMarkdown: body,
  };
}

export const ENGINEERING_NOTES: EngineeringNote[] = [
  buildNote(noteSmtPython),
  buildNote(notePayrollPwa),
  buildNote(noteMesAhk),
];

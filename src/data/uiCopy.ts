import type { Locale, LocalizedText } from '../types/portfolio.ts';

export function pick(locale: Locale, vi: string, en: string, zh: string): string {
  if (locale === 'vi') return vi;
  if (locale === 'en') return en;
  return zh;
}

export const LOCALE_LABELS: Record<Locale, string> = {
  vi: 'VI',
  en: 'EN',
  zh: '中文',
};

export const LOCALE_NAMES: Record<Locale, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
  zh: '简体中文',
};

export const NAV_COPY: Array<{ id: string; label: LocalizedText }> = [
  { id: 'about', label: { vi: 'Giới thiệu', en: 'About', zh: '简介' } },
  { id: 'skills', label: { vi: 'Kỹ năng', en: 'Skills', zh: '技能' } },
  { id: 'projects', label: { vi: 'Dự án', en: 'Projects', zh: '项目' } },
  { id: 'smt-lab', label: { vi: 'SMT Lab', en: 'SMT Lab', zh: 'SMT 实验室' } },
  { id: 'notes', label: { vi: 'Ghi chú', en: 'Notes', zh: '技术笔记' } },
  { id: 'journey', label: { vi: 'Hành trình', en: 'Journey', zh: '履历' } },
  { id: 'contact', label: { vi: 'Liên hệ', en: 'Contact', zh: '联系' } },
];

import { useCallback, useEffect, useState } from 'react';
import type { Locale, LocalizedList, LocalizedText } from '../types/portfolio.ts';

const STORAGE_KEY = 'pnh_locale';
const LOCALE_ORDER: readonly Locale[] = ['vi', 'en', 'zh'];

function isValidLocale(value: string | null): value is Locale {
  return value === 'vi' || value === 'en' || value === 'zh';
}

function readInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (isValidLocale(urlLang)) return urlLang;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isValidLocale(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'vi';
}

const HTML_LANG_MAP: Record<Locale, string> = {
  vi: 'vi',
  en: 'en',
  zh: 'zh-Hans',
};

export function useLocale() {
  const [locale, setLocale] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG_MAP[locale];
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors
    }
  }, [locale]);

  const cycleLocale = useCallback(() => {
    setLocale((prev) => {
      const idx = LOCALE_ORDER.indexOf(prev);
      return LOCALE_ORDER[(idx + 1) % LOCALE_ORDER.length];
    });
  }, []);

  const t = useCallback(
    (value: LocalizedText): string => value[locale],
    [locale],
  );

  const tList = useCallback(
    (value: LocalizedList): string[] => value[locale],
    [locale],
  );

  return { locale, setLocale, cycleLocale, t, tList };
}

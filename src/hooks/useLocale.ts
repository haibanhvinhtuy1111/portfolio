import { useCallback, useEffect, useState } from 'react';
import type { Locale, LocalizedList, LocalizedText } from '../types/portfolio.ts';

const STORAGE_KEY = 'pnh_locale';

function readInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang === 'en' || urlLang === 'vi') return urlLang;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'vi';
}

export function useLocale() {
  const [locale, setLocale] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors
    }
  }, [locale]);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => (prev === 'vi' ? 'en' : 'vi'));
  }, []);

  const t = useCallback(
    (value: LocalizedText): string => value[locale],
    [locale],
  );

  const tList = useCallback(
    (value: LocalizedList): string[] => value[locale],
    [locale],
  );

  return { locale, setLocale, toggleLocale, t, tList };
}

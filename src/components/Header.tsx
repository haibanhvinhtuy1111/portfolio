import { useState } from 'react';
import { LOCALE_LABELS, pick } from '../data/uiCopy.ts';
import type { ThemeToggleOrigin } from '../hooks/useTheme.ts';
import type { Locale, LocalizedText, Theme } from '../types/portfolio.ts';
import { CloseIcon, MenuIcon, MoonIcon, SearchIcon, SunIcon } from './Icons.tsx';

export interface NavItem {
  id: string;
  label: LocalizedText;
}

interface HeaderProps {
  monogram: string;
  domain: string;
  navItems: readonly NavItem[];
  activeSection: string;
  progress: number;
  locale: Locale;
  theme: Theme;
  onSelectLocale: (next: Locale) => void;
  onToggleTheme: (origin?: ThemeToggleOrigin) => void;
  onOpenPalette: () => void;
}

const LOCALES: readonly Locale[] = ['vi', 'en', 'zh'];

export function Header({
  monogram,
  domain,
  navItems,
  activeSection,
  progress,
  locale,
  theme,
  onSelectLocale,
  onToggleTheme,
  onOpenPalette,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="reading-rail" aria-hidden="true">
        <div
          className="reading-rail-bar"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>

      <div className="container header-inner">
        <a href="#top" className="brand" aria-label={domain}>
          <span className="brand-mark">{monogram}</span>
          <span className="brand-text">
            <span className="brand-domain">{domain}</span>
            <span className="brand-sub">SWE · SMT Ops</span>
          </span>
        </a>

        <nav
          className="nav-desktop"
          aria-label={pick(locale, 'Điều hướng chính', 'Primary navigation', '主导航')}
        >
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="nav-link"
              data-active={activeSection === item.id}
            >
              {item.label[locale]}
            </a>
          ))}
        </nav>

        <div className="header-controls">
          <button
            id="command-palette-trigger"
            type="button"
            className="cmd-trigger"
            onClick={onOpenPalette}
            aria-label={pick(
              locale,
              'Mở bảng lệnh nhanh (Ctrl+K)',
              'Open command palette (Ctrl+K)',
              '打开命令面板 (Ctrl+K)',
            )}
          >
            <SearchIcon width={14} height={14} />
            <span>{pick(locale, 'Đi nhanh', 'Jump', '快速跳转')}</span>
            <kbd className="kbd">⌘K</kbd>
          </button>

          <div
            className="lang-switcher"
            role="group"
            aria-label={pick(locale, 'Chọn ngôn ngữ', 'Select language', '切换语言')}
          >
            {LOCALES.map((code) => (
              <button
                key={code}
                id={`lang-${code}`}
                type="button"
                className="lang-option"
                aria-pressed={locale === code}
                onClick={() => onSelectLocale(code)}
              >
                {LOCALE_LABELS[code]}
              </button>
            ))}
          </div>

          <button
            id="theme-toggle"
            type="button"
            className="icon-btn"
            onClick={(event) =>
              onToggleTheme({ clientX: event.clientX, clientY: event.clientY })
            }
            aria-label={
              theme === 'dark'
                ? pick(locale, 'Chuyển sang giao diện sáng', 'Switch to light theme', '切换浅色模式')
                : pick(locale, 'Chuyển sang giao diện tối', 'Switch to dark theme', '切换深色模式')
            }
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>

          <button
            id="mobile-menu-btn"
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-nav-drawer" className="mobile-drawer">
          <nav className="mobile-nav-list" aria-label="Mobile navigation">
            {navItems.map((item, idx) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="mobile-nav-link"
                data-active={activeSection === item.id}
                onClick={() => setMobileOpen(false)}
              >
                <span>{item.label[locale]}</span>
                <span className="kbd">0{idx + 1}</span>
              </a>
            ))}
            <button
              type="button"
              className="mobile-nav-link"
              onClick={() => {
                setMobileOpen(false);
                onOpenPalette();
              }}
            >
              <span>
                {pick(locale, 'Mở bảng lệnh nhanh', 'Open Command Palette', '打开命令面板')}
              </span>
              <span className="kbd">⌘K</span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

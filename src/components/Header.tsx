import { useState } from 'react';
import type { Locale, Theme } from '../types/portfolio.ts';
import { CloseIcon, MenuIcon, MoonIcon, SearchIcon, SunIcon } from './Icons.tsx';

export interface NavItem {
  id: string;
  label: { vi: string; en: string };
}

interface HeaderProps {
  monogram: string;
  domain: string;
  navItems: readonly NavItem[];
  activeSection: string;
  progress: number;
  locale: Locale;
  theme: Theme;
  onToggleLocale: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
}

export function Header({
  monogram,
  domain,
  navItems,
  activeSection,
  progress,
  locale,
  theme,
  onToggleLocale,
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

        <nav className="nav-desktop" aria-label={locale === 'vi' ? 'Điều hướng chính' : 'Primary navigation'}>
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
            aria-label={locale === 'vi' ? 'Mở bảng lệnh nhanh (Ctrl+K)' : 'Open command palette (Ctrl+K)'}
          >
            <SearchIcon width={14} height={14} />
            <span>{locale === 'vi' ? 'Đi nhanh' : 'Jump'}</span>
            <kbd className="kbd">⌘K</kbd>
          </button>

          <button
            id="lang-toggle"
            type="button"
            className="icon-btn"
            onClick={onToggleLocale}
            aria-label={locale === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
            title={locale === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
          >
            {locale === 'vi' ? 'EN' : 'VI'}
          </button>

          <button
            id="theme-toggle"
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark'
                ? locale === 'vi'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Switch to light theme'
                : locale === 'vi'
                  ? 'Chuyển sang giao diện tối'
                  : 'Switch to dark theme'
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
              <span>{locale === 'vi' ? 'Mở bảng lệnh nhanh' : 'Open Command Palette'}</span>
              <span className="kbd">⌘K</span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

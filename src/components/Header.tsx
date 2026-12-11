import { useState } from 'react';
import { LOCALE_LABELS, pick } from '../data/uiCopy.ts';
import type { ThemeToggleOrigin } from '../hooks/useTheme.ts';
import type { Locale, LocalizedText, Theme } from '../types/portfolio.ts';
import { soundEngine } from '../utils/soundEngine.ts';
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
  sfxEnabled: boolean;
  onSelectLocale: (next: Locale) => void;
  onToggleTheme: (origin?: ThemeToggleOrigin) => void;
  onToggleSfx: () => void;
  onOpenPalette: () => void;
  onOpenAiTwin: () => void;
  onOpenTerminal: () => void;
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
  sfxEnabled,
  onSelectLocale,
  onToggleTheme,
  onToggleSfx,
  onOpenPalette,
  onOpenAiTwin,
  onOpenTerminal,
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
              onClick={() => soundEngine.play('click')}
            >
              {item.label[locale]}
            </a>
          ))}
        </nav>

        <div className="header-controls">
          <button
            id="ai-twin-trigger"
            type="button"
            className="header-pill-btn"
            onClick={() => {
              soundEngine.play('click');
              onOpenAiTwin();
            }}
            aria-label={pick(locale, 'Mở AI Engineering Twin', 'Open AI Engineering Twin', '打开 AI 履历助手')}
          >
            <span>AI</span>
          </button>

          <button
            id="terminal-trigger"
            type="button"
            className="header-pill-btn header-pill-btn--desktop"
            onClick={() => {
              soundEngine.play('click');
              onOpenTerminal();
            }}
            aria-label={pick(locale, 'Mở Terminal tương tác (Ctrl+`)', 'Open interactive terminal (Ctrl+`)', '打开交互式终端 (Ctrl+`)')}
            title="Workstation Terminal (Ctrl+`)"
          >
            <span>~/$</span>
          </button>

          <button
            id="command-palette-trigger"
            type="button"
            className="cmd-trigger"
            onClick={() => {
              soundEngine.play('click');
              onOpenPalette();
            }}
            aria-label={pick(
              locale,
              'Mở bảng lệnh nhanh (Ctrl+K)',
              'Open command palette (Ctrl+K)',
              '打开命令面板 (Ctrl+K)',
            )}
          >
            <SearchIcon width={14} height={14} />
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
                onClick={() => {
                  soundEngine.play('click');
                  onSelectLocale(code);
                }}
              >
                {LOCALE_LABELS[code]}
              </button>
            ))}
          </div>

          <button
            id="sfx-toggle"
            type="button"
            className="header-pill-btn header-pill-btn--desktop"
            data-active={sfxEnabled}
            aria-pressed={sfxEnabled}
            onClick={onToggleSfx}
            aria-label={sfxEnabled ? 'Mute hardware SFX' : 'Enable hardware micro-SFX'}
            title={sfxEnabled ? 'Hardware Micro-SFX: ON' : 'Hardware Micro-SFX: OFF'}
          >
            <span>SFX</span>
          </button>

          <button
            id="theme-toggle"
            type="button"
            className="icon-btn"
            onClick={(event) => {
              soundEngine.play('switch');
              onToggleTheme({ clientX: event.clientX, clientY: event.clientY });
            }}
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
                onOpenAiTwin();
              }}
            >
              <span>{pick(locale, 'Hỏi AI Engineering Twin', 'Ask AI Engineering Twin', '打开 AI 履历助手')}</span>
              <span className="kbd">AI</span>
            </button>
            <button
              type="button"
              className="mobile-nav-link"
              onClick={() => {
                setMobileOpen(false);
                onOpenTerminal();
              }}
            >
              <span>{pick(locale, 'Mở Workstation Terminal', 'Open Workstation Terminal', '打开工程终端')}</span>
              <span className="kbd">~/$</span>
            </button>
            <button
              type="button"
              className="mobile-nav-link"
              onClick={() => {
                setMobileOpen(false);
                onToggleSfx();
              }}
            >
              <span>
                {pick(locale, 'Âm thanh cơ học SFX', 'Hardware Micro-SFX', '机械微音效 SFX')}
              </span>
              <span className="kbd">{sfxEnabled ? 'ON' : 'OFF'}</span>
            </button>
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

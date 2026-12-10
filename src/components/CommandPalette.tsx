import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale, ProjectItem, Theme } from '../types/portfolio.ts';
import { SearchIcon } from './Icons.tsx';

export interface PaletteAction {
  id: string;
  group: 'sections' | 'projects' | 'actions';
  label: string;
  description: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  locale: Locale;
  theme: Theme;
  projects: ProjectItem[];
  email: string;
  githubUrl: string;
  onClose: () => void;
  onNavigateSection: (sectionId: string) => void;
  onOpenProject: (project: ProjectItem) => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  onCopyEmail: () => void;
  onPrintCv: () => void;
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return <CommandPaletteDialog {...props} />;
}

function CommandPaletteDialog({
  locale,
  theme,
  projects,
  email,
  githubUrl,
  onClose,
  onNavigateSection,
  onOpenProject,
  onToggleTheme,
  onToggleLocale,
  onCopyEmail,
  onPrintCv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const actions = useMemo<PaletteAction[]>(() => {
    const sections: PaletteAction[] = [
      {
        id: 'nav-about',
        group: 'sections',
        label: locale === 'vi' ? 'Giới thiệu & Hồ sơ' : 'About & Dossier',
        description: '#about',
        run: () => onNavigateSection('about'),
      },
      {
        id: 'nav-skills',
        group: 'sections',
        label: locale === 'vi' ? '01 · Kỹ năng & Chuyên môn' : '01 · Skills & Expertise',
        description: '#skills',
        run: () => onNavigateSection('skills'),
      },
      {
        id: 'nav-projects',
        group: 'sections',
        label: locale === 'vi' ? '02 · Dự án cá nhân' : '02 · Selected Projects',
        description: '#projects',
        run: () => onNavigateSection('projects'),
      },
      {
        id: 'nav-lab',
        group: 'sections',
        label: locale === 'vi' ? '03 · SMT BOM Automation Lab' : '03 · SMT BOM Automation Lab',
        description: '#smt-lab',
        run: () => onNavigateSection('smt-lab'),
      },
      {
        id: 'nav-journey',
        group: 'sections',
        label: locale === 'vi' ? '04 · Hành trình & Kinh nghiệm' : '04 · Experience & Track',
        description: '#journey',
        run: () => onNavigateSection('journey'),
      },
      {
        id: 'nav-contact',
        group: 'sections',
        label: locale === 'vi' ? '05 · Liên hệ' : '05 · Contact',
        description: '#contact',
        run: () => onNavigateSection('contact'),
      },
    ];

    const projectItems: PaletteAction[] = projects.map((project) => ({
      id: `prj-${project.id}`,
      group: 'projects',
      label: `${project.code} — ${project.title[locale]}`,
      description: project.stack.join(' · '),
      run: () => onOpenProject(project),
    }));

    const quickActions: PaletteAction[] = [
      {
        id: 'act-theme',
        group: 'actions',
        label:
          theme === 'dark'
            ? locale === 'vi'
              ? 'Chuyển sang giao diện Sáng'
              : 'Switch to Light Mode'
            : locale === 'vi'
              ? 'Chuyển sang giao diện Tối'
              : 'Switch to Dark Mode',
        description: locale === 'vi' ? 'Đổi bảng màu Sáng / Tối' : 'Toggle archival light & graphite dark',
        run: onToggleTheme,
      },
      {
        id: 'act-lang',
        group: 'actions',
        label: locale === 'vi' ? 'Switch Language to English (EN)' : 'Chuyển ngôn ngữ sang Tiếng Việt (VI)',
        description: 'VI ↔ EN',
        run: onToggleLocale,
      },
      {
        id: 'act-copy-email',
        group: 'actions',
        label: locale === 'vi' ? 'Sao chép địa chỉ Email' : 'Copy Email Address',
        description: email,
        run: onCopyEmail,
      },
      {
        id: 'act-print',
        group: 'actions',
        label: locale === 'vi' ? 'In / Lưu CV định dạng PDF (A4)' : 'Print / Save Resume as PDF (A4)',
        description: 'window.print()',
        run: onPrintCv,
      },
      {
        id: 'act-github',
        group: 'actions',
        label: locale === 'vi' ? 'Mở trang GitHub cá nhân' : 'Open GitHub Profile',
        description: githubUrl,
        run: () => window.open(githubUrl, '_blank', 'noopener,noreferrer'),
      },
    ];

    return [...quickActions, ...projectItems, ...sections];
  }, [
    email,
    githubUrl,
    locale,
    onCopyEmail,
    onNavigateSection,
    onOpenProject,
    onPrintCv,
    onToggleLocale,
    onToggleTheme,
    projects,
    theme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, []);

  const safeIndex = filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;

  const groups: Array<{ key: PaletteAction['group']; title: string }> = [
    { key: 'actions', title: locale === 'vi' ? 'Thao tác nhanh' : 'Quick Actions' },
    { key: 'projects', title: locale === 'vi' ? 'Mở Case Study dự án' : 'Project Case Studies' },
    { key: 'sections', title: locale === 'vi' ? 'Đi tới mục' : 'Navigate Section' },
  ];

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filtered[safeIndex];
      if (target) {
        onClose();
        target.run();
      }
    }
  };

  return (
    <div
      className="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'vi' ? 'Bảng lệnh điều hướng nhanh' : 'Quick command palette'}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="palette-dialog">
        <div className="palette-input-row">
          <SearchIcon />
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              locale === 'vi'
                ? 'Tìm dự án, đi tới mục, đổi ngôn ngữ, in CV...'
                : 'Search projects, jump to section, switch theme or language...'
            }
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="palette-results" role="listbox">
          {filtered.length === 0 ? (
            <p className="palette-empty">
              {locale === 'vi'
                ? 'Không tìm thấy kết quả phù hợp.'
                : 'No matching commands found.'}
            </p>
          ) : (
            groups.map((group) => {
              const items = filtered.filter((item) => item.group === group.key);
              if (items.length === 0) return null;
              return (
                <div key={group.key}>
                  <p className="palette-group-title">{group.title}</p>
                  {items.map((item) => {
                    const flatIndex = filtered.indexOf(item);
                    const selected = flatIndex === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-selected={selected}
                        className="palette-item"
                        onMouseEnter={() => setSelectedIndex(flatIndex)}
                        onClick={() => {
                          onClose();
                          item.run();
                        }}
                      >
                        <span className="palette-item-main">
                          <span className="palette-item-label">{item.label}</span>
                          <span className="palette-item-desc">{item.description}</span>
                        </span>
                        {selected && <span className="kbd">↵</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="palette-footer">
          <div className="palette-hints">
            <span>↑↓ {locale === 'vi' ? 'di chuyển' : 'move'}</span>
            <span>↵ {locale === 'vi' ? 'chọn' : 'select'}</span>
          </div>
          <span>phamngochai.cv</span>
        </div>
      </div>
    </div>
  );
}

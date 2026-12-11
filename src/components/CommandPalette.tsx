import { useEffect, useMemo, useRef, useState } from 'react';
import { NAV_COPY, pick } from '../data/uiCopy.ts';
import type { EngineeringNote, Locale, ProjectItem, Theme } from '../types/portfolio.ts';
import { SearchIcon } from './Icons.tsx';

export interface PaletteAction {
  id: string;
  group: 'actions' | 'projects' | 'notes' | 'sections';
  label: string;
  description: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  locale: Locale;
  theme: Theme;
  projects: ProjectItem[];
  notes: EngineeringNote[];
  email: string;
  githubUrl: string;
  onClose: () => void;
  onNavigateSection: (sectionId: string) => void;
  onOpenProject: (project: ProjectItem) => void;
  onOpenNote: (note: EngineeringNote) => void;
  onToggleTheme: () => void;
  onSelectLocale: (next: Locale) => void;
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
  notes,
  email,
  githubUrl,
  onClose,
  onNavigateSection,
  onOpenProject,
  onOpenNote,
  onToggleTheme,
  onSelectLocale,
  onCopyEmail,
  onPrintCv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const actions = useMemo<PaletteAction[]>(() => {
    const sections: PaletteAction[] = NAV_COPY.map((item, idx) => ({
      id: `nav-${item.id}`,
      group: 'sections',
      label: `0${idx + 1} · ${item.label[locale]}`,
      description: `#${item.id}`,
      run: () => onNavigateSection(item.id),
    }));

    const projectItems: PaletteAction[] = projects.map((project) => ({
      id: `prj-${project.id}`,
      group: 'projects',
      label: `${project.code} — ${project.title[locale]}`,
      description: project.stack.join(' · '),
      run: () => onOpenProject(project),
    }));

    const noteItems: PaletteAction[] = notes.map((note) => ({
      id: `note-${note.slug}`,
      group: 'notes',
      label: `${note.code} — ${note.title[locale]}`,
      description: note.tags.join(' · '),
      run: () => onOpenNote(note),
    }));

    const quickActions: PaletteAction[] = [
      {
        id: 'act-theme',
        group: 'actions',
        label:
          theme === 'dark'
            ? pick(locale, 'Chuyển sang giao diện Sáng', 'Switch to Light Mode', '切换为浅色主题')
            : pick(locale, 'Chuyển sang giao diện Tối', 'Switch to Dark Mode', '切换为深色主题'),
        description: pick(
          locale,
          'Đổi bảng màu Sáng / Tối',
          'Toggle archival light & graphite dark',
          '切换浅色纸感 / 深色石墨主题',
        ),
        run: onToggleTheme,
      },
      ...(locale !== 'vi'
        ? [
            {
              id: 'act-lang-vi',
              group: 'actions' as const,
              label: 'Chuyển ngôn ngữ sang Tiếng Việt (VI)',
              description: 'Language → Tiếng Việt',
              run: () => onSelectLocale('vi'),
            },
          ]
        : []),
      ...(locale !== 'en'
        ? [
            {
              id: 'act-lang-en',
              group: 'actions' as const,
              label: 'Switch Language to English (EN)',
              description: 'Language → English',
              run: () => onSelectLocale('en'),
            },
          ]
        : []),
      ...(locale !== 'zh'
        ? [
            {
              id: 'act-lang-zh',
              group: 'actions' as const,
              label: '切换界面语言为简体中文 (中文)',
              description: 'Language → 简体中文',
              run: () => onSelectLocale('zh'),
            },
          ]
        : []),
      {
        id: 'act-copy-email',
        group: 'actions',
        label: pick(locale, 'Sao chép địa chỉ Email', 'Copy Email Address', '复制电子邮箱'),
        description: email,
        run: onCopyEmail,
      },
      {
        id: 'act-print',
        group: 'actions',
        label: pick(
          locale,
          'In / Lưu CV định dạng PDF (A4)',
          'Print / Save Resume as PDF (A4)',
          '打印 / 导出 A4 PDF 简历',
        ),
        description: 'window.print()',
        run: onPrintCv,
      },
      {
        id: 'act-github',
        group: 'actions',
        label: pick(locale, 'Mở trang GitHub cá nhân', 'Open GitHub Profile', '打开 GitHub 主页'),
        description: githubUrl,
        run: () => window.open(githubUrl, '_blank', 'noopener,noreferrer'),
      },
    ];

    return [...quickActions, ...projectItems, ...noteItems, ...sections];
  }, [
    email,
    githubUrl,
    locale,
    notes,
    onCopyEmail,
    onNavigateSection,
    onOpenNote,
    onOpenProject,
    onPrintCv,
    onSelectLocale,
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
    { key: 'actions', title: pick(locale, 'Thao tác nhanh', 'Quick Actions', '快捷操作') },
    { key: 'projects', title: pick(locale, 'Case Study dự án', 'Project Case Studies', '项目案例') },
    { key: 'notes', title: pick(locale, 'Ghi chú kỹ thuật', 'Engineering Notes', '技术笔记') },
    { key: 'sections', title: pick(locale, 'Đi tới mục', 'Navigate Section', '跳转页面区块') },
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
      aria-label={pick(locale, 'Bảng lệnh điều hướng nhanh', 'Quick command palette', '快捷命令面板')}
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
            placeholder={pick(
              locale,
              'Tìm dự án, ghi chú, đổi ngôn ngữ VI/EN/中文, in CV...',
              'Search projects, notes, switch VI/EN/中文, export CV...',
              '搜索项目、笔记、切换语言（越/英/中）或打印简历…',
            )}
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="palette-results" role="listbox">
          {filtered.length === 0 ? (
            <p className="palette-empty">
              {pick(locale, 'Không tìm thấy kết quả phù hợp.', 'No matching commands found.', '未找到匹配命令。')}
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
            <span>↑↓ {pick(locale, 'di chuyển', 'move', '选择')}</span>
            <span>↵ {pick(locale, 'chọn', 'select', '确认')}</span>
          </div>
          <span>phamngochai.cv</span>
        </div>
      </div>
    </div>
  );
}

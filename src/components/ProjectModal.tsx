import { useEffect } from 'react';
import { pick } from '../data/uiCopy.ts';
import type { Locale, ProjectItem } from '../types/portfolio.ts';
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  GitHubIcon,
} from './Icons.tsx';
import { ProjectSchematicSvg } from './ProjectSchematicSvg.tsx';

interface ProjectModalProps {
  project: ProjectItem | null;
  projects: ProjectItem[];
  locale: Locale;
  onClose: () => void;
  onSelectProject: (project: ProjectItem) => void;
}

export function ProjectModal({
  project,
  projects,
  locale,
  onClose,
  onSelectProject,
}: ProjectModalProps) {
  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      const idx = projects.findIndex((item) => item.id === project.id);
      if (idx === -1) return;
      if (event.key === 'ArrowRight') {
        onSelectProject(projects[(idx + 1) % projects.length]);
      } else if (event.key === 'ArrowLeft') {
        onSelectProject(projects[(idx - 1 + projects.length) % projects.length]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [project, projects, onSelectProject]);

  if (!project) return null;

  const currentIdx = projects.findIndex((item) => item.id === project.id);
  const prevProject = projects[(currentIdx - 1 + projects.length) % projects.length];
  const nextProject = projects[(currentIdx + 1) % projects.length];

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-drawer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="case-drawer">
        <div className="case-drawer-header">
          <div className="case-drawer-nav">
            <span className="mono-tag">{project.code}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectProject(prevProject)}
              aria-label={pick(locale, 'Dự án trước', 'Previous project', '上一个项目')}
              title={pick(locale, 'Dự án trước (←)', 'Previous project (←)', '上一个项目 (←)')}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectProject(nextProject)}
              aria-label={pick(locale, 'Dự án kế tiếp', 'Next project', '下一个项目')}
              title={pick(locale, 'Dự án kế tiếp (→)', 'Next project (→)', '下一个项目 (→)')}
            >
              <ChevronRightIcon />
            </button>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={pick(locale, 'Đóng cửa sổ chi tiết', 'Close case study drawer', '关闭详情抽屉')}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="case-drawer-body">
          <div>
            <p className="case-drawer-eyebrow">
              {project.categoryLabel} &middot; {project.year}
            </p>
            <h3 id="case-drawer-title" className="case-drawer-title">
              {project.title[locale]}
            </h3>
            <p className="case-drawer-tagline">{project.tagline[locale]}</p>
          </div>

          <div className="case-schematic-plate">
            <ProjectSchematicSvg variant={project.schematic} />
          </div>

          <div className="case-meta-grid">
            <div>
              <p className="case-meta-label">{pick(locale, 'Vai trò', 'Role', '担任角色')}</p>
              <p className="case-meta-val">{project.role[locale]}</p>
            </div>
            <div>
              <p className="case-meta-label">{pick(locale, 'Phân loại', 'Category', '项目类型')}</p>
              <p className="case-meta-val">{project.categoryLabel}</p>
            </div>
          </div>

          <div className="case-block">
            <h4>{pick(locale, '01 · Bài toán thực tế', '01 · Problem Context', '01 · 业务痛点')}</h4>
            <p>{project.challenge[locale]}</p>
          </div>

          <div className="case-block">
            <h4>{pick(locale, '02 · Giải pháp triển khai', '02 · Solution Approach', '02 · 解决方案')}</h4>
            <p>{project.solution[locale]}</p>
          </div>

          <div className="case-block">
            <h4>{pick(locale, '03 · Điểm nhấn kỹ thuật', '03 · Technical Highlights', '03 · 技术架构要点')}</h4>
            <ul className="case-list">
              {project.architecture[locale].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="case-block">
            <h4>{pick(locale, '04 · Giá trị mang lại', '04 · Practical Impact', '04 · 实际价值')}</h4>
            <ul className="case-list">
              {project.impact[locale].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="case-block">
            <h4>{pick(locale, '05 · Công nghệ sử dụng', '05 · Technology Stack', '05 · 技术栈')}</h4>
            <div className="skill-tags">
              {project.stack.map((tech) => (
                <span key={tech} className="mono-tag">
                  {tech}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="case-drawer-footer">
          <span className="kbd">
            ← / → {pick(locale, 'chuyển dự án', 'navigate', '切换项目')} · ESC
          </span>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <GitHubIcon width={14} height={14} />
              <span>{pick(locale, 'Mã nguồn GitHub', 'Source on GitHub', '查看 GitHub 源码')}</span>
            </a>

            {project.demoUrl && (
              <a
                href={project.demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-accent btn-sm"
              >
                <span>{pick(locale, 'Mở Live Demo', 'Open Live Demo', '打开在线演示')}</span>
                <ArrowUpRightIcon />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

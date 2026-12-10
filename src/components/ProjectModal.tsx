import { useEffect } from 'react';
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
              aria-label={locale === 'vi' ? 'Dự án trước' : 'Previous project'}
              title={locale === 'vi' ? 'Dự án trước (←)' : 'Previous project (←)'}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectProject(nextProject)}
              aria-label={locale === 'vi' ? 'Dự án kế tiếp' : 'Next project'}
              title={locale === 'vi' ? 'Dự án kế tiếp (→)' : 'Next project (→)'}
            >
              <ChevronRightIcon />
            </button>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={locale === 'vi' ? 'Đóng cửa sổ chi tiết' : 'Close case study drawer'}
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
              <p className="case-meta-label">{locale === 'vi' ? 'Vai trò' : 'Role'}</p>
              <p className="case-meta-val">{project.role[locale]}</p>
            </div>
            <div>
              <p className="case-meta-label">{locale === 'vi' ? 'Phân loại' : 'Category'}</p>
              <p className="case-meta-val">{project.categoryLabel}</p>
            </div>
          </div>

          <div className="case-block">
            <h4>{locale === 'vi' ? '01 · Bài toán thực tế' : '01 · Problem Context'}</h4>
            <p>{project.challenge[locale]}</p>
          </div>

          <div className="case-block">
            <h4>{locale === 'vi' ? '02 · Giải pháp triển khai' : '02 · Solution Approach'}</h4>
            <p>{project.solution[locale]}</p>
          </div>

          <div className="case-block">
            <h4>{locale === 'vi' ? '03 · Điểm nhấn kỹ thuật' : '03 · Technical Highlights'}</h4>
            <ul className="case-list">
              {project.architecture[locale].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="case-block">
            <h4>{locale === 'vi' ? '04 · Giá trị mang lại' : '04 · Practical Impact'}</h4>
            <ul className="case-list">
              {project.impact[locale].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="case-block">
            <h4>{locale === 'vi' ? '05 · Công nghệ sử dụng' : '05 · Technology Stack'}</h4>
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
          <span className="kbd">← / → {locale === 'vi' ? 'chuyển dự án' : 'navigate'} · ESC</span>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <GitHubIcon width={14} height={14} />
              <span>{locale === 'vi' ? 'Mã nguồn GitHub' : 'Source on GitHub'}</span>
            </a>

            {project.demoUrl && (
              <a
                href={project.demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-accent btn-sm"
              >
                <span>{locale === 'vi' ? 'Mở Live Demo' : 'Open Live Demo'}</span>
                <ArrowUpRightIcon />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

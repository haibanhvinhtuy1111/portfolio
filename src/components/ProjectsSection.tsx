import { useMemo, useState } from 'react';
import type { GitHubRepoStats, Locale, ProjectCategory, ProjectItem } from '../types/portfolio.ts';
import { ArrowRightIcon, ArrowUpRightIcon, GitHubIcon } from './Icons.tsx';
import { ProjectSchematicSvg } from './ProjectSchematicSvg.tsx';

type FilterValue = 'all' | ProjectCategory;

interface ProjectsSectionProps {
  projects: ProjectItem[];
  githubStats: GitHubRepoStats;
  locale: Locale;
  onSelectProject: (project: ProjectItem) => void;
}

function formatShortDate(iso: string | null, locale: Locale): string {
  if (!iso) return '2026';
  try {
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '2026';
  }
}

export function ProjectsSection({
  projects,
  githubStats,
  locale,
  onSelectProject,
}: ProjectsSectionProps) {
  const [filter, setFilter] = useState<FilterValue>('all');

  const counts = useMemo(
    () => ({
      all: projects.length,
      webapp: projects.filter((p) => p.category === 'webapp').length,
      automation: projects.filter((p) => p.category === 'automation').length,
    }),
    [projects],
  );

  const visibleProjects = useMemo(
    () => (filter === 'all' ? projects : projects.filter((p) => p.category === filter)),
    [filter, projects],
  );

  const filterTabs: Array<{ value: FilterValue; label: string; count: number }> = [
    { value: 'all', label: locale === 'vi' ? 'Tất cả' : 'All', count: counts.all },
    { value: 'webapp', label: 'Web App', count: counts.webapp },
    { value: 'automation', label: locale === 'vi' ? 'Tự động hóa' : 'Automation', count: counts.automation },
  ];

  return (
    <section id="projects" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">02 / Selected Work</p>
            <h2 className="section-title">
              {locale === 'vi' ? 'Dự án & Công cụ tiêu biểu' : 'Selected Projects & Tooling'}
            </h2>
          </div>
          <p className="section-subtitle">
            {locale === 'vi'
              ? 'Nhấn vào từng dự án để xem Case Study chi tiết gồm bài toán thực tế, kiến trúc kỹ thuật và liên kết trải nghiệm.'
              : 'Select any project to open its full case study — real-world context, architecture highlights, and live links.'}
          </p>
        </div>

        <div className="projects-toolbar no-print">
          <div
            className="segmented"
            role="tablist"
            aria-label={locale === 'vi' ? 'Lọc dự án theo nhóm' : 'Filter projects by category'}
          >
            {filterTabs.map((tab) => (
              <button
                key={tab.value}
                id={`filter-${tab.value}`}
                type="button"
                role="tab"
                aria-selected={filter === tab.value}
                className="segmented-btn"
                onClick={() => setFilter(tab.value)}
              >
                <span>{tab.label}</span>
                <span className="segmented-count">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="github-strip" aria-label="GitHub repository telemetry">
            <GitHubIcon width={14} height={14} />
            <span>
              <strong>{githubStats.publicRepos}</strong>{' '}
              {locale === 'vi' ? 'public repos' : 'public repos'}
            </span>
            <span className="github-strip-sep" aria-hidden="true">|</span>
            <span>
              {locale === 'vi' ? 'Cập nhật:' : 'Updated:'}{' '}
              <strong>{formatShortDate(githubStats.latestPush, locale)}</strong>
            </span>
            <span className="github-strip-sep" aria-hidden="true">|</span>
            <span>
              {githubStats.topLanguages.map((l) => l.name).join(' · ')}
            </span>
          </div>
        </div>

        <div className="projects-grid">
          {visibleProjects.map((project) => {
            const isWide = project.category === 'automation' && filter === 'all';
            const updatedIso = project.repoName ? githubStats.repoUpdatedAt[project.repoName] : null;

            return (
              <article
                key={project.id}
                className={`surface-card project-card${isWide ? ' project-card--wide' : ''}`}
              >
                <div>
                  <div className="project-card-top">
                    <span className="project-code">
                      {project.code} &middot; {project.categoryLabel}
                    </span>
                    <div className="project-links no-print">
                      {project.demoUrl && (
                        <a
                          href={project.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="project-ext-link project-ext-link--primary"
                        >
                          <span>Demo</span>
                          <ArrowUpRightIcon />
                        </a>
                      )}
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="project-ext-link"
                      >
                        <span>GitHub</span>
                        <ArrowUpRightIcon />
                      </a>
                    </div>
                  </div>

                  {!isWide && (
                    <div className="project-schematic-wrap">
                      <ProjectSchematicSvg variant={project.schematic} compact />
                    </div>
                  )}

                  <h3 className="project-title">{project.title[locale]}</h3>
                  <p className="project-desc">{project.description[locale]}</p>
                </div>

                <div>
                  {isWide && (
                    <div className="project-schematic-wrap">
                      <ProjectSchematicSvg variant={project.schematic} />
                    </div>
                  )}

                  <div className="project-card-footer">
                    <div className="project-stack">
                      {project.stack.slice(0, 4).map((tech, idx) => (
                        <span key={tech}>
                          {idx > 0 ? '· ' : ''}
                          {tech}
                        </span>
                      ))}
                      {updatedIso && <span>· {formatShortDate(updatedIso, locale)}</span>}
                    </div>

                    <button
                      type="button"
                      className="project-detail-btn no-print"
                      onClick={() => onSelectProject(project)}
                    >
                      <span>{locale === 'vi' ? 'Case Study' : 'Case Study'}</span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

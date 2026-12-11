import { useMemo, useState } from 'react';
import { pick } from '../data/uiCopy.ts';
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
  const intlLocale = locale === 'vi' ? 'vi-VN' : locale === 'zh' ? 'zh-CN' : 'en-US';
  try {
    return new Intl.DateTimeFormat(intlLocale, {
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
    { value: 'all', label: pick(locale, 'Tất cả', 'All', '全部'), count: counts.all },
    { value: 'webapp', label: 'Web App', count: counts.webapp },
    {
      value: 'automation',
      label: pick(locale, 'Tự động hóa', 'Automation', '自动化脚本'),
      count: counts.automation,
    },
  ];

  return (
    <section id="projects" className="section" data-reveal>
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">02 / Selected Work</p>
            <h2 className="section-title">
              {pick(locale, 'Dự án & Công cụ tiêu biểu', 'Selected Projects & Tooling', '精选项目与工程工具')}
            </h2>
          </div>
          <p className="section-subtitle">
            {pick(
              locale,
              'Nhấn vào từng dự án để xem Case Study chi tiết gồm bài toán thực tế, kiến trúc kỹ thuật và liên kết trải nghiệm.',
              'Select any project to open its full case study — real-world context, architecture highlights, and live links.',
              '点击任意项目即可展开完整案例分析，查看业务痛点、技术架构要点与在线演示链接。',
            )}
          </p>
        </div>

        <div className="projects-toolbar no-print">
          <div
            className="segmented"
            role="tablist"
            aria-label={pick(locale, 'Lọc dự án theo nhóm', 'Filter projects by category', '按类别筛选项目')}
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
              {pick(locale, 'public repos', 'public repos', '个公开仓库')}
            </span>
            <span className="github-strip-sep" aria-hidden="true">|</span>
            <span>
              {pick(locale, 'Cập nhật:', 'Updated:', '最近更新：')}{' '}
              <strong>{formatShortDate(githubStats.latestPush, locale)}</strong>
            </span>
            <span className="github-strip-sep" aria-hidden="true">|</span>
            <span>{githubStats.topLanguages.map((l) => l.name).join(' · ')}</span>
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
                          <span>{pick(locale, 'Demo', 'Demo', '在线演示')}</span>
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
                      <span>{pick(locale, 'Case Study', 'Case Study', '项目详情')}</span>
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

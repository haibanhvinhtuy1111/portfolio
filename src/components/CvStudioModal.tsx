import { useEffect, useMemo, useState } from 'react';
import { LOCALE_LABELS, pick } from '../data/uiCopy.ts';
import type {
  Locale,
  ProfileData,
  ProjectItem,
  SkillsData,
} from '../types/portfolio.ts';
import { soundEngine } from '../utils/soundEngine.ts';
import { CloseIcon, DownloadIcon } from './Icons.tsx';

export type CvTrack = 'hybrid' | 'software' | 'smt';

interface CvStudioModalProps {
  open: boolean;
  locale: Locale;
  profile: ProfileData;
  skills: SkillsData;
  projects: ProjectItem[];
  onClose: () => void;
  onSelectLocale: (next: Locale) => void;
  onPrintCv: () => void;
  onNotify: (message: string) => void;
}

export function CvStudioModal({
  open,
  locale,
  profile,
  skills,
  projects,
  onClose,
  onSelectLocale,
  onPrintCv,
  onNotify,
}: CvStudioModalProps) {
  const [track, setTrack] = useState<CvTrack>('hybrid');

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const tailoredProjects = useMemo(() => {
    if (track === 'software') {
      return projects.filter((p) => p.category === 'webapp');
    }
    if (track === 'smt') {
      return [
        ...projects.filter((p) => p.category === 'automation'),
        ...projects.filter((p) => p.id === 'chamcong' || p.id === 'salary-manager'),
      ];
    }
    return projects;
  }, [projects, track]);

  const tailoredJourney = useMemo(() => {
    if (track === 'software') {
      return profile.journey.filter((j) => j.track !== 'smt');
    }
    if (track === 'smt') {
      return [
        ...profile.journey.filter((j) => j.track === 'smt'),
        ...profile.journey.filter((j) => j.track !== 'smt'),
      ];
    }
    return profile.journey;
  }, [profile.journey, track]);

  if (!open) return null;

  const trackLabel = (t: CvTrack) => {
    if (t === 'hybrid') return pick(locale, 'Đầy đủ (SWE × SMT)', 'Full Hybrid (SWE × SMT)', '复合型全览（软件 × SMT）');
    if (t === 'software') return pick(locale, 'Trọng tâm Phần mềm', 'Software Engineering', '软件工程研发方向');
    return pick(locale, 'Trọng tâm SMT & Tự động hóa', 'SMT & Automation Ops', 'SMT 物料与自动化方向');
  };

  const handleDownloadMarkdownCv = () => {
    soundEngine.play('confirm');
    const lines = [
      `# ${profile.name}`,
      `**${profile.headline[locale]}** — ${trackLabel(track)}`,
      `${profile.domain} | https://github.com/${profile.githubUsername} | ${profile.location[locale]}`,
      '',
      `## ${pick(locale, 'Tóm tắt', 'Summary', '个人简介')}`,
      profile.bio[locale],
      '',
      `## ${pick(locale, 'Kỹ năng', 'Skills', '专业技能')}`,
      ...skills.pillars.map(
        (p) => `- **${p.title[locale]}**: ${p.tags.map((tag) => tag.label).join(', ')}`,
      ),
      `- **${pick(locale, 'Ngoại ngữ', 'Languages', '工作语言')}**: ${skills.languages
        .map((l) => `${l.name[locale]} (${l.level[locale]})`)
        .join(' · ')}`,
      '',
      `## ${pick(locale, 'Dự án nổi bật', 'Selected Projects', '精选项目')}`,
      ...tailoredProjects.map(
        (p) =>
          `### ${p.title[locale]} (${p.stack.join(', ')})\n${p.description[locale]}\n- Repo: ${p.repoUrl}${p.demoUrl ? `\n- Demo: ${p.demoUrl}` : ''}`,
      ),
      '',
      `## ${pick(locale, 'Hành trình & Kinh nghiệm', 'Experience & Track', '实战经历')}`,
      ...tailoredJourney.map(
        (j) =>
          `### ${j.role[locale]} — ${j.context[locale]} (${j.period})\n${j.summary[locale]}\n${j.highlights[locale].map((h) => `- ${h}`).join('\n')}`,
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CV-Pham-Ngoc-Hai-${track}-${locale}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify(
      pick(
        locale,
        `Đã xuất CV Markdown (${trackLabel(track)})`,
        `Exported tailored Markdown CV (${track})`,
        `已导出定制 Markdown 简历（${track}）`,
      ),
    );
  };

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-studio-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="case-drawer cv-studio-drawer">
        <div className="case-drawer-header">
          <div className="case-drawer-nav">
            <span className="mono-tag">CV STUDIO · A4</span>
            <div className="lang-switcher" role="group" aria-label="CV output language">
              {(['vi', 'en', 'zh'] as const).map((code) => (
                <button
                  key={code}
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
          </div>

          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close CV Studio">
            <CloseIcon />
          </button>
        </div>

        <div className="case-drawer-body">
          <div>
            <p className="case-drawer-eyebrow">ROLE-TAILORED RESUME BUILDER</p>
            <h3 id="cv-studio-title" className="case-drawer-title">
              {pick(locale, 'Trình tạo CV theo vai trò ứng tuyển', 'Role-Tailored A4 CV Studio', '岗位定制 A4 简历工坊')}
            </h3>
            <p className="case-drawer-tagline">
              {pick(
                locale,
                'Chọn trọng tâm vị trí và ngôn ngữ (VI / EN / 中文) để tự động sắp xếp lại dự án & kinh nghiệm trước khi xuất PDF hoặc Markdown.',
                'Choose a target role track and language (VI / EN / 中文) to dynamically prioritize projects and experience before exporting PDF or Markdown.',
                '自由选择目标岗位方向与语言（越 / 英 / 中），实时重排项目与经历重点，一键打印 A4 PDF 或导出 Markdown 简历。',
              )}
            </p>
          </div>

          <div className="segmented" role="tablist" aria-label="Target CV focus">
            {(['hybrid', 'software', 'smt'] as const).map((t) => (
              <button
                key={t}
                id={`cv-track-${t}`}
                type="button"
                role="tab"
                aria-selected={track === t}
                className="segmented-btn"
                onClick={() => {
                  soundEngine.play('switch');
                  setTrack(t);
                }}
              >
                {trackLabel(t)}
              </button>
            ))}
          </div>

          {/* Live A4 Miniature Preview Sheet */}
          <div className="cv-a4-sheet">
            <div className="cv-a4-head">
              <div>
                <h4 className="cv-a4-name">{profile.name}</h4>
                <p className="cv-a4-role">{profile.headline[locale]}</p>
              </div>
              <div className="cv-a4-meta">
                <span>{profile.domain}</span>
                <span>@{profile.githubUsername}</span>
                <span>{profile.location[locale]}</span>
              </div>
            </div>

            <p className="cv-a4-bio">{profile.bio[locale]}</p>

            <div className="cv-a4-block">
              <h5>{pick(locale, 'Dự án ưu tiên', 'Highlighted Projects', '重点展示项目')}</h5>
              <ul className="cv-a4-list">
                {tailoredProjects.map((project) => (
                  <li key={project.id}>
                    <strong>{project.title[locale]}</strong> — {project.tagline[locale]}{' '}
                    <span className="cv-a4-tech">[{project.stack.slice(0, 4).join(' · ')}]</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="cv-a4-block">
              <h5>{pick(locale, 'Kinh nghiệm & Năng lực', 'Experience & Track', '核心经历')}</h5>
              <ul className="cv-a4-list">
                {tailoredJourney.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.role[locale]}</strong> ({entry.context[locale]}) —{' '}
                    {entry.highlights[locale][0]}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="case-drawer-footer">
          <button
            id="cv-download-md"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleDownloadMarkdownCv}
          >
            <DownloadIcon width={14} height={14} />
            <span>{pick(locale, 'Tải file .MD', 'Export .MD', '导出 .MD')}</span>
          </button>

          <button
            id="cv-print-pdf"
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => {
              soundEngine.play('confirm');
              onClose();
              window.setTimeout(() => onPrintCv(), 120);
            }}
          >
            <DownloadIcon width={14} height={14} />
            <span>{pick(locale, 'In / Lưu PDF chuẩn A4', 'Print / Save A4 PDF', '打印 / 导出 A4 PDF')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

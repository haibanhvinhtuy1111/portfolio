import { useState } from 'react';
import type { Locale, SkillTag, SkillsData } from '../types/portfolio.ts';
import { ArrowRightIcon } from './Icons.tsx';

interface CapabilitiesProps {
  skills: SkillsData;
  locale: Locale;
  onInspectProject: (projectId: string) => void;
}

export function Capabilities({ skills, locale, onInspectProject }: CapabilitiesProps) {
  const defaultTag = skills.pillars[0]?.tags[0] ?? null;
  const [selectedTag, setSelectedTag] = useState<SkillTag | null>(defaultTag);

  return (
    <section id="skills" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">01 / Capabilities</p>
            <h2 className="section-title">
              {locale === 'vi' ? 'Kỹ năng & Chuyên môn' : 'Skills & Technical Expertise'}
            </h2>
          </div>
          <p className="section-subtitle">
            {locale === 'vi'
              ? 'Kết hợp giữa lập trình ứng dụng web hiện đại, tự động hóa dữ liệu và thực tế vận hành dây chuyền SMT.'
              : 'Combining modern web engineering, workflow automation, and practical SMT electronics manufacturing operations.'}
          </p>
        </div>

        <div className="capabilities-grid">
          {skills.pillars.map((pillar) => (
            <article key={pillar.id} className="surface-card capability-card">
              <div className="capability-top">
                <div className="capability-head">
                  <span>{pillar.eyebrow}</span>
                  <span className="capability-num">{pillar.index}</span>
                </div>
                <h3 className="capability-title">{pillar.title[locale]}</h3>
                <p className="capability-desc">{pillar.description[locale]}</p>
                {pillar.highlights && (
                  <ul className="capability-highlights">
                    {pillar.highlights[locale].map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="capability-tags-wrap">
                <p className="capability-tags-label no-print">
                  {locale === 'vi' ? 'Chọn kỹ năng để xem chi tiết' : 'Select tag to inspect usage'}
                </p>
                <div className="skill-tags" role="group" aria-label={pillar.title[locale]}>
                  {pillar.tags.map((tag) => {
                    const active = selectedTag?.id === tag.id;
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        className="mono-tag mono-tag--interactive"
                        aria-pressed={active}
                        onClick={() => setSelectedTag(tag)}
                      >
                        {tag.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}

          {/* Pillar 3: Trilingual Communication Matrix */}
          <article className="surface-card capability-card">
            <div className="capability-top">
              <div className="capability-head">
                <span>COMMUNICATION</span>
                <span className="capability-num">03</span>
              </div>
              <h3 className="capability-title">
                {locale === 'vi' ? 'Tiếng Trung & Giao tiếp FDI' : 'Chinese & Cross-Team Fluency'}
              </h3>
              <p className="capability-desc">
                {locale === 'vi'
                  ? 'Làm việc trực tiếp với kỹ sư, quản lý và tài liệu sản xuất song ngữ trong môi trường nhà máy FDI.'
                  : 'Collaborating directly with engineers, line supervisors, and bilingual production specifications in FDI factories.'}
              </p>
            </div>

            <ul className="lang-list">
              {skills.languages.map((lang) => (
                <li key={lang.code} className="lang-row">
                  <div className="lang-row-head">
                    <span className="lang-name">{lang.name[locale]}</span>
                    <span className="lang-level">{lang.level[locale]}</span>
                  </div>
                  <div className="lang-track" aria-hidden="true">
                    <div className="lang-fill" style={{ width: `${lang.percent}%` }} />
                  </div>
                  <p className="lang-context">{lang.context[locale]}</p>
                </li>
              ))}
            </ul>
          </article>
        </div>

        {/* Interactive Skill Detail Bar */}
        {selectedTag && (
          <div className="skill-insight-bar no-print" aria-live="polite">
            <div className="skill-insight-copy">
              <span className="skill-insight-label">
                {locale === 'vi' ? 'Ứng dụng thực tế' : 'Applied In Practice'} · {selectedTag.label}
              </span>
              <p className="skill-insight-text">{selectedTag.note[locale]}</p>
            </div>
            {selectedTag.projectIds[0] && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onInspectProject(selectedTag.projectIds[0])}
              >
                <span>{locale === 'vi' ? 'Xem dự án áp dụng' : 'Inspect related case study'}</span>
                <ArrowRightIcon />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

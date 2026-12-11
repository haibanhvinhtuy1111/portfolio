import { useState } from 'react';
import { pick } from '../data/uiCopy.ts';
import { useVietnamClock } from '../hooks/useVietnamClock.ts';
import type { Locale, ProfileData, Theme } from '../types/portfolio.ts';
import { ArrowRightIcon, DownloadIcon, GitHubIcon } from './Icons.tsx';
import { PcbTraceCanvas } from './PcbTraceCanvas.tsx';

interface HeroProps {
  profile: ProfileData;
  locale: Locale;
  theme: Theme;
  onPrintCv: () => void;
}

export function Hero({ profile, locale, theme, onPrintCv }: HeroProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const vietnamTime = useVietnamClock();

  return (
    <section id="about" className="hero-section">
      <div className="container">
        <div className="hero-folio-bar">
          <div className="hero-folio-left">
            <span className="hero-folio-accent">FOLIO 2026</span>
            <span className="hero-folio-slash" aria-hidden="true">/</span>
            <span>
              {pick(
                locale,
                'CURRICULUM VITAE & ENGINEERING INDEX',
                'CURRICULUM VITAE & ENGINEERING INDEX',
                '个人履历与工程项目索引',
              )}
            </span>
          </div>
          <div className="hero-folio-right">
            <span>{profile.location[locale]}</span>
            <span aria-hidden="true">&middot;</span>
            <span>GMT+7 · {vietnamTime}</span>
          </div>
        </div>

        <div className="hero-grid">
          <div className="hero-copy">
            <div>
              <h1 className="hero-name">{profile.name}</h1>
              <p className="hero-role">{profile.headline[locale]}</p>
            </div>

            <p className="hero-bio">{profile.bio[locale]}</p>

            <div className="hero-actions no-print">
              <button
                id="download-cv-btn"
                type="button"
                className="btn btn-primary"
                onClick={onPrintCv}
              >
                <DownloadIcon />
                <span>{pick(locale, 'Tải / In CV (PDF)', 'Export CV (PDF)', '导出 / 打印简历')}</span>
              </button>

              <a href="#projects" className="btn btn-secondary">
                <span>{pick(locale, 'Xem dự án', 'Explore Work', '查看项目')}</span>
                <ArrowRightIcon />
              </a>

              <a href="#smt-lab" className="btn btn-secondary">
                <span>{pick(locale, 'Thử SMT Lab', 'Try SMT Lab', '体验 SMT 实验室')}</span>
              </a>

              <a
                href={`https://github.com/${profile.githubUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                <GitHubIcon />
                <span>GitHub</span>
              </a>
            </div>

            <div className="hero-metrics">
              {profile.metrics.map((metric) => (
                <div key={metric.value} className="metric-item">
                  <span className="metric-value">{metric.value}</span>
                  <span className="metric-label">{metric.label[locale]}</span>
                  <span className="metric-detail">{metric.detail[locale]}</span>
                </div>
              ))}
            </div>
          </div>

          <aside
            className="surface-card dossier-card"
            aria-label={pick(locale, 'Hồ sơ tóm tắt', 'Profile dossier', '个人资料概览')}
          >
            <div className="dossier-identity">
              <div className="dossier-avatar">
                {!avatarFailed ? (
                  <img
                    src={profile.avatarUrl}
                    alt={`${pick(locale, 'Ảnh đại diện', 'Portrait of', '头像')} ${profile.name}`}
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <span className="dossier-avatar-fallback">{profile.monogram}</span>
                )}
              </div>
              <div>
                <p className="dossier-name">{profile.name}</p>
                <p className="dossier-location">
                  @{profile.githubUsername} &middot; {profile.location[locale]}
                </p>
                <p className="dossier-availability">{profile.availability[locale]}</p>
              </div>
            </div>

            <dl className="dossier-specs">
              <div className="dossier-spec-row">
                <dt>{pick(locale, 'Định hướng', 'Focus', '发展方向')}</dt>
                <dd>{profile.meta.focus[locale]}</dd>
              </div>
              <div className="dossier-spec-row">
                <dt>{pick(locale, 'Chuyên môn', 'Domain', '专业领域')}</dt>
                <dd>{profile.meta.domain[locale]}</dd>
              </div>
              <div className="dossier-spec-row">
                <dt>{pick(locale, 'Ngoại ngữ', 'Languages', '工作语言')}</dt>
                <dd>{profile.meta.languages[locale]}</dd>
              </div>
              <div className="dossier-spec-row">
                <dt>{pick(locale, 'Website', 'Website', '个人网站')}</dt>
                <dd className="is-mono">{profile.meta.domainUrl}</dd>
              </div>
            </dl>

            <PcbTraceCanvas
              theme={theme}
              captionRight={pick(locale, 'DI CHUỘT ĐỂ DÒ MẠCH', 'HOVER TO PROBE', '悬停探测走线')}
            />
          </aside>
        </div>
      </div>
    </section>
  );
}

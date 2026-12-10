import { useState } from 'react';
import type { ContactChannel, Locale } from '../types/portfolio.ts';
import { copyToClipboard } from '../utils/clipboard.ts';
import { ArrowUpRightIcon, CheckIcon, CopyIcon, DownloadIcon } from './Icons.tsx';

interface ContactSectionProps {
  contacts: ContactChannel[];
  locale: Locale;
  onPrintCv: () => void;
  onNotify: (message: string) => void;
}

export function ContactSection({ contacts, locale, onPrintCv, onNotify }: ContactSectionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (channel: ContactChannel) => {
    const ok = await copyToClipboard(channel.value);
    if (ok) {
      setCopiedId(channel.id);
      onNotify(
        locale === 'vi' ? `Đã sao chép ${channel.value}` : `Copied ${channel.value} to clipboard`,
      );
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <section id="contact" className="section">
      <div className="container">
        <div className="contact-layout">
          <div className="contact-lead">
            <div>
              <p className="section-eyebrow">05 / Contact</p>
              <h2 className="section-title">
                {locale === 'vi' ? 'Kết nối & Trao đổi' : 'Get in Touch'}
              </h2>
            </div>

            <p className="contact-desc">
              {locale === 'vi'
                ? 'Sẵn sàng trao đổi về cơ hội thực tập, vị trí Software Engineering, phát triển công cụ tự động hóa nội bộ hoặc vận hành quản lý vật tư SMT.'
                : 'Open to software engineering internships, internal automation tooling collaborations, and SMT production operations opportunities.'}
            </p>

            <div className="no-print" style={{ paddingTop: '0.25rem' }}>
              <button type="button" className="btn btn-primary" onClick={onPrintCv}>
                <DownloadIcon />
                <span>{locale === 'vi' ? 'In / Lưu bản CV chuẩn A4' : 'Export Clean A4 Resume'}</span>
              </button>
            </div>
          </div>

          <div className="contact-grid">
            {contacts.map((channel) => (
              <div key={channel.id} className="surface-card contact-card">
                <div className="contact-card-head">
                  <span className="contact-label">{channel.label}</span>
                  {channel.copyable ? (
                    <button
                      id={`copy-${channel.id}-btn`}
                      type="button"
                      className="icon-btn no-print"
                      onClick={() => handleCopy(channel)}
                      aria-label={
                        locale === 'vi' ? `Sao chép ${channel.label}` : `Copy ${channel.label}`
                      }
                    >
                      {copiedId === channel.id ? <CheckIcon /> : <CopyIcon />}
                      <span>
                        {copiedId === channel.id
                          ? locale === 'vi'
                            ? 'Đã chép'
                            : 'Copied'
                          : 'Copy'}
                      </span>
                    </button>
                  ) : (
                    <ArrowUpRightIcon style={{ color: 'var(--ink-muted)' }} />
                  )}
                </div>

                <div>
                  <a
                    href={channel.href}
                    target={channel.external ? '_blank' : undefined}
                    rel={channel.external ? 'noopener noreferrer' : undefined}
                    className="contact-value"
                  >
                    {channel.value}
                  </a>
                  <p className="contact-hint">{channel.hint[locale]}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

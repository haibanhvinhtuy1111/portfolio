import { pick } from '../data/uiCopy.ts';
import type { EngineeringNote, Locale } from '../types/portfolio.ts';
import { ArrowRightIcon } from './Icons.tsx';

interface NotesSectionProps {
  notes: EngineeringNote[];
  locale: Locale;
  onSelectNote: (note: EngineeringNote) => void;
}

export function NotesSection({ notes, locale, onSelectNote }: NotesSectionProps) {
  return (
    <section id="notes" className="section notes-section" data-reveal>
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">04 / Engineering Notes</p>
            <h2 className="section-title">
              {pick(locale, 'Ghi chú Kỹ thuật & Thực hành', 'Engineering Notes & Field Logs', '工程笔记与实战复盘')}
            </h2>
          </div>
          <p className="section-subtitle">
            {pick(
              locale,
              'Ghi chép ngắn gọn viết bằng Markdown về các bài toán thực tế mình trực tiếp xử lý giữa lập trình và sản xuất.',
              'Concise Markdown field notes documenting real engineering trade-offs from web apps and SMT factory workflows.',
              '基于 Markdown 整理的轻量技术笔记，记录 Web 应用与 SMT 车间自动化过程中的工程思考。',
            )}
          </p>
        </div>

        <div className="notes-grid">
          {notes.map((note) => (
            <article key={note.slug} className="surface-card note-card">
              <div>
                <div className="note-meta-top">
                  <span className="note-code">{note.code}</span>
                  <span>
                    {note.publishedAt} &middot; {note.readMinutes}{' '}
                    {pick(locale, 'phút đọc', 'min read', '分钟阅读')}
                  </span>
                </div>
                <h3 className="note-title">{note.title[locale]}</h3>
                <p className="note-summary">{note.summary[locale]}</p>
              </div>

              <div className="note-footer">
                <div className="skill-tags">
                  {note.tags.map((tag) => (
                    <span key={tag} className="mono-tag">
                      {tag}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className="project-detail-btn no-print"
                  onClick={() => onSelectNote(note)}
                >
                  <span>{pick(locale, 'Đọc bài viết', 'Read note', '阅读全文')}</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

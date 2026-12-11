import { useEffect, useMemo, type ReactNode } from 'react';
import { pick } from '../data/uiCopy.ts';
import type { EngineeringNote, Locale } from '../types/portfolio.ts';
import { parseMarkdownBlocks } from '../utils/markdown.ts';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './Icons.tsx';

interface NoteModalProps {
  note: EngineeringNote | null;
  notes: EngineeringNote[];
  locale: Locale;
  onClose: () => void;
  onSelectNote: (note: EngineeringNote) => void;
}

function renderInlineTokens(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((segment, index) => {
    if (segment.startsWith('`') && segment.endsWith('`')) {
      return <code key={index}>{segment.slice(1, -1)}</code>;
    }
    if (segment.startsWith('**') && segment.endsWith('**')) {
      return <strong key={index}>{segment.slice(2, -2)}</strong>;
    }
    return segment;
  });
}

export function NoteModal({
  note,
  notes,
  locale,
  onClose,
  onSelectNote,
}: NoteModalProps) {
  useEffect(() => {
    if (!note) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      const idx = notes.findIndex((item) => item.slug === note.slug);
      if (idx === -1) return;
      if (event.key === 'ArrowRight') {
        onSelectNote(notes[(idx + 1) % notes.length]);
      } else if (event.key === 'ArrowLeft') {
        onSelectNote(notes[(idx - 1 + notes.length) % notes.length]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [note, notes, onSelectNote]);

  const blocks = useMemo(
    () => (note ? parseMarkdownBlocks(note.bodyMarkdown) : []),
    [note],
  );

  if (!note) return null;

  const currentIdx = notes.findIndex((item) => item.slug === note.slug);
  const prevNote = notes[(currentIdx - 1 + notes.length) % notes.length];
  const nextNote = notes[(currentIdx + 1) % notes.length];

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-drawer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="case-drawer">
        <div className="case-drawer-header">
          <div className="case-drawer-nav">
            <span className="mono-tag">{note.code}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectNote(prevNote)}
              aria-label={pick(locale, 'Ghi chú trước', 'Previous note', '上一篇笔记')}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectNote(nextNote)}
              aria-label={pick(locale, 'Ghi chú tiếp theo', 'Next note', '下一篇笔记')}
            >
              <ChevronRightIcon />
            </button>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={pick(locale, 'Đóng bài viết', 'Close note reader', '关闭文章')}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="case-drawer-body">
          <div>
            <p className="case-drawer-eyebrow">
              MARKDOWN NOTE &middot; {note.publishedAt} &middot; {note.readMinutes}{' '}
              {pick(locale, 'PHÚT ĐỌC', 'MIN READ', '分钟阅读')}
            </p>
            <h3 id="note-drawer-title" className="case-drawer-title">
              {note.title[locale]}
            </h3>
            <p className="case-drawer-tagline">{note.summary[locale]}</p>
          </div>

          <div className="skill-tags">
            {note.tags.map((tag) => (
              <span key={tag} className="mono-tag">
                {tag}
              </span>
            ))}
          </div>

          {locale !== 'vi' && (
            <p className="form-status form-status--ok">
              {pick(
                locale,
                '',
                'Field note body is written in original Vietnamese — title, summary, and code snippets are shown directly.',
                '技术笔记正文保留越南语原文，标题、摘要与核心代码示例已本地化呈现。',
              )}
            </p>
          )}

          <article className="md-article">
            {blocks.map((block, idx) => {
              if (block.type === 'heading') {
                return block.level === 2 ? (
                  <h2 key={idx}>{block.text}</h2>
                ) : (
                  <h3 key={idx}>{block.text}</h3>
                );
              }
              if (block.type === 'callout') {
                return (
                  <blockquote key={idx} className="md-callout">
                    {renderInlineTokens(block.text)}
                  </blockquote>
                );
              }
              if (block.type === 'list') {
                return (
                  <ul key={idx} className="case-list">
                    {block.items.map((item) => (
                      <li key={item}>{renderInlineTokens(item)}</li>
                    ))}
                  </ul>
                );
              }
              if (block.type === 'code') {
                return (
                  <div key={idx} className="md-code-block">
                    <div className="md-code-lang">{block.language}</div>
                    <pre>
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }
              return <p key={idx}>{renderInlineTokens(block.text)}</p>;
            })}
          </article>
        </div>

        <div className="case-drawer-footer">
          <span className="kbd">
            ← / → {pick(locale, 'chuyển bài', 'navigate', '切换文章')} · ESC
          </span>
          <span className="mono-tag">src/content/notes/{note.slug}.md</span>
        </div>
      </div>
    </div>
  );
}

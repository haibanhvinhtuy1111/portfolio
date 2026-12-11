import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pick } from '../data/uiCopy.ts';
import type {
  EngineeringNote,
  Locale,
  ProfileData,
  ProjectItem,
  SkillsData,
} from '../types/portfolio.ts';
import {
  answerLocally,
  type TwinCitation,
} from '../utils/localTwinEngine.ts';
import { soundEngine } from '../utils/soundEngine.ts';
import { ArrowRightIcon, CloseIcon } from './Icons.tsx';

interface AiTwinDrawerProps {
  open: boolean;
  locale: Locale;
  profile: ProfileData;
  skills: SkillsData;
  projects: ProjectItem[];
  notes: EngineeringNote[];
  onClose: () => void;
  onNavigateCitation: (citation: TwinCitation) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engine?: 'gemini' | 'local';
  citations?: TwinCitation[];
}

export function AiTwinDrawer({
  open,
  locale,
  profile,
  skills,
  projects,
  notes,
  onClose,
  onNavigateCitation,
}: AiTwinDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  if (!open) return null;

  const starterPrompts = [
    pick(
      locale,
      'Tóm tắt thế mạnh kỹ thuật & SMT của Hải trong 30 giây',
      'Summarize Hải’s engineering & SMT strengths in 30 seconds',
      '用 30 秒总结范玉海的软件工程与 SMT 优势',
    ),
    pick(
      locale,
      'Hải thiết kế kiến trúc dự án haixemphim như thế nào?',
      'How is the Next.js haixemphim project architected?',
      'haixemphim 项目的 Next.js 技术架构是什么？',
    ),
    pick(
      locale,
      'Kinh nghiệm thực tế về vật tư SMT và tiếng Trung FDI?',
      'Tell me about SMT material control & Chinese FDI ops',
      '介绍一下外资厂 SMT 物料管控和中文沟通经验',
    ),
    pick(
      locale,
      'Các công cụ tự động hóa Python & AutoHotkey của Hải?',
      'What Python & AutoHotkey automation tools has Hải built?',
      '他在 Python 和 AutoHotkey 自动化方面做过哪些工具？',
    ),
  ];

  const askQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    soundEngine.play('click');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const localFallback = answerLocally(question, locale, {
      profile,
      skills,
      projects,
      notes,
    });

    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, locale }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        answer?: string;
        engine?: 'gemini';
      };

      if (response.ok && data.ok && data.answer) {
        soundEngine.play('confirm');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.answer ?? localFallback.text,
            engine: 'gemini',
            citations: localFallback.citations,
          },
        ]);
        setLoading(false);
        return;
      }
    } catch {
      // Seamlessly fall back to grounded local engine
    }

    // Brief natural cadence for local grounded response
    window.setTimeout(() => {
      soundEngine.play('confirm');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: localFallback.text,
          engine: 'local',
          citations: localFallback.citations,
        },
      ]);
      setLoading(false);
    }, 240);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void askQuestion(input);
  };

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-twin-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="case-drawer">
        <div className="case-drawer-header">
          <div className="case-drawer-nav">
            <span className="mono-tag">AI TWIN · VI/EN/中文</span>
            <span className="mono-tag">POST /api/ask</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={pick(locale, 'Đóng AI Twin', 'Close AI Twin', '关闭 AI 助手')}
          >
            <CloseIcon />
          </button>
        </div>

        <div ref={scrollRef} className="case-drawer-body">
          <div>
            <p className="case-drawer-eyebrow">GROUNDED INTERVIEW COPILOT</p>
            <h3 id="ai-twin-title" className="case-drawer-title">
              {pick(
                locale,
                'Hỏi đáp nhanh về hồ sơ Phạm Ngọc Hải',
                'Ask Phạm Ngọc Hải’s Engineering Twin',
                '范玉海个人履历 AI 问答助手',
              )}
            </h3>
            <p className="case-drawer-tagline">
              {pick(
                locale,
                'Trả lời dựa 100% trên dữ liệu thật của portfolio (Gemini API khi cấu hình trên Vercel + tự động fallback bộ suy luận cục bộ không bịa thông tin).',
                '100% grounded in verified portfolio data (Gemini API via Vercel serverless + automatic deterministic local fallback).',
                '严格基于已验证的作品集与履历数据作答（Vercel 接入 Gemini API，本地或离线自动无缝降级为本地精准检索引擎）。',
              )}
            </p>
          </div>

          {messages.length === 0 && (
            <div className="ai-starters">
              <p className="capability-tags-label">
                {pick(locale, 'Câu hỏi gợi ý cho HR / Tech Lead', 'Suggested recruiter prompts', '推荐面试官快捷提问')}
              </p>
              <div className="ai-starter-list">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="ai-starter-btn"
                    onClick={() => void askQuestion(prompt)}
                  >
                    <span>{prompt}</span>
                    <ArrowRightIcon />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.length > 0 && (
            <div className="ai-messages">
              {messages.map((msg) => (
                <div key={msg.id} className={`ai-bubble ai-bubble--${msg.role}`}>
                  <div className="ai-bubble-meta">
                    <span>
                      {msg.role === 'user'
                        ? pick(locale, 'Bạn', 'You', '您')
                        : 'Engineering Twin'}
                    </span>
                    {msg.engine && (
                      <span className="mono-tag">
                        {msg.engine === 'gemini' ? 'Gemini 2.5 Live' : 'Local Grounded'}
                      </span>
                    )}
                  </div>
                  <div className="ai-bubble-text">
                    {msg.text.split('\n').map((line, i) => (
                      <p key={i}>{line.replace(/\*\*/g, '') || '\u00A0'}</p>
                    ))}
                  </div>
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="ai-citations">
                      {msg.citations.map((cite) => (
                        <button
                          key={`${cite.type}-${cite.id}`}
                          type="button"
                          className="mono-tag mono-tag--interactive"
                          onClick={() => {
                            onClose();
                            onNavigateCitation(cite);
                          }}
                        >
                          <span>{cite.label}</span>
                          <span>→</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="ai-bubble ai-bubble--assistant">
                  <span className="ai-typing">
                    {pick(locale, 'Đang tổng hợp câu trả lời...', 'Synthesizing grounded answer...', '正在检索履历并生成回答…')}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <form className="case-drawer-footer ai-input-bar" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            id="ai-twin-input"
            type="text"
            className="form-control"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={pick(
              locale,
              'Hỏi bằng Tiếng Việt, English hoặc 中文...',
              'Ask in Vietnamese, English, or 中文...',
              '支持用中文、英语或越南语提问…',
            )}
          />
          <button
            id="ai-twin-send"
            type="submit"
            className="btn btn-accent btn-sm"
            disabled={loading || input.trim().length < 2}
          >
            {pick(locale, 'Hỏi', 'Ask', '发送')}
          </button>
        </form>
      </div>
    </div>
  );
}

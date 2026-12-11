import { useState, type FormEvent } from 'react';
import { pick } from '../data/uiCopy.ts';
import type { ContactChannel, ContactSubmission, Locale } from '../types/portfolio.ts';
import { copyToClipboard } from '../utils/clipboard.ts';
import {
  sanitizeContactInput,
  validateContactInput,
  type ContactValidationField,
} from '../utils/contactValidation.ts';
import { ArrowUpRightIcon, CheckIcon, CopyIcon, DownloadIcon } from './Icons.tsx';

interface ContactSectionProps {
  contacts: ContactChannel[];
  locale: Locale;
  onPrintCv: () => void;
  onNotify: (message: string) => void;
}

type SubmitState = 'idle' | 'submitting' | 'sent' | 'not-configured' | 'error';

export function ContactSection({ contacts, locale, onPrintCv, onNotify }: ContactSectionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [topic, setTopic] = useState<ContactSubmission['topic']>('software');
  const [message, setMessage] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ContactValidationField, string>>>({});
  const [submitState, setSubmitState] = useState<SubmitState>('idle');

  const emailAddress = contacts.find((c) => c.id === 'email')?.value ?? 'phamngochai@example.com';

  const handleCopy = async (channel: ContactChannel) => {
    const ok = await copyToClipboard(channel.value);
    if (ok) {
      setCopiedId(channel.id);
      onNotify(
        pick(
          locale,
          `Đã sao chép ${channel.value}`,
          `Copied ${channel.value} to clipboard`,
          `已复制 ${channel.value}`,
        ),
      );
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const errorCopy = (code: string | undefined): string | null => {
    if (!code) return null;
    if (code === 'name_too_short') {
      return pick(
        locale,
        'Vui lòng nhập tên (tối thiểu 2 ký tự).',
        'Please enter your name (at least 2 characters).',
        '请输入您的姓名（至少 2 个字符）。',
      );
    }
    if (code === 'contact_invalid') {
      return pick(
        locale,
        'Nhập Email hợp lệ, @telegram hoặc số điện thoại.',
        'Enter a valid email, @telegram handle, or phone number.',
        '请输入有效邮箱、@telegram 用户名或联系电话。',
      );
    }
    return pick(
      locale,
      'Nội dung lời nhắn cần tối thiểu 10 ký tự.',
      'Please enter at least 10 characters in your message.',
      '留言内容请不少于 10 个字符。',
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = sanitizeContactInput({
      name,
      contact,
      topic,
      message,
      companyWebsite,
      locale,
    });

    const validation = validateContactInput(payload);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setSubmitState('idle');
      return;
    }

    setFieldErrors({});
    setSubmitState('submitting');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; code?: string };

      if (response.ok && data.ok) {
        setSubmitState('sent');
        setName('');
        setContact('');
        setMessage('');
        onNotify(
          pick(
            locale,
            'Đã gửi lời nhắn thành công tới Telegram!',
            'Message delivered to Telegram!',
            '消息已成功推送至 Telegram！',
          ),
        );
        return;
      }

      if (response.status === 503 || response.status === 404 || data.code === 'TELEGRAM_NOT_CONFIGURED') {
        setSubmitState('not-configured');
        return;
      }

      setSubmitState('error');
    } catch {
      setSubmitState('not-configured');
    }
  };

  return (
    <section id="contact" className="section" data-reveal>
      <div className="container">
        <div className="contact-layout">
          <div className="contact-lead">
            <div>
              <p className="section-eyebrow">06 / Contact</p>
              <h2 className="section-title">
                {pick(locale, 'Kết nối & Trao đổi', 'Get in Touch', '联系与合作交流')}
              </h2>
            </div>

            <p className="contact-desc">
              {pick(
                locale,
                'Sẵn sàng trao đổi về cơ hội thực tập, vị trí Software Engineering, phát triển công cụ tự động hóa nội bộ hoặc vận hành quản lý vật tư SMT.',
                'Open to software engineering internships, internal automation tooling collaborations, and SMT production operations opportunities.',
                '欢迎联系交流软件工程实习、全职研发岗位、内部流程自动化工具开发或 SMT 物料产线运营机会。',
              )}
            </p>

            <div className="no-print" style={{ paddingTop: '0.25rem' }}>
              <button type="button" className="btn btn-primary" onClick={onPrintCv}>
                <DownloadIcon />
                <span>
                  {pick(locale, 'In / Lưu bản CV chuẩn A4', 'Export Clean A4 Resume', '导出标准 A4 简历')}
                </span>
              </button>
            </div>
          </div>

          <div className="contact-right-stack">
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
                        aria-label={`${pick(locale, 'Sao chép', 'Copy', '复制')} ${channel.label}`}
                      >
                        {copiedId === channel.id ? <CheckIcon /> : <CopyIcon />}
                        <span>
                          {copiedId === channel.id
                            ? pick(locale, 'Đã chép', 'Copied', '已复制')
                            : pick(locale, 'Copy', 'Copy', '复制')}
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

            {/* Interactive Serverless Contact Form -> /api/contact (Telegram Bot) */}
            <form
              id="contact-form"
              className="surface-card contact-form-card no-print"
              onSubmit={handleSubmit}
              noValidate
            >
              <div className="contact-form-head">
                <h3 className="contact-form-title">
                  {pick(
                    locale,
                    'Gửi lời nhắn trực tiếp (Serverless → Telegram)',
                    'Send a Direct Message (Serverless → Telegram)',
                    '在线留言直达（Serverless → Telegram）',
                  )}
                </h3>
                <span className="mono-tag">POST /api/contact</span>
              </div>

              <div className="contact-form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="contact-name">
                    {pick(locale, 'Họ tên / Công ty', 'Name / Company', '姓名 / 公司')}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    className="form-control"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={pick(locale, 'VD: Nguyễn Minh Quân', 'e.g. Alex Nguyen', '例如：陈工程师')}
                    required
                  />
                  {errorCopy(fieldErrors.name) && (
                    <span className="form-error">{errorCopy(fieldErrors.name)}</span>
                  )}
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="contact-reply">
                    {pick(locale, 'Email / @Telegram / SĐT', 'Email / @Telegram / Phone', '邮箱 / @Telegram / 电话')}
                  </label>
                  <input
                    id="contact-reply"
                    type="text"
                    className="form-control"
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                    placeholder="hr@company.com / @username"
                    required
                  />
                  {errorCopy(fieldErrors.contact) && (
                    <span className="form-error">{errorCopy(fieldErrors.contact)}</span>
                  )}
                </div>

                <div className="form-field form-field--full">
                  <label className="form-label" htmlFor="contact-topic">
                    {pick(locale, 'Chủ đề trao đổi', 'Topic', '沟通主题')}
                  </label>
                  <select
                    id="contact-topic"
                    className="form-control"
                    value={topic}
                    onChange={(event) =>
                      setTopic(event.target.value as ContactSubmission['topic'])
                    }
                  >
                    <option value="software">
                      {pick(locale, 'Cơ hội Software Engineering / Web App', 'Software Engineering / Web Role', '软件工程 / Web 开发岗位')}
                    </option>
                    <option value="automation">
                      {pick(locale, 'Công cụ Tự động hóa (Python / AutoHotkey)', 'Automation Tooling (Python / AHK)', '流程自动化脚本（Python / AHK）')}
                    </option>
                    <option value="smt">
                      {pick(locale, 'Vận hành & Vật tư SMT (FDI)', 'SMT Material & Production Operations', 'SMT 物料与产线运营')}
                    </option>
                    <option value="other">
                      {pick(locale, 'Trao đổi khác', 'Other Inquiry', '其他合作交流')}
                    </option>
                  </select>
                </div>

                <div className="form-field form-field--full">
                  <label className="form-label" htmlFor="contact-message">
                    {pick(locale, 'Nội dung lời nhắn', 'Message', '留言内容')}
                  </label>
                  <textarea
                    id="contact-message"
                    className="form-control form-textarea"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder={pick(
                      locale,
                      'Mô tả ngắn gọn cơ hội hoặc nội dung bạn muốn trao đổi...',
                      'Share a brief overview of the role, project, or collaboration...',
                      '请简述岗位信息、项目需求或合作意向……',
                    )}
                    required
                  />
                  {errorCopy(fieldErrors.message) && (
                    <span className="form-error">{errorCopy(fieldErrors.message)}</span>
                  )}
                </div>
              </div>

              {/* Hidden Honeypot Anti-Spam Input */}
              <div className="form-honeypot" aria-hidden="true">
                <label htmlFor="contact-company-url">Website</label>
                <input
                  id="contact-company-url"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={companyWebsite}
                  onChange={(event) => setCompanyWebsite(event.target.value)}
                />
              </div>

              {submitState === 'sent' && (
                <p className="form-status form-status--ok" role="status">
                  {pick(
                    locale,
                    'Cảm ơn bạn! Lời nhắn đã được gửi thẳng tới Telegram của Hải.',
                    'Thank you! Your message was delivered directly via Telegram.',
                    '感谢留言！您的消息已通过 Serverless 接口直达 Telegram。',
                  )}
                </p>
              )}

              {submitState === 'not-configured' && (
                <p className="form-status form-status--warn" role="status">
                  {pick(
                    locale,
                    `Endpoint /api/contact đã sẵn sàng (chỉ cần thêm TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID trên Vercel). Tạm thời bạn có thể gửi trực tiếp qua email ${emailAddress}.`,
                    `Serverless endpoint /api/contact is ready (configure TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in Vercel). Meanwhile, reach out directly via ${emailAddress}.`,
                    `Serverless 接口 /api/contact 已就绪（在 Vercel 配置 TELEGRAM_BOT_TOKEN 与 TELEGRAM_CHAT_ID 即可启用推送）。您也可直接发送邮件至 ${emailAddress}。`,
                  )}
                </p>
              )}

              {submitState === 'error' && (
                <p className="form-status form-status--err" role="alert">
                  {pick(
                    locale,
                    'Gửi chưa thành công, vui lòng thử lại sau ít phút hoặc liên hệ qua Email.',
                    'Delivery failed temporarily. Please retry shortly or email directly.',
                    '发送暂时失败，请稍后重试或直接通过上方邮箱联系。',
                  )}
                </p>
              )}

              <div className="form-footer">
                <span className="contact-hint">
                  {pick(
                    locale,
                    'Chống spam bằng honeypot & giới hạn tần suất IP.',
                    'Protected with honeypot spam guard & rate limiting.',
                    '内置蜜罐防垃圾校验与 IP 频次保护。',
                  )}
                </span>
                <button
                  id="contact-submit-btn"
                  type="submit"
                  className="btn btn-accent btn-sm"
                  disabled={submitState === 'submitting'}
                >
                  {submitState === 'submitting'
                    ? pick(locale, 'Đang gửi...', 'Sending...', '发送中…')
                    : pick(locale, 'Gửi tin nhắn', 'Send Message', '发送留言')}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}

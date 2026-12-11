import {
  sanitizeContactInput,
  validateContactInput,
} from '../src/utils/contactValidation.ts';

interface ServerlessRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: Record<string, unknown>) => void;
}

// Lightweight per-instance sliding window rate limit (5 requests / 10 minutes per IP)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string, now: number): boolean {
  const history = (ipHits.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, history);
    return true;
  }
  history.push(now);
  ipHits.set(ip, history);
  return false;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getClientIp(headers: ServerlessRequest['headers']): string {
  const forwarded = headers['x-forwarded-for'];
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(',')[0].trim();
  }
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return 'unknown';
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  let rawBody: unknown = req.body;
  if (typeof rawBody === 'string') {
    try {
      rawBody = JSON.parse(rawBody);
    } catch {
      return res.status(400).json({ ok: false, code: 'INVALID_JSON' });
    }
  }

  const submission = sanitizeContactInput(rawBody);

  // Silent success when hidden honeypot field is filled by automated bots
  if (submission.companyWebsite && submission.companyWebsite.length > 0) {
    return res.status(200).json({ ok: true, delivered: 'filtered' });
  }

  const validation = validateContactInput(submission);
  if (!validation.valid) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      fields: validation.errors,
    });
  }

  const ip = getClientIp(req.headers);
  if (isRateLimited(ip, Date.now())) {
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    return res.status(503).json({
      ok: false,
      code: 'TELEGRAM_NOT_CONFIGURED',
    });
  }

  const topicLabels: Record<string, string> = {
    software: 'Software Engineering',
    automation: 'Automation Tooling',
    smt: 'SMT Operations',
    other: 'General Inquiry',
  };

  const telegramMessage = [
    '<b>New Portfolio Message · phamngochai.cv</b>',
    '',
    `<b>From:</b> ${escapeHtml(submission.name)}`,
    `<b>Contact:</b> ${escapeHtml(submission.contact)}`,
    `<b>Topic:</b> ${escapeHtml(topicLabels[submission.topic] ?? submission.topic)}`,
    `<b>Locale:</b> ${escapeHtml((submission.locale ?? 'vi').toUpperCase())}`,
    '',
    '<b>Message:</b>',
    escapeHtml(submission.message),
  ].join('\n');

  try {
    const tgResponse = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: telegramMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      },
    );

    if (!tgResponse.ok) {
      return res.status(502).json({ ok: false, code: 'TELEGRAM_DELIVERY_FAILED' });
    }

    return res.status(200).json({ ok: true, delivered: 'telegram' });
  } catch {
    return res.status(502).json({ ok: false, code: 'TELEGRAM_NETWORK_ERROR' });
  }
}

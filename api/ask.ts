import profileJson from '../src/data/profile.json' with { type: 'json' };
import projectsJson from '../src/data/projects.json' with { type: 'json' };
import skillsJson from '../src/data/skills.json' with { type: 'json' };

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

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 12;
const ipBuckets = new Map<string, number[]>();

function isRateLimited(ip: string, now: number): boolean {
  const hits = (ipBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) {
    ipBuckets.set(ip, hits);
    return true;
  }
  hits.push(now);
  ipBuckets.set(ip, hits);
  return false;
}

function getIp(headers: ServerlessRequest['headers']): string {
  const fwd = headers['x-forwarded-for'];
  if (Array.isArray(fwd) && fwd[0]) return fwd[0].split(',')[0].trim();
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return 'unknown';
}

const SYSTEM_PROMPT = [
  'You are the grounded Engineering Twin assistant on Phạm Ngọc Hải’s portfolio (phamngochai.cv).',
  'Answer concisely, accurately, and professionally using ONLY the verified portfolio context below.',
  'Reply in the user’s language (Vietnamese, English, or Simplified Chinese). Never invent degrees, employers, or metrics not present in the context.',
  '',
  `PROFILE: ${JSON.stringify({ name: profileJson.name, headline: profileJson.headline, bio: profileJson.bio, journey: profileJson.journey })}`,
  `SKILLS: ${JSON.stringify(skillsJson)}`,
  `PROJECTS: ${JSON.stringify(projectsJson.map((p) => ({ code: p.code, id: p.id, title: p.title, stack: p.stack, solution: p.solution, demoUrl: p.demoUrl, repoUrl: p.repoUrl })))}`,
].join('\n');

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return res.status(400).json({ ok: false, code: 'INVALID_JSON' });
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
  const locale = typeof body.locale === 'string' ? body.locale : 'vi';

  if (question.length < 2) {
    return res.status(400).json({ ok: false, code: 'EMPTY_QUESTION' });
  }

  if (isRateLimited(getIp(req.headers), Date.now())) {
    return res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ ok: false, code: 'AI_NOT_CONFIGURED' });
  }

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: `[Preferred UI locale: ${locale}]\n${question}` }],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 450,
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      return res.status(502).json({ ok: false, code: 'UPSTREAM_ERROR' });
    }

    const payload = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const answer = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!answer) {
      return res.status(502).json({ ok: false, code: 'EMPTY_COMPLETION' });
    }

    return res.status(200).json({ ok: true, engine: 'gemini', answer });
  } catch {
    return res.status(502).json({ ok: false, code: 'NETWORK_ERROR' });
  }
}

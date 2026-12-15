/**
 * Username & display text sanitization:
 * - Strips ASCII/Unicode control chars, bidi overrides, zero-width spoofing chars
 * - Masks basic Vietnamese & English profanity tokens
 * - Truncates overly long names cleanly
 * - Generates clean 1-2 char initials fallback when TikTok avatar URL fails
 */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const BANNED_WORDS: readonly string[] = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'porn',
  'nigger',
  'faggot',
  'ditme',
  'dit me',
  'dmm',
  'dcm',
  'vkl',
  'vcl',
  'lon',
  'buoi',
  'cặc',
  'lồn',
  'địt',
  'đụ',
  'chó đẻ',
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PROFANITY_PATTERNS: readonly RegExp[] = BANNED_WORDS.map(
  (word) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'giu'),
);

export function sanitizeUsername(raw: string, maxLength = 18): string {
  let cleaned = (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Tay Đua';

  for (const pattern of PROFANITY_PATTERNS) {
    cleaned = cleaned.replace(pattern, '***');
  }

  // Slice by Unicode codepoints so emoji/Vietnamese combining sequences aren't split mid-surrogate
  const chars = Array.from(cleaned);
  if (chars.length > maxLength) {
    return `${chars.slice(0, Math.max(1, maxLength - 1)).join('').trimEnd()}…`;
  }
  return cleaned;
}

export function sanitizeUniqueId(raw: string, maxLength = 24): string {
  const cleaned = (raw ?? '')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/^@+/, '')
    .replace(/[^\p{L}\p{N}._-]/gu, '')
    .trim();

  if (!cleaned) return 'viewer';
  const chars = Array.from(cleaned);
  return chars.slice(0, maxLength).join('');
}

export function computeInitials(nickname: string, uniqueId: string): string {
  const cleanNick = (nickname || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  const cleanId = (uniqueId || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  const source = cleanNick || cleanId;
  if (!source) return 'TD';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const a = Array.from(parts[0] ?? '')[0] ?? '';
    const b = Array.from(parts[1] ?? '')[0] ?? '';
    const pair = (a + b).toUpperCase();
    if (pair.length > 0) return pair;
  }
  const letters = Array.from(source.replace(/\s+/g, '')).slice(0, 2).join('').toUpperCase();
  return letters || 'TD';
}

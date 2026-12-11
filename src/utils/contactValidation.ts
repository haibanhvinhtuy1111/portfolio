import type { ContactSubmission, Locale } from '../types/portfolio.ts';

export type ContactValidationField = 'name' | 'contact' | 'message';

export interface ContactValidationResult {
  valid: boolean;
  errors: Partial<Record<ContactValidationField, string>>;
}

const VALID_TOPICS = new Set<ContactSubmission['topic']>(['software', 'automation', 'smt', 'other']);
const VALID_LOCALES = new Set<Locale>(['vi', 'en', 'zh']);

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function sanitizeContactInput(raw: unknown): ContactSubmission {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const topicRaw = typeof source.topic === 'string' ? source.topic : 'software';
  const localeRaw = typeof source.locale === 'string' ? source.locale : 'vi';

  return {
    name: cleanText(source.name, 80),
    contact: cleanText(source.contact, 120),
    topic: VALID_TOPICS.has(topicRaw as ContactSubmission['topic'])
      ? (topicRaw as ContactSubmission['topic'])
      : 'other',
    message: cleanText(source.message, 1500),
    companyWebsite: cleanText(source.companyWebsite, 120),
    locale: VALID_LOCALES.has(localeRaw as Locale) ? (localeRaw as Locale) : 'vi',
  };
}

export function validateContactInput(input: ContactSubmission): ContactValidationResult {
  const errors: Partial<Record<ContactValidationField, string>> = {};

  if (input.name.length < 2) {
    errors.name = 'name_too_short';
  }

  const looksLikeContact =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contact) ||
    /^@[a-zA-Z0-9_]{3,}$/.test(input.contact) ||
    /^[+\d][\d\s().-]{7,}$/.test(input.contact);

  if (!looksLikeContact) {
    errors.contact = 'contact_invalid';
  }

  if (input.message.length < 10) {
    errors.message = 'message_too_short';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

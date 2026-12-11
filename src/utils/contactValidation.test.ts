import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeContactInput, validateContactInput } from './contactValidation.ts';

test('validateContactInput accepts valid email, Telegram handle, or phone contact', () => {
  const withEmail = sanitizeContactInput({
    name: 'Nguyễn Minh Quân',
    contact: 'quan@company.vn',
    topic: 'software',
    message: 'Chào Hải, bên mình muốn trao đổi về vị trí Software Engineering Intern.',
  });
  assert.equal(validateContactInput(withEmail).valid, true);

  const withTelegram = sanitizeContactInput({
    name: 'Chen Wei',
    contact: '@chenwei_smt',
    topic: 'smt',
    message: 'Hi Hai, we would like to discuss an SMT automation collaboration.',
  });
  assert.equal(validateContactInput(withTelegram).valid, true);
});

test('validateContactInput flags short name, invalid contact, and short message', () => {
  const invalid = sanitizeContactInput({
    name: 'A',
    contact: 'invalid',
    topic: 'unknown-topic',
    message: 'hi',
  });
  assert.equal(invalid.topic, 'other');

  const result = validateContactInput(invalid);
  assert.equal(result.valid, false);
  assert.equal(result.errors.name, 'name_too_short');
  assert.equal(result.errors.contact, 'contact_invalid');
  assert.equal(result.errors.message, 'message_too_short');
});

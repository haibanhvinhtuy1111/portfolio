import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFrontmatter, parseMarkdownBlocks } from './markdown.ts';

test('parseFrontmatter extracts key-value metadata and body text', () => {
  const raw = [
    '---',
    'slug: smt-bom',
    'code: NOTE-01',
    'title_vi: "Đối chiếu BOM SMT"',
    '---',
    '',
    '## Tổng quan',
    'Đoạn văn kiểm thử.',
  ].join('\n');

  const { meta, body } = parseFrontmatter(raw);
  assert.equal(meta.slug, 'smt-bom');
  assert.equal(meta.code, 'NOTE-01');
  assert.equal(meta.title_vi, 'Đối chiếu BOM SMT');
  assert.equal(body.startsWith('## Tổng quan'), true);
});

test('parseMarkdownBlocks parses headings, paragraphs, lists, callouts, and code fences', () => {
  const md = [
    '## Architecture',
    'Line one of paragraph.',
    '',
    '> Key insight for SMT lines.',
    '',
    '- Point A',
    '- Point B',
    '',
    '```python',
    'print("ready")',
    '```',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks.length, 5);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'callout');
  assert.equal(blocks[3].type, 'list');
  assert.equal(blocks[4].type, 'code');
  if (blocks[4].type === 'code') {
    assert.equal(blocks[4].language, 'python');
    assert.equal(blocks[4].code, 'print("ready")');
  }
});

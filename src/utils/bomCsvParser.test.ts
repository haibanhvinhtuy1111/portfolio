import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSampleBomCsv, parseBomCsv } from './bomCsvParser.ts';

test('parseBomCsv parses standard BOM CSV with UTF-8 BOM and quoted descriptions', () => {
  const csv = [
    '\uFEFFPartNumber,Description,Package,FeederSlot,QtyPerBoard,OnHandQty,ReelSize',
    'RC0402-10K,"RES 10K, 1%, 0402",0402,F-01A,8,"15,000",10000',
    'CC0603-100N,CAP 0.1UF X7R,0603,F-02B,4,3200,4000',
  ].join('\n');

  const result = parseBomCsv(csv);
  assert.equal(result.error, undefined);
  assert.equal(result.skippedRows, 0);
  assert.equal(result.components.length, 2);
  assert.equal(result.components[0].description, 'RES 10K, 1%, 0402');
  assert.equal(result.components[0].onHandQty, 15000);
  assert.equal(result.components[1].feederSlot, 'F-02B');
});

test('parseBomCsv accepts flexible column aliases and skips malformed rows', () => {
  const csv = [
    'MPN,Qty,Stock',
    'STM32F103C8T6,1,900',
    'BAD-ROW,0,100',
    'AMS1117-3.3,2,2500',
  ].join('\r\n');

  const result = parseBomCsv(csv);
  assert.equal(result.error, undefined);
  assert.equal(result.components.length, 2);
  assert.equal(result.skippedRows, 1);
  assert.equal(result.components[0].feederSlot, 'F-01');
  assert.equal(result.components[1].reelSize, 4000);
});

test('parseBomCsv rejects files missing required columns', () => {
  const csv = 'Name,Package\nResistor,0402';
  const result = parseBomCsv(csv);
  assert.equal(result.error, 'missing-columns');
  assert.equal(result.components.length, 0);
});

test('buildSampleBomCsv round-trips cleanly back through parseBomCsv', () => {
  const csv = buildSampleBomCsv([
    {
      partNumber: 'LED-0603-GRN',
      description: 'LED GREEN, SMD',
      package: '0603',
      feederSlot: 'F-09A',
      qtyPerBoard: 3,
      onHandQty: 4200,
      reelSize: 4000,
    },
  ]);

  const parsed = parseBomCsv(csv);
  assert.equal(parsed.components.length, 1);
  assert.equal(parsed.components[0].partNumber, 'LED-0603-GRN');
  assert.equal(parsed.components[0].description, 'LED GREEN, SMD');
});

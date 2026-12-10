import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileBom, reconcileBomLine } from './bomReconciler.ts';

const sampleLine = {
  partNumber: 'RC0402JR-0710KL',
  description: 'RES 10K OHM 5%',
  package: '0402',
  feederSlot: 'F-01A',
  qtyPerBoard: 10,
  onHandQty: 12000,
  reelSize: 10000,
};

test('reconcileBomLine computes base requirement, attrition allowance, and READY status', () => {
  const result = reconcileBomLine(sampleLine, 1000, 1.5);
  assert.equal(result.baseRequired, 10000);
  assert.equal(result.attritionAllowance, 150);
  assert.equal(result.totalRequired, 10150);
  assert.equal(result.balance, 1850);
  assert.equal(result.reelsNeeded, 2);
  assert.equal(result.status, 'ready');
});

test('reconcileBomLine flags SHORTAGE when on-hand quantity falls below total required', () => {
  const result = reconcileBomLine({ ...sampleLine, onHandQty: 9500 }, 1000, 2);
  assert.equal(result.totalRequired, 10200);
  assert.equal(result.balance, -700);
  assert.equal(result.status, 'shortage');
  assert.equal(result.coveragePct, 93);
});

test('reconcileBom computes overall readiness and maxBuildableBoards across BOM lines', () => {
  const summary = reconcileBom(
    [
      sampleLine,
      {
        partNumber: 'USB-C-16P-SMD',
        description: 'USB-C Connector',
        package: 'SMD-16P',
        feederSlot: 'F-18C',
        qtyPerBoard: 1,
        onHandQty: 800,
        reelSize: 1000,
      },
    ],
    {
      workOrder: 'WO-TEST-01',
      buildQty: 1000,
      attritionPct: 0,
    },
  );

  assert.equal(summary.shortageCount, 1);
  assert.equal(summary.readyCount, 1);
  assert.equal(summary.readinessPct, 50);
  assert.equal(summary.maxBuildableBoards, 800);
});

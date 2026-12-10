import type {
  BomLineInput,
  BomSummary,
  KittingStatus,
  ReconciledBomLine,
} from '../types/portfolio.ts';

export interface ReconcileOptions {
  workOrder: string;
  buildQty: number;
  attritionPct: number;
  simulateShortage?: boolean;
}

export function reconcileBomLine(
  item: BomLineInput,
  buildQty: number,
  attritionPct: number,
): ReconciledBomLine {
  const safeBuildQty = Math.max(1, Math.round(buildQty));
  const safeAttrition = Math.max(0, attritionPct);
  const baseRequired = item.qtyPerBoard * safeBuildQty;
  const attritionAllowance = Math.ceil(baseRequired * (safeAttrition / 100));
  const totalRequired = baseRequired + attritionAllowance;
  const balance = item.onHandQty - totalRequired;
  const reelsNeeded = Math.ceil(totalRequired / Math.max(item.reelSize, 1));
  const coveragePct = Math.min(100, Math.round((item.onHandQty / Math.max(totalRequired, 1)) * 100));

  const lowBufferThreshold = Math.max(Math.ceil(totalRequired * 0.1), item.qtyPerBoard * 50);

  let status: KittingStatus = 'ready';
  if (balance < 0) {
    status = 'shortage';
  } else if (balance < lowBufferThreshold) {
    status = 'low-buffer';
  }

  return {
    ...item,
    baseRequired,
    attritionAllowance,
    totalRequired,
    balance,
    reelsNeeded,
    coveragePct,
    status,
  };
}

export function reconcileBom(
  components: BomLineInput[],
  options: ReconcileOptions,
): BomSummary {
  const adjustedComponents = options.simulateShortage
    ? components.map((item) =>
        item.partNumber === 'CC0603KRX7R9BB104'
          ? { ...item, onHandQty: Math.round(item.onHandQty * 0.62) }
          : item,
      )
    : components;

  const lines = adjustedComponents.map((item) =>
    reconcileBomLine(item, options.buildQty, options.attritionPct),
  );

  let readyCount = 0;
  let lowBufferCount = 0;
  let shortageCount = 0;
  let maxBuildableBoards = Number.POSITIVE_INFINITY;

  const multiplier = 1 + Math.max(0, options.attritionPct) / 100;

  for (const line of lines) {
    if (line.status === 'ready') readyCount += 1;
    else if (line.status === 'low-buffer') lowBufferCount += 1;
    else shortageCount += 1;

    const boardsSupported = Math.floor(line.onHandQty / (line.qtyPerBoard * multiplier));
    if (boardsSupported < maxBuildableBoards) {
      maxBuildableBoards = boardsSupported;
    }
  }

  const readinessPct =
    lines.length === 0
      ? 0
      : Math.round(((readyCount + lowBufferCount) / lines.length) * 100);

  return {
    workOrder: options.workOrder,
    buildQty: Math.max(1, Math.round(options.buildQty)),
    attritionPct: Math.max(0, options.attritionPct),
    totalParts: lines.length,
    readyCount,
    lowBufferCount,
    shortageCount,
    readinessPct,
    maxBuildableBoards: Number.isFinite(maxBuildableBoards) ? maxBuildableBoards : 0,
    lines,
  };
}

import type { BomLineInput } from '../types/portfolio.ts';

export interface BomCsvParseResult {
  components: BomLineInput[];
  skippedRows: number;
  error?: 'empty' | 'missing-columns' | 'no-valid-rows';
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  cells.push(current.trim());
  return cells;
}

function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findColumnIndex(headers: string[], aliases: readonly string[]): number {
  for (const alias of aliases) {
    const idx = headers.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[,\s]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

export function parseBomCsv(csvText: string): BomCsvParseResult {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return { components: [], skippedRows: 0, error: 'empty' };
  }

  const headers = parseCsvRow(lines[0]).map(normalizeHeader);

  const partIdx = findColumnIndex(headers, ['partnumber', 'partno', 'mpn', 'part', 'sku', 'code']);
  const descIdx = findColumnIndex(headers, ['description', 'desc', 'name', 'spec']);
  const pkgIdx = findColumnIndex(headers, ['package', 'footprint', 'pkg', 'case']);
  const feederIdx = findColumnIndex(headers, ['feederslot', 'feeder', 'slot', 'station']);
  const qtyIdx = findColumnIndex(headers, ['qtyperboard', 'qty', 'perboard', 'usage', 'bomqty']);
  const stockIdx = findColumnIndex(headers, ['onhandqty', 'onhand', 'stock', 'inventory', 'warehouse']);
  const reelIdx = findColumnIndex(headers, ['reelsize', 'spq', 'reel', 'packqty']);

  if (partIdx === -1 || qtyIdx === -1 || stockIdx === -1) {
    return { components: [], skippedRows: 0, error: 'missing-columns' };
  }

  const components: BomLineInput[] = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const row = parseCsvRow(lines[i]);
    const partNumber = (row[partIdx] ?? '').trim();
    const qtyPerBoard = parsePositiveNumber(row[qtyIdx], 0);
    const onHandQty = parsePositiveNumber(row[stockIdx], -1);

    if (!partNumber || qtyPerBoard <= 0 || onHandQty < 0) {
      skippedRows += 1;
      continue;
    }

    components.push({
      partNumber,
      description: (descIdx !== -1 ? row[descIdx] : '') || 'SMD Component',
      package: (pkgIdx !== -1 ? row[pkgIdx] : '') || 'SMD',
      feederSlot: (feederIdx !== -1 ? row[feederIdx] : '') || `F-${String(i).padStart(2, '0')}`,
      qtyPerBoard,
      onHandQty,
      reelSize: Math.max(1, parsePositiveNumber(reelIdx !== -1 ? row[reelIdx] : undefined, 4000)),
    });
  }

  if (components.length === 0) {
    return { components: [], skippedRows, error: 'no-valid-rows' };
  }

  return { components, skippedRows };
}

export function buildSampleBomCsv(components: BomLineInput[]): string {
  const header = 'PartNumber,Description,Package,FeederSlot,QtyPerBoard,OnHandQty,ReelSize';
  const rows = components.map((item) =>
    [
      item.partNumber,
      item.description.includes(',') ? `"${item.description}"` : item.description,
      item.package,
      item.feederSlot,
      item.qtyPerBoard,
      item.onHandQty,
      item.reelSize,
    ].join(','),
  );
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

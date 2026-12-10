import type { BomSummary } from '../types/portfolio.ts';

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadBomReportCsv(summary: BomSummary): void {
  const headers = [
    'WorkOrder',
    'PartNumber',
    'Description',
    'Package',
    'FeederSlot',
    'QtyPerBoard',
    'BuildQty',
    'AttritionPct',
    'TotalRequired',
    'OnHandQty',
    'Balance',
    'ReelsNeeded',
    'Status',
  ];

  const rows = summary.lines.map((line) => [
    summary.workOrder,
    line.partNumber,
    line.description,
    line.package,
    line.feederSlot,
    line.qtyPerBoard,
    summary.buildQty,
    summary.attritionPct,
    line.totalRequired,
    line.onHandQty,
    line.balance,
    line.reelsNeeded,
    line.status.toUpperCase(),
  ]);

  const csvBody = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  // Prefix UTF-8 BOM so Microsoft Excel opens Vietnamese/UTF-8 headers cleanly
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${summary.workOrder.toLowerCase()}-kitting-${summary.buildQty}pcs.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

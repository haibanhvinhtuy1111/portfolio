import { useMemo, useRef, useState } from 'react';
import bomReconcilerPy from '../../tools/smt-automation/bom_reconciler.py?raw';
import mesMacroAhk from '../../tools/smt-automation/mes_quick_entry.ahk?raw';
import { pick } from '../data/uiCopy.ts';
import type { BomLineInput, BomSampleData, KittingStatus, Locale } from '../types/portfolio.ts';
import { buildSampleBomCsv, parseBomCsv } from '../utils/bomCsvParser.ts';
import { reconcileBom } from '../utils/bomReconciler.ts';
import { copyToClipboard } from '../utils/clipboard.ts';
import { downloadBomReportCsv } from '../utils/exportCsv.ts';
import { CheckIcon, CopyIcon, DownloadIcon } from './Icons.tsx';

interface SmtWorkbenchProps {
  bomSample: BomSampleData;
  locale: Locale;
  onNotify: (message: string) => void;
}

type WorkbenchTab = 'simulator' | 'code';
type SourceFileTab = 'python' | 'ahk';

const QTY_PRESETS = [500, 1000, 1200, 1800, 2400] as const;

function highlightLine(line: string, lang: SourceFileTab) {
  const trimmed = line.trimStart();
  const isComment =
    (lang === 'python' && trimmed.startsWith('#')) ||
    (lang === 'ahk' && trimmed.startsWith(';'));

  if (isComment) {
    return <span className="code-comment">{line}</span>;
  }

  const pyKeywords = /^(from|import|def|class|return|if|elif|else|for|in|with|as)\b/;
  const ahkKeywords = /^(#Requires|#SingleInstance|global|if|return)\b/;
  const match = lang === 'python' ? trimmed.match(pyKeywords) : trimmed.match(ahkKeywords);

  if (match) {
    const idx = line.indexOf(match[0]);
    return (
      <>
        {line.slice(0, idx)}
        <span className="code-keyword">{match[0]}</span>
        {line.slice(idx + match[0].length)}
      </>
    );
  }

  return line;
}

export function SmtWorkbench({ bomSample, locale, onNotify }: SmtWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('simulator');
  const [sourceTab, setSourceTab] = useState<SourceFileTab>('python');
  const [components, setComponents] = useState<BomLineInput[]>(() => bomSample.components);
  const [workOrderLabel, setWorkOrderLabel] = useState<string>(bomSample.workOrder);
  const [isCustomBom, setIsCustomBom] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [buildQty, setBuildQty] = useState<number>(bomSample.defaultBuildQty);
  const [attritionPct, setAttritionPct] = useState<number>(bomSample.defaultAttritionPct);
  const [simulateShortage, setSimulateShortage] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(
    () =>
      reconcileBom(components, {
        workOrder: workOrderLabel,
        buildQty,
        attritionPct,
        simulateShortage,
      }),
    [components, workOrderLabel, buildQty, attritionPct, simulateShortage],
  );

  const activeSource = sourceTab === 'python' ? bomReconcilerPy : mesMacroAhk;
  const activeLines = useMemo(() => activeSource.trimEnd().split('\n'), [activeSource]);

  const statusText = (status: KittingStatus) => {
    if (status === 'ready') return pick(locale, 'Đủ vật tư', 'READY', '齐套就绪');
    if (status === 'low-buffer') return pick(locale, 'Dự phòng thấp', 'LOW BUFFER', '余量偏低');
    return pick(locale, 'Thiếu hàng', 'SHORTAGE', '缺料预警');
  };

  const handleStockChange = (partNumber: string, rawValue: string) => {
    const numeric = Math.max(0, Math.min(9_999_999, Math.round(Number(rawValue) || 0)));
    setSimulateShortage(false);
    setComponents((prev) =>
      prev.map((item) =>
        item.partNumber === partNumber ? { ...item, onHandQty: numeric } : item,
      ),
    );
  };

  const handleCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBomCsv(text);
      if (parsed.error || parsed.components.length === 0) {
        onNotify(
          pick(
            locale,
            'File CSV cần có các cột PartNumber, QtyPerBoard và OnHandQty.',
            'CSV must contain PartNumber, QtyPerBoard, and OnHandQty columns.',
            'CSV 文件需包含 PartNumber、QtyPerBoard 和 OnHandQty 列。',
          ),
        );
        return;
      }

      const cleanName = file.name.replace(/\.csv$/i, '').toUpperCase().slice(0, 24);
      setComponents(parsed.components);
      setWorkOrderLabel(cleanName || 'CUSTOM-BOM');
      setIsCustomBom(true);
      setSimulateShortage(false);
      onNotify(
        pick(
          locale,
          `Đã nạp ${parsed.components.length} mã linh kiện từ ${file.name}`,
          `Loaded ${parsed.components.length} BOM lines from ${file.name}`,
          `已从 ${file.name} 导入 ${parsed.components.length} 条物料记录`,
        ),
      );
    } catch {
      onNotify(
        pick(
          locale,
          'Không thể đọc tệp CSV đã chọn.',
          'Unable to read the selected CSV file.',
          '无法读取所选 CSV 文件。',
        ),
      );
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildSampleBomCsv(bomSample.components);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-smt-bom.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(
      pick(
        locale,
        'Đã tải file mẫu sample-smt-bom.csv',
        'Downloaded sample-smt-bom.csv template',
        '已下载示例模板 sample-smt-bom.csv',
      ),
    );
  };

  const handleResetBom = () => {
    setComponents(bomSample.components);
    setWorkOrderLabel(bomSample.workOrder);
    setBuildQty(bomSample.defaultBuildQty);
    setAttritionPct(bomSample.defaultAttritionPct);
    setSimulateShortage(false);
    setIsCustomBom(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onNotify(
      pick(
        locale,
        'Đã khôi phục bộ dữ liệu BOM mặc định',
        'Restored default SMT BOM dataset',
        '已恢复默认 SMT BOM 示例数据',
      ),
    );
  };

  const handleExportCsv = () => {
    downloadBomReportCsv(summary);
    onNotify(
      pick(
        locale,
        `Đã xuất file CSV báo cáo kitting (${summary.workOrder})`,
        `Exported kitting report CSV (${summary.workOrder})`,
        `已导出齐套分析报表 CSV（${summary.workOrder}）`,
      ),
    );
  };

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(activeSource);
    if (ok) {
      setCopiedCode(true);
      onNotify(
        pick(
          locale,
          `Đã sao chép mã nguồn ${sourceTab === 'python' ? 'bom_reconciler.py' : 'mes_quick_entry.ahk'}`,
          `Copied ${sourceTab === 'python' ? 'bom_reconciler.py' : 'mes_quick_entry.ahk'}`,
          `已复制源码 ${sourceTab === 'python' ? 'bom_reconciler.py' : 'mes_quick_entry.ahk'}`,
        ),
      );
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  return (
    <section id="smt-lab" className="section workbench-section" data-reveal>
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">03 / Interactive SMT Lab</p>
            <h2 className="section-title">
              {pick(
                locale,
                'Công cụ Đối chiếu BOM & Phủ vật tư SMT',
                'Live SMT BOM & Feeder Coverage Workbench',
                'SMT 工单 BOM 齐套核对与飞达覆盖率工作台',
              )}
            </h2>
          </div>
          <p className="section-subtitle">
            {pick(
              locale,
              'Kéo-thả file BOM .csv thật, chỉnh sửa trực tiếp tồn kho từng dòng, theo dõi biểu đồ phủ linh kiện theo feeder và xuất báo cáo CSV tương thích Excel.',
              'Drop a real .csv BOM file, edit warehouse stock inline per row, inspect per-feeder coverage bars, and export Excel-ready kitting CSV reports.',
              '支持拖拽上传真实 BOM .csv 文件、表格行内实时修改库存、查看各飞达站位覆盖率柱状图，并一键导出 Excel 兼容齐套报表。',
            )}
          </p>
        </div>

        <div className="surface-card workbench-shell">
          <div className="workbench-topbar">
            <div className="workbench-meta">
              <span>
                WO: <strong>{workOrderLabel}</strong>
              </span>
              <span aria-hidden="true">/</span>
              <span>{bomSample.line}</span>
              <span aria-hidden="true">/</span>
              <span>
                {isCustomBom
                  ? pick(locale, 'BOM tải lên (.csv)', 'Uploaded CSV BOM', '已导入自定义 CSV')
                  : bomSample.boardRevision}
              </span>
            </div>

            <div className="segmented" role="tablist" aria-label="SMT Lab mode">
              <button
                id="lab-tab-simulator"
                type="button"
                role="tab"
                aria-selected={activeTab === 'simulator'}
                className="segmented-btn"
                onClick={() => setActiveTab('simulator')}
              >
                {pick(locale, 'Công cụ BOM', 'BOM Workbench', 'BOM 核对工具')}
              </button>
              <button
                id="lab-tab-code"
                type="button"
                role="tab"
                aria-selected={activeTab === 'code'}
                className="segmented-btn"
                onClick={() => setActiveTab('code')}
              >
                {pick(locale, 'Mã nguồn Python / AHK', 'Python / AHK Source', 'Python / AHK 源码')}
              </button>
            </div>
          </div>

          <div className="workbench-body">
            {activeTab === 'simulator' ? (
              <>
                {/* Drag & Drop CSV Upload Bar */}
                <div
                  className="bom-upload-bar"
                  data-dragging={isDragging}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    const file = event.dataTransfer.files[0];
                    if (file) void handleCsvFile(file);
                  }}
                >
                  <div className="bom-upload-copy">
                    <span className="bom-upload-title">
                      {pick(
                        locale,
                        'Kéo-thả hoặc chọn file BOM (.csv) để kiểm tra ngay',
                        'Drag & drop or choose a .csv BOM file to reconcile live',
                        '拖拽或选择本地 BOM (.csv) 文件即可即时核对',
                      )}
                    </span>
                    <span className="bom-upload-sub">
                      Columns: PartNumber, QtyPerBoard, OnHandQty [, Description, Package, FeederSlot, ReelSize]
                    </span>
                  </div>

                  <div className="bom-upload-actions">
                    <input
                      ref={fileInputRef}
                      id="bom-csv-input"
                      type="file"
                      accept=".csv,text/csv"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleCsvFile(file);
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {pick(locale, 'Tải lên CSV', 'Upload CSV', '上传 CSV')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleDownloadSampleCsv}
                    >
                      {pick(locale, 'Tải mẫu CSV', 'Sample CSV', '示例模板')}
                    </button>
                    <button
                      id="bom-reset-btn"
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleResetBom}
                    >
                      {pick(locale, 'Đặt lại', 'Reset', '重置')}
                    </button>
                  </div>
                </div>

                {/* Build Quantity & Feeder Attrition Controls */}
                <div className="workbench-controls">
                  <div className="control-group">
                    <div className="control-label-row">
                      <label htmlFor="bom-build-qty">
                        {pick(
                          locale,
                          'Sản lượng lệnh sản xuất (PCB)',
                          'Target Build Quantity (PCB)',
                          '工单目标贴片数量（PCS）',
                        )}
                      </label>
                      <span className="control-value">{buildQty.toLocaleString()} pcs</span>
                    </div>
                    <input
                      id="bom-build-qty"
                      type="range"
                      min={250}
                      max={2500}
                      step={50}
                      value={buildQty}
                      onChange={(event) => setBuildQty(Number(event.target.value))}
                      className="range-input"
                    />
                    <div className="preset-row">
                      {QTY_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className="preset-btn"
                          data-active={buildQty === preset}
                          onClick={() => setBuildQty(preset)}
                        >
                          {preset.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="control-group">
                    <div className="control-label-row">
                      <label htmlFor="bom-attrition">
                        {pick(
                          locale,
                          'Hệ số hao hụt Feeder (%)',
                          'SMT Feeder Attrition (%)',
                          '飞达抛料损耗系数（%）',
                        )}
                      </label>
                      <span className="control-value">+{attritionPct.toFixed(1)}%</span>
                    </div>
                    <input
                      id="bom-attrition"
                      type="range"
                      min={0}
                      max={5}
                      step={0.5}
                      value={attritionPct}
                      onChange={(event) => setAttritionPct(Number(event.target.value))}
                      className="range-input"
                    />
                  </div>

                  <button
                    id="bom-export-csv"
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={handleExportCsv}
                  >
                    <DownloadIcon width={14} height={14} />
                    <span>
                      {pick(locale, 'Xuất báo cáo CSV', 'Export CSV Report', '导出 CSV 齐套报表')}
                    </span>
                  </button>
                </div>

                {/* KPI Strip */}
                <div className="workbench-kpis">
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {pick(locale, 'Độ sẵn sàng Kitting', 'Kitting Readiness', '工单齐套率')}
                    </p>
                    <p
                      className={`kpi-num ${
                        summary.shortageCount > 0 ? 'kpi-num--danger' : 'kpi-num--accent'
                      }`}
                    >
                      {summary.readinessPct}%
                    </p>
                  </div>
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {pick(locale, 'Max sản xuất được', 'Max Buildable PCBs', '最大可贴片板数')}
                    </p>
                    <p className="kpi-num">{summary.maxBuildableBoards.toLocaleString()}</p>
                  </div>
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {pick(locale, 'Dự phòng thấp', 'Low Buffer Parts', '低安全库存料号')}
                    </p>
                    <p className="kpi-num kpi-num--copper">{summary.lowBufferCount}</p>
                  </div>
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {pick(locale, 'Mã thiếu vật tư', 'Shortage Alerts', '缺料告警数')}
                    </p>
                    <p
                      className={`kpi-num ${
                        summary.shortageCount > 0 ? 'kpi-num--danger' : 'kpi-num--accent'
                      }`}
                    >
                      {summary.shortageCount}
                    </p>
                  </div>
                </div>

                {/* Per-Feeder Coverage Bar Chart */}
                <div
                  className="coverage-panel"
                  aria-label={pick(
                    locale,
                    'Biểu đồ tỷ lệ phủ linh kiện theo feeder',
                    'Feeder component coverage chart',
                    '各飞达站位物料覆盖率图表',
                  )}
                >
                  <div className="coverage-panel-head">
                    <span className="coverage-panel-title">
                      {pick(
                        locale,
                        'Tỷ lệ phủ vật tư theo Feeder (%)',
                        'Feeder Kitting Coverage (%)',
                        '各飞达站位物料覆盖率（%）',
                      )}
                    </span>
                    <div className="coverage-legend">
                      <span className="coverage-legend-item">
                        <span className="coverage-dot coverage-dot--ready" />
                        {statusText('ready')}
                      </span>
                      <span className="coverage-legend-item">
                        <span className="coverage-dot coverage-dot--low-buffer" />
                        {statusText('low-buffer')}
                      </span>
                      <span className="coverage-legend-item">
                        <span className="coverage-dot coverage-dot--shortage" />
                        {statusText('shortage')}
                      </span>
                    </div>
                  </div>

                  <div className="coverage-bars">
                    {summary.lines.map((line) => (
                      <div key={`cov-${line.partNumber}`} className="coverage-row">
                        <span className="coverage-label" title={`${line.feederSlot} · ${line.partNumber}`}>
                          <strong>{line.feederSlot}</strong> · {line.partNumber}
                        </span>
                        <div className="coverage-track" role="progressbar" aria-valuenow={line.coveragePct} aria-valuemin={0} aria-valuemax={100}>
                          <div
                            className={`coverage-fill coverage-fill--${line.status}`}
                            style={{ width: `${Math.max(4, line.coveragePct)}%` }}
                          />
                        </div>
                        <span className="coverage-pct">{line.coveragePct}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="table-scroll-hint no-print" aria-hidden="true">
                  {pick(
                    locale,
                    'Vuốt ngang bảng để chỉnh Tồn kho, xem Chênh lệch & Trạng thái →',
                    'Swipe table horizontally to edit On-Hand stock & inspect Status →',
                    '横向滑动表格可直接修改库存并查看盈亏与状态 →',
                  )}
                </p>

                {/* BOM Table with Inline Editable On-Hand Stock */}
                <div className="bom-table-wrap">
                  <table className="bom-table">
                    <thead>
                      <tr>
                        <th>{pick(locale, 'Mã linh kiện (SMD)', 'SMD Part Number', '贴片料号（SMD）')}</th>
                        <th>Package</th>
                        <th>Feeder</th>
                        <th className="is-num">
                          {pick(locale, 'Cần (+hao hụt)', 'Req (+loss)', '需求（含损耗）')}
                        </th>
                        <th className="is-num">
                          {pick(locale, 'Tồn kho (Sửa trực tiếp)', 'On-Hand (Editable)', '实时库存（可改）')}
                        </th>
                        <th className="is-num">{pick(locale, 'Chênh lệch', 'Balance', '库存盈亏')}</th>
                        <th className="is-num">Reels</th>
                        <th>{pick(locale, 'Trạng thái', 'Status', '状态')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.lines.map((line) => (
                        <tr key={line.partNumber}>
                          <td>
                            <span className="bom-part-code">{line.partNumber}</span>
                            <span className="bom-part-desc">{line.description}</span>
                          </td>
                          <td>
                            <span className="mono-tag">{line.package}</span>
                          </td>
                          <td className="is-num" style={{ textAlign: 'left' }}>
                            {line.feederSlot}
                          </td>
                          <td className="is-num">{line.totalRequired.toLocaleString()}</td>
                          <td className="is-num">
                            <input
                              type="number"
                              min={0}
                              step={100}
                              value={line.onHandQty}
                              aria-label={`${pick(locale, 'Tồn kho cho', 'On-hand stock for', '库存数量')} ${line.partNumber}`}
                              className="bom-stock-input"
                              onChange={(event) =>
                                handleStockChange(line.partNumber, event.target.value)
                              }
                            />
                          </td>
                          <td
                            className={`is-num ${line.balance < 0 ? 'balance-neg' : 'balance-pos'}`}
                          >
                            {line.balance >= 0 ? '+' : ''}
                            {line.balance.toLocaleString()}
                          </td>
                          <td className="is-num">{line.reelsNeeded}</td>
                          <td>
                            <span className={`status-badge status-badge--${line.status}`}>
                              {statusText(line.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="workbench-actions-row">
                  <button
                    id="simulate-shortage-btn"
                    type="button"
                    className="toggle-chip"
                    aria-pressed={simulateShortage}
                    onClick={() => setSimulateShortage((prev) => !prev)}
                  >
                    <span>
                      {simulateShortage
                        ? pick(
                            locale,
                            'Đang giả lập hụt cuộn tụ 0603 (-38%)',
                            'Simulating 0603 capacitor reel shortage (-38%)',
                            '已启用模拟：0603 电容料盘账实差异（-38%）',
                          )
                        : pick(
                            locale,
                            'Giả lập sự cố lệch tồn kho cuộn 0603',
                            'Simulate 0603 capacitor reel discrepancy',
                            '模拟 0603 电容料盘缺料异常',
                          )}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="project-detail-btn"
                    onClick={() => setActiveTab('code')}
                  >
                    <span>
                      {pick(
                        locale,
                        'Xem script Python & AutoHotkey gốc',
                        'Inspect underlying Python & AutoHotkey scripts',
                        '查看底层 Python 与 AutoHotkey 源码',
                      )}
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <div className="code-inspector">
                <div className="code-inspector-bar">
                  <div className="code-tabs" role="tablist" aria-label="Automation source scripts">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sourceTab === 'python'}
                      className="code-tab"
                      onClick={() => setSourceTab('python')}
                    >
                      tools/smt-automation/bom_reconciler.py
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sourceTab === 'ahk'}
                      className="code-tab"
                      onClick={() => setSourceTab('ahk')}
                    >
                      tools/smt-automation/mes_quick_entry.ahk
                    </button>
                  </div>

                  <button type="button" className="code-copy-btn" onClick={handleCopyCode}>
                    {copiedCode ? <CheckIcon /> : <CopyIcon />}
                    <span>
                      {copiedCode
                        ? pick(locale, 'Đã chép', 'Copied', '已复制')
                        : pick(locale, 'Chép mã', 'Copy', '复制代码')}
                    </span>
                  </button>
                </div>

                <pre className="code-pre">
                  <code>
                    {activeLines.map((line, idx) => (
                      <span key={idx} className="code-line">
                        <span className="code-ln">{idx + 1}</span>
                        <span>{highlightLine(line, sourceTab) || ' '}</span>
                      </span>
                    ))}
                  </code>
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

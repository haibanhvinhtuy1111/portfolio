import { useMemo, useState } from 'react';
import bomReconcilerPy from '../../tools/smt-automation/bom_reconciler.py?raw';
import mesMacroAhk from '../../tools/smt-automation/mes_quick_entry.ahk?raw';
import type { BomSampleData, KittingStatus, Locale } from '../types/portfolio.ts';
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
  const [buildQty, setBuildQty] = useState<number>(bomSample.defaultBuildQty);
  const [attritionPct, setAttritionPct] = useState<number>(bomSample.defaultAttritionPct);
  const [simulateShortage, setSimulateShortage] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const summary = useMemo(
    () =>
      reconcileBom(bomSample.components, {
        workOrder: bomSample.workOrder,
        buildQty,
        attritionPct,
        simulateShortage,
      }),
    [bomSample, buildQty, attritionPct, simulateShortage],
  );

  const activeSource = sourceTab === 'python' ? bomReconcilerPy : mesMacroAhk;
  const activeLines = useMemo(() => activeSource.trimEnd().split('\n'), [activeSource]);

  const statusText = (status: KittingStatus) => {
    if (status === 'ready') return locale === 'vi' ? 'Đủ vật tư' : 'READY';
    if (status === 'low-buffer') return locale === 'vi' ? 'Dự phòng thấp' : 'LOW BUFFER';
    return locale === 'vi' ? 'Thiếu hàng' : 'SHORTAGE';
  };

  const handleExportCsv = () => {
    downloadBomReportCsv(summary);
    onNotify(
      locale === 'vi'
        ? `Đã xuất file CSV báo cáo kitting (${summary.workOrder})`
        : `Exported kitting report CSV (${summary.workOrder})`,
    );
  };

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(activeSource);
    if (ok) {
      setCopiedCode(true);
      onNotify(
        locale === 'vi'
          ? `Đã sao chép mã nguồn ${sourceTab === 'python' ? 'bom_reconciler.py' : 'mes_quick_entry.ahk'}`
          : `Copied ${sourceTab === 'python' ? 'bom_reconciler.py' : 'mes_quick_entry.ahk'}`,
      );
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  return (
    <section id="smt-lab" className="section workbench-section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">03 / Interactive SMT Lab</p>
            <h2 className="section-title">
              {locale === 'vi'
                ? 'Mô phỏng Tự động hóa Đối chiếu BOM SMT'
                : 'Live SMT BOM Reconciliation Lab'}
            </h2>
          </div>
          <p className="section-subtitle">
            {locale === 'vi'
              ? 'Phiên bản chạy trực tiếp trên trình duyệt từ kịch bản Python/AutoHotkey dùng trong vận hành dây chuyền SMT — hỗ trợ tính hao hụt feeder, cảnh báo thiếu linh kiện và xuất báo cáo CSV.'
              : 'Interactive browser port of my Python & AutoHotkey SMT tooling — calculates feeder attrition, flags shortages ahead of line changeover, and exports Excel-ready CSV reports.'}
          </p>
        </div>

        <div className="surface-card workbench-shell">
          <div className="workbench-topbar">
            <div className="workbench-meta">
              <span>
                WO: <strong>{bomSample.workOrder}</strong>
              </span>
              <span aria-hidden="true">/</span>
              <span>{bomSample.line}</span>
              <span aria-hidden="true">/</span>
              <span>{bomSample.boardRevision}</span>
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
                {locale === 'vi' ? 'Mô phỏng BOM' : 'BOM Simulator'}
              </button>
              <button
                id="lab-tab-code"
                type="button"
                role="tab"
                aria-selected={activeTab === 'code'}
                className="segmented-btn"
                onClick={() => setActiveTab('code')}
              >
                {locale === 'vi' ? 'Mã nguồn Python / AHK' : 'Python / AHK Source'}
              </button>
            </div>
          </div>

          <div className="workbench-body">
            {activeTab === 'simulator' ? (
              <>
                <div className="workbench-controls">
                  <div className="control-group">
                    <div className="control-label-row">
                      <label htmlFor="bom-build-qty">
                        {locale === 'vi' ? 'Sản lượng lệnh sản xuất (PCB)' : 'Target Build Quantity (PCB)'}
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
                        {locale === 'vi' ? 'Hệ số hao hụt Feeder (%)' : 'SMT Feeder Attrition (%)'}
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
                    <span>{locale === 'vi' ? 'Xuất báo cáo CSV' : 'Export CSV Report'}</span>
                  </button>
                </div>

                <div className="workbench-kpis">
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {locale === 'vi' ? 'Độ sẵn sàng Kitting' : 'Kitting Readiness'}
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
                      {locale === 'vi' ? 'Max sản xuất được' : 'Max Buildable PCBs'}
                    </p>
                    <p className="kpi-num">{summary.maxBuildableBoards.toLocaleString()}</p>
                  </div>
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {locale === 'vi' ? 'Dự phòng thấp' : 'Low Buffer Parts'}
                    </p>
                    <p className="kpi-num kpi-num--copper">{summary.lowBufferCount}</p>
                  </div>
                  <div className="kpi-cell">
                    <p className="kpi-label">
                      {locale === 'vi' ? 'Mã thiếu vật tư' : 'Shortage Alerts'}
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

                <p className="table-scroll-hint no-print" aria-hidden="true">
                  {locale === 'vi'
                    ? 'Vuốt ngang bảng để xem Tồn kho, Chênh lệch & Trạng thái →'
                    : 'Swipe table horizontally for On-Hand, Balance & Status →'}
                </p>

                <div className="bom-table-wrap">
                  <table className="bom-table">
                    <thead>
                      <tr>
                        <th>{locale === 'vi' ? 'Mã linh kiện (SMD)' : 'SMD Part Number'}</th>
                        <th>Package</th>
                        <th>Feeder</th>
                        <th className="is-num">
                          {locale === 'vi' ? 'Cần (+hao hụt)' : 'Req (+loss)'}
                        </th>
                        <th className="is-num">{locale === 'vi' ? 'Tồn kho' : 'On-Hand'}</th>
                        <th className="is-num">{locale === 'vi' ? 'Chênh lệch' : 'Balance'}</th>
                        <th className="is-num">Reels</th>
                        <th>{locale === 'vi' ? 'Trạng thái' : 'Status'}</th>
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
                          <td className="is-num">{line.onHandQty.toLocaleString()}</td>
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
                      {locale === 'vi'
                        ? simulateShortage
                          ? 'Đang giả lập hụt cuộn tụ 0603 (-38%)'
                          : 'Giả lập sự cố lệch tồn kho cuộn 0603'
                        : simulateShortage
                          ? 'Simulating 0603 capacitor reel shortage (-38%)'
                          : 'Simulate 0603 capacitor reel discrepancy'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="project-detail-btn"
                    onClick={() => setActiveTab('code')}
                  >
                    <span>
                      {locale === 'vi'
                        ? 'Xem script Python & AutoHotkey gốc'
                        : 'Inspect underlying Python & AutoHotkey scripts'}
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
                        ? locale === 'vi'
                          ? 'Đã chép'
                          : 'Copied'
                        : locale === 'vi'
                          ? 'Chép mã'
                          : 'Copy'}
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

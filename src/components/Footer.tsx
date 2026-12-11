import { pick } from '../data/uiCopy.ts';
import type { Locale } from '../types/portfolio.ts';

interface FooterProps {
  name: string;
  domain: string;
  locale: Locale;
  onOpenPalette: () => void;
  onOpenTerminal: () => void;
  onOpenAiTwin: () => void;
  onOpenCvStudio: () => void;
}

const CURRENT_YEAR = new Date().getFullYear();

export function Footer({
  name,
  domain,
  locale,
  onOpenPalette,
  onOpenTerminal,
  onOpenAiTwin,
  onOpenCvStudio,
}: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-meta">
          <span>
            &copy; {CURRENT_YEAR} {name} &middot; {domain}
          </span>
          <span>
            {pick(
              locale,
              'React · TypeScript · Three.js/GLSL · Rust/WASM · Python · Serverless AI',
              'React · TypeScript · Three.js/GLSL · Rust/WASM · Python · Serverless AI',
              'React · TypeScript · Three.js/GLSL · Rust/WASM · Python · Serverless AI',
            )}
          </span>
        </div>

        <div className="footer-actions no-print" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="footer-link" onClick={onOpenAiTwin}>
            AI Twin
          </button>
          <button type="button" className="footer-link" onClick={onOpenTerminal}>
            Terminal (~/$)
          </button>
          <button type="button" className="footer-link" onClick={onOpenCvStudio}>
            CV Studio
          </button>
          <button type="button" className="footer-link" onClick={onOpenPalette}>
            {pick(locale, 'Bảng lệnh (⌘K)', 'Command (⌘K)', '命令面板 (⌘K)')}
          </button>
          <a href="#top" className="footer-link">
            {pick(locale, 'Lên đầu ↑', 'Top ↑', '顶部 ↑')}
          </a>
        </div>
      </div>
    </footer>
  );
}

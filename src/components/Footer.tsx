import { pick } from '../data/uiCopy.ts';
import type { Locale } from '../types/portfolio.ts';

interface FooterProps {
  name: string;
  domain: string;
  locale: Locale;
  onOpenPalette: () => void;
}

const CURRENT_YEAR = new Date().getFullYear();

export function Footer({ name, domain, locale, onOpenPalette }: FooterProps) {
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
              'React · TypeScript · Modular CSS · Python / AutoHotkey · Serverless API',
              'React · TypeScript · Modular CSS · Python / AutoHotkey · Serverless API',
              'React · TypeScript · 模块化 CSS · Python / AutoHotkey · Serverless 接口',
            )}
          </span>
        </div>

        <div className="footer-actions no-print">
          <button type="button" className="footer-link" onClick={onOpenPalette}>
            {pick(locale, 'Bảng lệnh (⌘K)', 'Command Palette (⌘K)', '命令面板 (⌘K)')}
          </button>
          <a href="#top" className="footer-link">
            {pick(locale, 'Lên đầu trang ↑', 'Back to top ↑', '返回顶部 ↑')}
          </a>
        </div>
      </div>
    </footer>
  );
}

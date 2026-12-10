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
            {locale === 'vi'
              ? 'Xây dựng bằng React, TypeScript, Modular CSS & Python/AHK Tooling'
              : 'Engineered with React, TypeScript, Modular CSS & Python/AHK Tooling'}
          </span>
        </div>

        <div className="footer-actions no-print">
          <button type="button" className="footer-link" onClick={onOpenPalette}>
            {locale === 'vi' ? 'Bảng lệnh (⌘K)' : 'Command Palette (⌘K)'}
          </button>
          <a href="#top" className="footer-link">
            {locale === 'vi' ? 'Lên đầu trang ↑' : 'Back to top ↑'}
          </a>
        </div>
      </div>
    </footer>
  );
}

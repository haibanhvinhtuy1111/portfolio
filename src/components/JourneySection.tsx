import type { JourneyEntry, Locale } from '../types/portfolio.ts';

interface JourneySectionProps {
  entries: JourneyEntry[];
  locale: Locale;
}

export function JourneySection({ entries, locale }: JourneySectionProps) {
  return (
    <section id="journey" className="section">
      <div className="container">
        <div className="section-header">
          <div>
            <p className="section-eyebrow">04 / Experience &amp; Track</p>
            <h2 className="section-title">
              {locale === 'vi' ? 'Hành trình & Thực chiến' : 'Experience & Engineering Track'}
            </h2>
          </div>
          <p className="section-subtitle">
            {locale === 'vi'
              ? 'Giao điểm giữa học tập Kỹ thuật Phần mềm và áp lực vận hành chính xác trong môi trường sản xuất điện tử.'
              : 'Where software engineering discipline meets high-tempo electronics manufacturing execution.'}
          </p>
        </div>

        <ol className="journey-list">
          {entries.map((entry) => (
            <li key={entry.id} className="surface-card journey-card">
              <div className="journey-aside">
                <span className="journey-period">{entry.period}</span>
                <span className="journey-track">{entry.context[locale]}</span>
              </div>

              <div>
                <h3 className="journey-role">{entry.role[locale]}</h3>
                <p className="journey-summary">{entry.summary[locale]}</p>
                <ul className="journey-highlights">
                  {entry.highlights[locale].map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

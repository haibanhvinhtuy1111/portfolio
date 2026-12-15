import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import type { WinnerCardRecord } from './db/database.js';

const require = createRequire(import.meta.url);

interface LoadedFont {
  name: string;
  data: Buffer;
  weight: 400 | 700;
  style: 'normal';
}

let cachedFonts: LoadedFont[] | null = null;

function loadFonts(): LoadedFont[] {
  if (cachedFonts) return cachedFonts;

  const pkgPath = require.resolve('@fontsource/be-vietnam-pro/package.json');
  const fontDir = path.join(path.dirname(pkgPath), 'files');

  const loaded: LoadedFont[] = [];
  const specs: Array<{ name: string; file: string; weight: 400 | 700 }> = [
    { name: 'BVPVN', file: 'be-vietnam-pro-vietnamese-400-normal.woff', weight: 400 },
    { name: 'BVPLatinExt', file: 'be-vietnam-pro-latin-ext-400-normal.woff', weight: 400 },
    { name: 'BVPLatin', file: 'be-vietnam-pro-latin-400-normal.woff', weight: 400 },
    { name: 'BVPVN', file: 'be-vietnam-pro-vietnamese-700-normal.woff', weight: 700 },
    { name: 'BVPLatinExt', file: 'be-vietnam-pro-latin-ext-700-normal.woff', weight: 700 },
    { name: 'BVPLatin', file: 'be-vietnam-pro-latin-700-normal.woff', weight: 700 },
  ];

  for (const spec of specs) {
    const full = path.join(fontDir, spec.file);
    if (fs.existsSync(full)) {
      loaded.push({ name: spec.name, data: fs.readFileSync(full), weight: spec.weight, style: 'normal' });
    }
  }

  cachedFonts = loaded;
  return loaded;
}

/**
 * Renders a shareable 1200x630 PNG winner card using Satori + Resvg with full Vietnamese glyphs.
 */
export async function renderWinnerOgPng(winner: WinnerCardRecord | null): Promise<Buffer> {
  const fonts = loadFonts();
  const displayName = winner?.nickname ?? 'Nhà Vô Địch Đang Chờ';
  const handle = winner ? `@${winner.uniqueId}` : '@tiktok_live_gift_race';
  const diamonds = winner ? `${winner.totalDiamonds.toLocaleString('vi-VN')} Kim Cương` : 'Sẵn sàng vào đường đua!';
  const timeText = winner ? `${(winner.finishTimeMs / 1000).toFixed(2)}s • Trận #${winner.matchId}` : 'Đua xe tương tác TikTok Live';

  const element = {
    type: 'div',
    props: {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '56px 64px',
        background: 'linear-gradient(135deg, #050816 0%, #160c32 52%, #091c2f 100%)',
        color: '#f8fafc',
        fontFamily: 'BVPVN, BVPLatinExt, BVPLatin',
        border: '8px solid #ffb703',
      },
      children: [
        {
          type: 'div',
          props: {
            style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontSize: '26px', fontWeight: 700, color: '#00f0ff', letterSpacing: '0.1em' },
                  children: 'TIKTOK LIVE GIFT RACE',
                },
              },
              {
                type: 'div',
                props: {
                  style: {
                    fontSize: '24px',
                    fontWeight: 700,
                    color: '#1c1917',
                    background: '#ffb703',
                    padding: '10px 24px',
                    borderRadius: '999px',
                  },
                  children: 'QUÁN QUÂN ĐƯỜNG ĐUA #1',
                },
              },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: { display: 'flex', flexDirection: 'column', gap: '16px' },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontSize: '72px', fontWeight: 700, color: '#ffffff', lineHeight: 1.12 },
                  children: displayName,
                },
              },
              {
                type: 'div',
                props: {
                  style: { fontSize: '34px', fontWeight: 700, color: '#00f0ff' },
                  children: handle,
                },
              },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '2px solid rgba(148,163,184,0.3)',
              paddingTop: '28px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontSize: '30px', fontWeight: 700, color: '#fde047' },
                  children: diamonds,
                },
              },
              {
                type: 'div',
                props: {
                  style: { fontSize: '26px', fontWeight: 400, color: '#cbd5e1' },
                  children: timeText,
                },
              },
            ],
          },
        },
      ],
    },
  };

  const svg = await satori(element as Parameters<typeof satori>[0], {
    width: 1200,
    height: 630,
    fonts,
  });

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return Buffer.from(resvg.render().asPng());
}

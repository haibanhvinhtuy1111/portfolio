import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(WEB_ROOT, 'public/og');

interface LoadedFont {
  name: string;
  data: Buffer;
  weight: 400 | 700;
  style: 'normal';
}

function loadFonts(): LoadedFont[] {
  const fontDir = path.join(WEB_ROOT, 'node_modules/@fontsource/be-vietnam-pro/files');
  const files: Array<{ file: string; weight: 400 | 700 }> = [
    { file: 'be-vietnam-pro-latin-400-normal.woff', weight: 400 },
    { file: 'be-vietnam-pro-vietnamese-400-normal.woff', weight: 400 },
    { file: 'be-vietnam-pro-latin-700-normal.woff', weight: 700 },
    { file: 'be-vietnam-pro-vietnamese-700-normal.woff', weight: 700 },
  ];

  const loaded: LoadedFont[] = [];
  for (const item of files) {
    const full = path.join(fontDir, item.file);
    if (fs.existsSync(full)) {
      loaded.push({
        name: 'Be Vietnam Pro',
        data: fs.readFileSync(full),
        weight: item.weight,
        style: 'normal',
      });
    }
  }
  if (loaded.length === 0) {
    throw new Error('Could not find self-hosted Be Vietnam Pro WOFF fonts for Satori OG generation');
  }
  return loaded;
}

async function renderCard(
  fonts: LoadedFont[],
  outFile: string,
  opts: { kicker: string; badge: string; title: string; subtitle: string; statLeft: string; statRight: string; borderColor: string },
): Promise<void> {
  const tree = {
    type: 'div',
    props: {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '56px 64px',
        background: 'linear-gradient(135deg, #060913 0%, #150d30 55%, #081c2e 100%)',
        color: '#f8fafc',
        fontFamily: 'Be Vietnam Pro',
        border: `8px solid ${opts.borderColor}`,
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
                  style: { fontSize: '26px', fontWeight: 700, color: '#22d3ee', letterSpacing: '0.1em' },
                  children: opts.kicker,
                },
              },
              {
                type: 'div',
                props: {
                  style: {
                    fontSize: '22px',
                    fontWeight: 700,
                    color: '#090d16',
                    background: opts.borderColor,
                    padding: '10px 24px',
                    borderRadius: '999px',
                  },
                  children: opts.badge,
                },
              },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: { display: 'flex', flexDirection: 'column', gap: '18px' },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontSize: '68px', fontWeight: 700, color: '#ffffff', lineHeight: 1.12 },
                  children: opts.title,
                },
              },
              {
                type: 'div',
                props: {
                  style: { fontSize: '30px', fontWeight: 400, color: '#cbd5e1', lineHeight: 1.35 },
                  children: opts.subtitle,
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
              borderTop: '2px solid rgba(148,163,184,0.28)',
              paddingTop: '24px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontSize: '28px', fontWeight: 700, color: '#fbbf24' },
                  children: opts.statLeft,
                },
              },
              {
                type: 'div',
                props: {
                  style: { fontSize: '24px', fontWeight: 700, color: '#22d3ee' },
                  children: opts.statRight,
                },
              },
            ],
          },
        },
      ],
    },
  };

  const svg = await satori(tree as Parameters<typeof satori>[0], {
    width: 1200,
    height: 630,
    fonts,
  });
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } });
  fs.writeFileSync(outFile, resvg.render().asPng());
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fonts = loadFonts();

  await renderCard(fonts, path.join(OUT_DIR, 'home.png'), {
    kicker: 'TIKTOK LIVE GIFT RACE',
    badge: '60 FPS WEBGL2',
    title: 'Đua Xe Tương Tác Quà Tặng TikTok Live',
    subtitle: 'Tặng quà tự động vào đường đua • 7 mốc vật phẩm kịch tính • Công bằng chống thắng bằng tiền',
    statLeft: '8 Tay Đua • 75s / Trận',
    statRight: 'phamngochai.cv',
    borderColor: '#22d3ee',
  });

  await renderCard(fonts, path.join(OUT_DIR, 'winner-today.png'), {
    kicker: 'QUÁN QUÂN HÔM NAY • TIKTOK LIVE GIFT RACE',
    badge: 'HẠNG #1 PODIUM',
    title: 'Minh Biker 99 (@minh_biker99)',
    subtitle: 'Vô địch bảng xếp hạng đua xe TikTok Live hôm nay — Dẫn đầu đường đua Neon City!',
    statLeft: '4 Chiến Thắng • 2.450 Kim Cương',
    statRight: 'Cập nhật mỗi ngày',
    borderColor: '#fbbf24',
  });

  await renderCard(fonts, path.join(OUT_DIR, 'moc-qua.png'), {
    kicker: 'BẢNG MỐC QUÀ → VẬT PHẨM',
    badge: '7 CẤP ĐỘ VẬT PHẨM',
    title: 'Tặng Gì Được Gì Trên Đường Đua?',
    subtitle: 'Nitro Mini • Turbo • Khiên • Tên lửa • Vệt dầu + Mega Nitro • Sét đánh • Siêu xe vàng',
    statLeft: 'Nâng cấp xe Lv1 → Lv5',
    statRight: 'Giới hạn tốc độ tối đa ×2.2',
    borderColor: '#fb375d',
  });

  console.log('[OG] Generated 3 PNG Open Graph cards in apps/web/public/og/');
}

void main();

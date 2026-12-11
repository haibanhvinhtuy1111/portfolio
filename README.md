# Phạm Ngọc Hải — Portfolio & Engineering CV (`phamngochai.cv`)

Portfolio & CV cá nhân đa ngôn ngữ (**Tiếng Việt · English · 简体中文**) thiết kế theo phong cách **Precision Tech Editorial** — kết hợp kỹ thuật phần mềm hiện đại với thực chiến vận hành & tự động hóa dây chuyền SMT.

## Nâng cấp nổi bật (v3.0)

- **Đa ngôn ngữ 3 thứ tiếng (`VI / EN / 中文`)**: Chuyển mượt toàn bộ giao diện, dự án, SMT Lab, Command Palette và bản in CV A4 sang Tiếng Việt, Tiếng Anh hoặc Tiếng Trung Giản thể (`?lang=vi|en|zh`).
- **SMT BOM Workbench dùng thật ([`src/components/SmtWorkbench.tsx`](src/components/SmtWorkbench.tsx))**:
  - Kéo-thả hoặc tải lên file BOM `.csv` thật từ máy tính (kèm nút tải file mẫu và đặt lại dữ liệu mặc định).
  - Chỉnh sửa trực tiếp số lượng tồn kho từng dòng linh kiện SMD ngay trên bảng và cập nhật KPI tức thì.
  - Biểu đồ thanh trực quan tỷ lệ phủ vật tư (`Feeder Kitting Coverage %`) theo từng vị trí feeder.
  - Xuất file báo cáo `.csv` có UTF-8 BOM mở chuẩn trên Excel và xem mã nguồn gốc Python / AutoHotkey.
- **Mục Engineering Notes bằng Markdown (`src/content/notes/*.md`)**: 3 bài ghi chú kỹ thuật viết bằng Markdown thuần, phân tích bằng parser không phụ thuộc thư viện ngoài (`src/utils/markdown.ts`) và đọc trực tiếp trong ngăn trượt Reader Drawer.
- **Form liên hệ Fullstack Serverless → Telegram (`api/contact.ts`)**: Vercel Serverless Function nhận lời nhắn từ form liên hệ, kiểm tra dữ liệu bằng TypeScript, chống spam bằng honeypot + giới hạn tần suất IP và bắn thông báo tức thì tới Telegram Bot.
- **Chuyển động tinh tế & PWA/SEO**:
  - Scroll-reveal mượt theo nhịp cuộn (`src/hooks/useReveal.ts`) và chuyển giao diện Sáng ↔ Tối bằng **View Transitions API** (`src/hooks/useTheme.ts`).
  - Hỗ trợ PWA (`public/manifest.webmanifest`, `public/sw.js`), SEO `sitemap.xml` và ảnh chia sẻ xã hội `public/og-cover.svg`.
- **Kiểm thử & CI đầy đủ**: Unit test bằng `node --test` (BOM reconciler, CSV parser, Markdown parser, Contact validator), kiểm thử Python CLI, Oxlint, TypeScript strict và **Playwright E2E** tự động chạy trong `.github/workflows/deploy.yml`.

## Chạy cục bộ & Kiểm thử

```bash
npm install
npm run dev          # Chạy dev server Vite
npm run validate     # Kiểm tra toàn vẹn dữ liệu JSON (VI/EN/ZH) & Markdown notes
npm test             # Chạy toàn bộ unit test TypeScript
npm run lint         # Kiểm tra mã nguồn bằng Oxlint
npm run build        # Kiểm tra kiểu TypeScript & build production
npm run test:e2e     # Chạy bộ test E2E Playwright trên bản build
```

### Chạy thử công cụ CLI Python đối chiếu BOM

```bash
python3 tools/smt-automation/bom_reconciler.py --qty 1200 --attrition 1.5
```

## Kích hoạt gửi tin nhắn về Telegram trên Vercel

1. Tạo bot qua `@BotFather` để lấy `TELEGRAM_BOT_TOKEN` và lấy `TELEGRAM_CHAT_ID` của bạn (ví dụ qua `@userinfobot`).
2. Vào **Vercel Dashboard → Project Settings → Environment Variables**, thêm 2 biến trong `.env.example`:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
3. Redeploy — form liên hệ ở mục **06 / Contact** sẽ gửi thẳng lời nhắn tới Telegram của bạn qua `POST /api/contact`.

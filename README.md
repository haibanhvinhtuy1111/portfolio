# Phạm Ngọc Hải — Portfolio & Engineering CV (`phamngochai.cv`)

Portfolio & CV cá nhân được thiết kế theo định hướng **Precision Tech Editorial** — kết hợp kỹ thuật phần mềm hiện đại với trải nghiệm thực tế trong vận hành và tự động hóa dây chuyền SMT.

## Điểm nổi bật về UI/UX & Kiến trúc mã nguồn

- **Kiến trúc đa ngôn ngữ & module hóa rõ ràng**:
  - **TypeScript + React 19 + Vite**: Tách biệt hoàn toàn dữ liệu (`src/data/*.json`), kiểu dữ liệu chặt (`src/types`), custom hooks (`src/hooks`), logic thuần có unit test (`src/utils`) và UI components (`src/components`).
  - **Modular Vanilla CSS Design System**: Thiết kế thủ công hoàn toàn (`tokens.css`, `reset.css`, `layout.css`, `components.css`, `sections.css`, `print.css`) với hai bảng màu Sáng (*Archival Paper*) và Tối (*Anodized Graphite*), nhấn màu PCB Emerald & Solder Copper.
  - **HTML5 2D Canvas**: Thành phần `PcbTraceCanvas` mô phỏng mạch PCB 45° và linh kiện dán bề mặt SMT tương tác theo vị trí con trỏ chuột.
  - **Python 3 & AutoHotkey v2 thực tế**: Bao gồm kịch bản CLI chạy được (`tools/smt-automation/bom_reconciler.py`) và macro MES/ERP (`tools/smt-automation/mes_quick_entry.ahk`), đồng bộ trực tiếp vào trình xem mã nguồn trong mục **03 / SMT Lab**.
  - **Node.js Validator & GitHub Actions CI**: Tự động kiểm tra toàn vẹn dữ liệu JSON (`scripts/validate-data.mjs`), chạy unit test TypeScript (`node --test`), kiểm tra Python CLI và build sản phẩm (`.github/workflows/deploy.yml`).
- **Tính năng UI/UX nâng cao**:
  - **Case Study Slide-Over Drawer**: Xem bài toán thực tế, kiến trúc, công nghệ, link Live Demo & GitHub của từng dự án, hỗ trợ phím mũi tên `←` / `→`.
  - **Interactive SMT BOM Lab**: Điều chỉnh sản lượng PCB, hệ số hao hụt feeder (%), giả lập thiếu cuộn linh kiện 0603 và xuất thẳng báo cáo `.csv` tương thích Excel.
  - **Command Palette (`Ctrl + K` / `⌘K`)**: Điều hướng nhanh tới từng mục, mở dự án, đổi ngôn ngữ VI/EN, đổi Sáng/Tối, sao chép Email và in CV A4.
  - **Live GitHub Telemetry**: Tự động cập nhật số lượng repo và thời gian commit gần nhất từ GitHub API (có bộ nhớ đệm và fallback an toàn khi offline).
  - **Chế độ in CV chuẩn A4**: Tối ưu riêng qua `src/styles/print.css` khi nhấn **Tải / In CV (PDF)**.

## Chạy cục bộ (Local Development)

```bash
npm install
npm run dev
```

### Kiểm tra chất lượng & Build

```bash
npm run validate   # Kiểm tra toàn vẹn dữ liệu JSON
npm test           # Chạy unit test TypeScript (BOM reconciler)
npm run lint       # Kiểm tra mã nguồn bằng Oxlint
npm run build      # Kiểm tra kiểu TypeScript và build production
```

### Chạy thử công cụ CLI Python đối chiếu BOM

```bash
python3 tools/smt-automation/bom_reconciler.py --qty 1200 --attrition 1.5
```

## Tùy chỉnh thông tin cá nhân nhanh

Toàn bộ nội dung song ngữ Việt / Anh được tách gọn trong thư mục `src/data/`:

- `src/data/profile.json` — Thông tin cá nhân, Email, Zalo, Telegram, lịch sử kinh nghiệm
- `src/data/skills.json` — Nhóm kỹ năng, ghi chú ứng dụng thực tế và ngoại ngữ
- `src/data/projects.json` — Danh sách dự án & Case Study chi tiết
- `src/data/bomSample.json` — Bộ dữ liệu BOM mẫu cho SMT Lab và script Python

## Triển khai (Deploy)

- **Vercel** (khuyên dùng): Kết nối repo GitHub, Vercel tự nhận `vercel.json` và chạy `npm run build` → `dist`.
- **GitHub Pages**: Có thể đặt biến `VITE_BASE_PATH=/portfolio/` khi build nếu triển khai trên subpath.

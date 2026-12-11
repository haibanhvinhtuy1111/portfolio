# Phạm Ngọc Hải — Portfolio & Engineering Workstation (`phamngochai.cv`)

Portfolio & CV kỹ thuật đa ngôn ngữ (**Tiếng Việt · English · 简体中文**) phiên bản **v4.0 World-Class Edition** — kết hợp **3D WebGL/GLSL**, **Rust WebAssembly**, **Python WASM Sandbox**, **Serverless AI Copilot**, **Interactive Terminal** và **Tailored A4 CV Studio**.

## Điểm nhấn công nghệ & trải nghiệm (v4.0)

- **3D Interactive SMT PCB Digital Twin (`Three.js` + Custom `GLSL` Shaders)**:
  - Mô phỏng trực tiếp bo mạch SMT 3D với shader FR-4 + đường mạch đồng 45° (`src/shaders/pcbCopper.*.glsl`) và 3 chế độ: *Assembly 3D*, *Copper X-Ray*, *Pick & Place Simulation*.
  - Liên kết 2 chiều với bảng BOM: click chip `STM32F103C8T6`, `USB-C`, `AMS1117`, `0402/0603` trên bo 3D để kiểm tra tồn kho và highlight đúng dòng bảng.
- **Multi-Runtime SMT Compute Lab (`Rust/WASM` + `Pyodide Python` + `CSV`)**:
  - **Rust → WebAssembly (`crates/bom-wasm`)**: Crate Rust biên dịch ra file `public/wasm/bom_solver.wasm` chỉ **380 bytes**, chạy benchmark 250.000 dòng BOM trên **Web Worker** đối chiếu trực tiếp với JavaScript (100% khớp checksum).
  - **Live Python Sandbox (Pyodide WASM)**: Sửa và chạy trực tiếp `tools/smt-automation/bom_reconciler.py` ngay trong trình duyệt (lazy-load on-demand, có fallback cục bộ khi offline).
  - Kéo-thả file BOM `.csv`, chỉnh sửa tồn kho từng dòng, xem biểu đồ phủ vật tư theo Feeder và xuất CSV chuẩn Excel.
- **AI Engineering Twin (`api/ask.ts` + `AiTwinDrawer.tsx`)**:
  - Trợ lý phỏng vấn 3 ngôn ngữ (`VI / EN / 中文`) nối **Google Gemini 2.5 Flash** qua Vercel Serverless API, tự động chuyển sang bộ suy luận cục bộ dựa trên dữ liệu thật (`src/utils/localTwinEngine.ts`) khi chưa cấu hình API key.
- **Workstation Engineering Terminal (`~/$`, `Ctrl+\``) & Tactile Hardware Craft**:
  - Shell tương tác chạy lệnh thật (`help`, `whoami`, `ls`, `open haixemphim`, `smt --qty 1500`, `lang zh`, `theme dark`, `cv`, `ai`).
  - Hiệu ứng ánh sáng specular theo con trỏ chuột (`useSpatialCards`), chuyển theme **View Transitions API** và âm thanh cơ học tổng hợp thuần bằng **Web Audio API** (`SFX`, tắt mặc định).
- **Tailored A4 CV Studio (`CvStudioModal.tsx`)**:
  - Tùy biến bố cục CV theo vị trí ứng tuyển (*Full Hybrid*, *Software Engineering*, *SMT & Automation*) và 3 ngôn ngữ, hỗ trợ in PDF A4 hoặc xuất file Markdown `.md`.
- **Serverless Contact API → Telegram (`api/contact.ts`), Engineering Notes Markdown, PWA & CI**:
  - Kiểm thử tự động toàn diện: Rust `cargo test` + 15 Node TypeScript unit tests + Python CLI + Oxlint + 6 Playwright E2E tests trên GitHub Actions.

## Chạy cục bộ & Kiểm thử

```bash
npm install
npm run dev          # Chạy dev server Vite
npm run validate     # Kiểm tra toàn vẹn dữ liệu 3 ngôn ngữ & Markdown notes
npm run test:rust    # Chạy Rust unit tests (crates/bom-wasm)
npm run build:wasm   # Biên dịch lại Rust -> public/wasm/bom_solver.wasm
npm test             # Chạy toàn bộ unit test TypeScript
npm run lint         # Kiểm tra mã nguồn bằng Oxlint
npm run build        # Kiểm tra kiểu TypeScript & build production
npm run test:e2e     # Chạy bộ test E2E Playwright trên bản build
```

## Biến môi trường tùy chọn trên Vercel (`.env.example`)

- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` — Bật gửi thông báo trực tiếp từ form liên hệ (`POST /api/contact`) tới Telegram.
- `GEMINI_API_KEY` — Bật chế độ Gemini 2.5 Flash trực tiếp cho **AI Engineering Twin** (`POST /api/ask`); nếu chưa cấu hình, AI Twin vẫn hoạt động mượt bằng chế độ **Local Grounded**.

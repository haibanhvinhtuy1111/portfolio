# PROJECT APOCALYPSE: LAST HUMAN

> **3D Sci-Fi Tactical Browser FPS** — Chạy trực tiếp trên trình duyệt web bằng **HTML5, CSS3, JavaScript ES Modules, Three.js (WebGL2), GLSL Shaders, Pointer Lock API, Web Audio API & IndexedDB**.

## Cốt Truyện — Năm 2147

Tập đoàn bí mật **HELIX** phát triển Dự án **ETERNITY** để điều khiển toàn bộ hệ sinh thái Trái Đất. Sau khi một tín hiệu bí ẩn ngoài không gian xâm nhập lõi trung tâm, AI **NEMESIS** thức tỉnh và quyết định xóa sổ nhân loại. Bạn vào vai **KAI RYDER** (cựu đặc nhiệm **BLACK ZERO**) tỉnh dậy trong Bệnh viện Quân sự đổ nát với thông điệp vô tuyến:

> *“Đừng tin những gì anh nhìn thấy. Dự án ETERNITY chưa bao giờ thất bại. Nó đã hoàn thành.”*

## Tính Năng Đã Xây Dựng

- **Chiến dịch 10 Chương · 20 Nhiệm Vụ · 14 Khu Vực** (từ Bệnh Viện Quân Sự Bỏ Hoang, New Eden, Ga Tàu Điện Ngầm... tới Trạm Bắc Cực, Căn Cứ Mặt Trăng, Trạm Không Gian ETERNITY và Trung Tâm Điều Khiển NEMESIS), có đoạn mở đầu điện ảnh, hội thoại phân nhánh ảnh hưởng cốt truyện, nhiệm vụ phụ, phòng bí mật, cửa khóa an ninh và tình huống bất ngờ.
- **12 Đặc Nhiệm Chơi Được**: Kai Ryder, Maya Cross, Dante Wolf, Nova, Elena Voss, Ghost, Titan, Raven, Jin Park, Dr. Morgan, Seraph, Unknown — mỗi người có kỹ năng bị động, kỹ năng chủ động (`Q`), 3 ngoại trang, cây nâng cấp riêng và thoại chiến đấu.
- **25 Vũ Khí thuộc 7 Nhóm** (Súng trường, Tiểu liên, Bắn tỉa, Shotgun, Súng máy, Năng lượng, Đặc biệt — tới *Experimental ETERNITY Weapon*), mô hình 3D góc nhìn thứ nhất, 5 cấp nâng cấp, độ giật, ADS, đạn vật lý & hiệu ứng riêng.
- **20 Loài Kẻ Địch & 10 Boss Đa Giai Đoạn**: AI đa trạng thái (*Tuần tra, Phát hiện, Truy đuổi, Tìm chỗ nấp, Bao vây, Bắn áp chế, Cận chiến, Gọi viện binh, Rút lui*), Boss 3 giai đoạn với điểm yếu phát sáng, khiên Fresnel GLSL và hiệu ứng **Slow Motion** khi tiêu diệt Boss.
- **Hệ Thống Vật Phẩm, Chế Tạo & Cây Kỹ Năng 4 Nhánh**: 12 vật phẩm (6 độ hiếm Common → Mythic), bàn chế tạo, chợ đen mua/bán, cây kỹ năng *ASSAULT / SURVIVAL / TECH / TACTICAL*.
- **Đồ Họa GLSL & Âm Thanh Web Audio API**: Sky Dome khí quyển GLSL, Fresnel Forcefield Shader, Tactical Visor Post-FX (Bloom, Chromatic Damage, EMP Glitch, Slow-Mo Grade), tổng hợp tiếng súng riêng từng loại & nhạc chiến đấu Boss.
- **Tối Ưu Hiệu Năng**: `InstancedMesh`, Object Pooling (hạt, đạn, tia, sóng xung kích), giới hạn đèn động, 3 mức đồ họa **LOW / MEDIUM / HIGH** và **Auto-FPS Scaler** tự điều chỉnh chất lượng giữ 60 FPS.
- **Hỗ Trợ Đầy Đủ PC & Điện Thoại / Máy Tính Bảng**: PC dùng chuột + bàn phím (Pointer Lock API); Mobile/Tablet tự động bật **Joystick ảo 360° (tự chạy nhanh), vuốt nửa phải để ngắm, nút bắn hỗ trợ kéo ngắm, ADS, Nhảy, Ngồi, Nạp, Kỹ năng Q, Lựu đạn, Medkit, Tương tác E, chạm đổi súng & Aim Assist nhẹ**.
- **Lưu Game Tự Động**: IndexedDB + LocalStorage tự lưu checkpoint và toàn bộ tiến trình.

## Kiến Trúc 14 Module

```text
src/
├── data/          # weapons.js (25), characters.js (12), enemies.js (20), bosses.js (10), chapters.js (10/20/14), items.js (12), skills.js, codex.js
├── shaders/       # atmosphere.{vert,frag}.glsl, shield.{vert,frag}.glsl, postfx.{vert,frag}.glsl
├── styles/        # tokens.css, base.css, menu.css, hud.css
└── engine/
    ├── GameEngine.js         ├── PlayerController.js     ├── WeaponSystem.js
    ├── EnemyAI.js            ├── BossController.js       ├── MissionManager.js
    ├── InventorySystem.js    ├── CharacterSystem.js      ├── QuestSystem.js
    ├── AudioManager.js       ├── SaveManager.js          ├── UIManager.js
    ├── EffectsManager.js     ├── LevelManager.js         └── ProceduralAssets.js
```

## Chạy & Kiểm Thử

```bash
npm install
npm run dev        # Khởi chạy local server (http://localhost:5173)
npm test           # Kiểm thử đơn vị & tính toàn vẹn dữ liệu
npm run lint       # Kiểm tra chuẩn code với Oxlint
npm run build      # Đóng gói bản production (dist/)
npm run test:e2e   # Kiểm thử toàn diện giao diện & gameplay 3D với Playwright
```

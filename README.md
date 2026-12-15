# TikTok Live Gift Race

Web đua xe tương tác trực tiếp với quà tặng **TikTok Live** — thiết kế theo kiến trúc **server-authoritative (20 tick/s)**, màn hình broadcast **PixiJS v8 WebGL2 (60 FPS)**, bảng điều khiển `/admin` có hot-reload và trang web công khai **Astro SSG chuẩn SEO**.

---

## Kiến trúc Monorepo (`pnpm` + TypeScript `strict`)

```text
├── packages/shared   # Kiểu dữ liệu Zod, PRNG có seed, luật đua, bộ khử trùng lặp streak, lọc tên
├── apps/server       # Fastify + WebSocket (MessagePack) + SQLite (better-sqlite3) + GiftSource adapters + OG PNG
├── apps/overlay      # Màn hình lên live (/overlay): Vite + TypeScript + PixiJS v8 WebGL2 + WebAudio
├── apps/admin        # Bảng quản trị (/admin) bảo vệ bằng token: Start/Stop, sửa mốc quà, chặn user, đổi theme, giả lập
├── apps/web          # Trang công khai chuẩn SEO (Astro SSG): landing, BXH ngày/tuần, mốc quà, hướng dẫn, FAQ, OG PNG
├── config/gifts.json # Cấu hình mốc quà & luật đua (hỗ trợ hot-reload không cần restart)
└── e2e/              # Kiểm thử Playwright (overlay WebGL2, F5 mid-race, admin, SEO/robots)
```

---

## 1. Cài đặt & Chạy nhanh

Yêu cầu: **Node.js ≥ 20** (khuyên dùng 22) và **pnpm ≥ 10/12**.

```bash
# 1. Cài đặt toàn bộ workspace
pnpm i

# 2. Tạo file biến môi trường (tùy chọn — không commit .env)
cp .env.example .env

# 3. Chạy chế độ giả lập đầy đủ (8 người tự động vào phòng chờ -> đếm ngược -> đua -> podium -> trận kế)
pnpm sim

# Hoặc chạy toàn bộ 4 ứng dụng (server + overlay + admin + web SEO)
pnpm dev
```

Các đường dẫn khi chạy dev (`pnpm dev`):
- **Trang công khai SEO (`apps/web`)**: `http://localhost:4321/`
- **Màn hình Overlay (`apps/overlay`)**: `http://localhost:5173/overlay/`
- **Trang Quản trị (`apps/admin`)**: `http://localhost:5174/admin/` (token mặc định trong `.env.example`: `change-me-admin-token`)
- **API & WebSocket Server (`apps/server`)**: `http://localhost:3001/api/health` và `ws://localhost:3001/ws`

Khi chạy bản production (`pnpm build && pnpm --filter @race/server start` hoặc Docker), **một cổng duy nhất (`3001`)** phục vụ đồng thời `/`, `/overlay/`, `/admin/`, `/api/*` và `/ws`.

---

## 2. Cấu hình kết nối TikTok Live thật (`.env`)

Mở file `.env` (tạo từ `.env.example`) và điền:

```env
GIFT_SOURCE=tiktok
TIKTOK_USERNAME=ten_kenh_tiktok_cua_ban
# Khóa dịch vụ ký EulerStream (khuyên dùng theo tài liệu mới nhất của tiktok-live-connector v2.6+)
TIKTOK_SIGN_API_KEY=your_eulerstream_api_key
# (Tùy chọn) Cookie phiên nếu phòng live yêu cầu xác thực WebSocket:
# TIKTOK_SESSION_COOKIE=sessionid=...; tt-target-idc=alisg
ADMIN_TOKEN=mat_khau_admin_manh_cua_ban
```

> **Lưu ý về Sign API (`tiktok-live-connector` v2.6+):** Phiên bản mới của `tiktok-live-connector` sử dụng dịch vụ ký **EulerStream** (`apiKey` truyền qua `TIKTOK_SIGN_API_KEY`). Nếu không cung cấp khóa hoặc vượt giới hạn miễn phí, kết nối có thể bị giới hạn rate-limit từ phía sign server. Bạn có thể chuyển đổi nóng giữa `SimulatorSource` và `TikTokLiveConnectorSource` ngay trong `/admin` mà không cần sửa code.

---

## 3. Thêm Overlay vào OBS Studio hoặc TikTok LIVE Studio

### A. OBS Studio (Khuyên dùng — Browser Source)
1. Trong OBS: **Sources → `+` → Browser**, đặt tên `TikTok Live Gift Race`.
2. Điền URL:
   - Dọc TikTok 9:16 nền trong suốt: `http://localhost:3001/overlay/?theme=neon&bg=transparent`
   - Dọc TikTok 9:16 có nền cảnh đầy đủ + bật âm thanh: `http://localhost:3001/overlay/?theme=neon&bg=scene&sound=1`
   - Ngang 16:9: `http://localhost:3001/overlay/?layout=landscape&theme=desert`
3. Đặt kích thước: **Width `1080` × Height `1920`** (hoặc `1920 × 1080` với `layout=landscape`).
4. Chọn **60 FPS** và bật *Refresh browser when scene becomes active*. Nếu F5 giữa trận, overlay tự động đồng bộ chính xác vị trí và trạng thái từ máy chủ.

### B. TikTok LIVE Studio (Chụp cửa sổ + Phông xanh Chroma Key)
Nếu phiên bản TikTok LIVE Studio không hỗ trợ nền trong suốt trực tiếp:
1. Mở Chrome/Edge cửa sổ riêng tại URL: `http://localhost:3001/overlay/?bg=green` (màu nền `#00FF00` chuẩn chroma key).
2. Trong TikTok LIVE Studio: **Add Source → Window Capture** → chọn cửa sổ trình duyệt đó.
3. Mở **Effects / Filter → Chroma Key** chọn màu xanh lá `#00FF00` để tách nền trong suốt đè lên camera.

### Các tham số URL hỗ trợ của `/overlay`
| Tham số | Giá trị | Mặc định | Mô tả |
|---|---|---|---|
| `layout` | `portrait` \| `landscape` | `portrait` | Bố cục 9:16 (`1080×1920`) hoặc 16:9 (`1920×1080`) |
| `theme` | `neon` \| `desert` \| `snow` | Theo máy chủ | Đổi chủ đề bản đồ (ưu tiên hơn theme server nếu khai báo) |
| `bg` | `scene` \| `transparent` \| `green` | `scene` | Nền đầy đủ, nền trong suốt OBS, hoặc phông xanh Chroma Key |
| `sound` | `0` \| `1` | `0` (Tắt) | Bật hiệu ứng âm thanh tổng hợp WebAudio |
| `ws` | URL `ws://...` | Tự động `/ws` | Trỏ tới địa chỉ WebSocket server tùy chỉnh |

---

## 4. Chỉnh sửa mốc quà không cần restart (Hot-Reload)

Toàn bộ mốc quà và luật đua nằm trong [`config/gifts.json`](./config/gifts.json):
- **`byGiftName`** (ưu tiên hàng đầu): ánh xạ trực tiếp theo tên quà (không phân biệt hoa/thường) để xử lý quà có tên/ID khác nhau theo khu vực (ví dụ `Corgi`, `Galaxy`, `Whale Diving`, `Lion`).
- **`byDiamondTier`** (dự phòng theo tổng giá trị kim cương sau khi gộp streak `diamondCount × repeatCount`):
  - `1–9💎` → **Nitro Mini** (+25% tốc độ, 3s)
  - `10–49💎` → **Turbo** (+40%, 4s, tia lửa ống xả)
  - `50–99💎` → **Khiên** (Chặn 1 đòn/bẫy trong 10s + Nitro Mini)
  - `100–499💎` → **Tên lửa** (Bắn xe ngay phía trước −50% trong 2.5s; nếu đang dẫn đầu tự đổi thành Turbo)
  - `500–1999💎` → **Vệt dầu + Mega Nitro** (Thả dầu phía sau −40% trong 4s và +60% trong 5s)
  - `2000–4999💎` → **Sét đánh** (Mọi xe khác −30% trong 3s, flash màn hình, shout-out tên người tặng)
  - `≥ 5000💎` → **Siêu xe vàng** (Hóa vàng 8s: miễn nhiễm, +80%, banner toàn màn hình, camera điện ảnh)

Chỉ cần sửa trực tiếp file `config/gifts.json` hoặc lưu từ màn hình `/admin` — máy chủ tự validate bằng Zod và cập nhật nóng tức thì (nếu JSON lỗi sẽ giữ nguyên cấu hình hợp lệ trước đó).

---

## 5. Kiểm thử, Tối ưu & Triển khai Docker

```bash
pnpm lint          # Kiểm tra ESLint strict (cấm any)
pnpm typecheck     # Kiểm tra TypeScript strict + Astro Check toàn monorepo
pnpm test          # Vitest (luật đua, PRNG cố định seed, streak, SQLite 30 ngày, hot-reload)
pnpm test:load     # Test tải burst 200 quà/giây (0 rớt sự kiện) + test chạy giả lập 6 giờ (heap ổn định)
pnpm build:static  # Build toàn bộ workspace & gộp bản tĩnh (/, /overlay, /admin)
pnpm test:e2e      # Playwright smoke test (WebGL2 overlay, F5 recovery, admin auth, SEO/robots)
```

Chạy bằng Docker Compose:
```bash
docker compose up -d --build
```
Dữ liệu SQLite lưu trong volume `race_data` và thư mục `./config` được mount trực tiếp để sửa nóng `gifts.json`.

---

## 6. Cảnh báo rủi ro & Trách nhiệm sử dụng

> **⚠️ CẢNH BÁO QUAN TRỌNG:**
> 1. Kết nối quà tặng TikTok Live trong `TikTokLiveConnectorSource` sử dụng thư viện cộng đồng **không chính thức** (`tiktok-live-connector`). Kết nối này **có thể ngừng hoạt động bất cứ lúc nào** khi TikTok thay đổi giao thức Webcast, cấu trúc Protobuf hoặc dịch vụ ký.
> 2. Việc sử dụng bộ kết nối không chính thức có thể chịu rủi ro liên quan đến **Điều khoản sử dụng (Terms of Service)** của TikTok. Người vận hành hoàn toàn tự chịu trách nhiệm khi kết nối tài khoản TikTok của mình.
> 3. Vì lý do này, toàn bộ lớp thu nhận sự kiện được trừu tượng hóa qua interface [`GiftSource`](./apps/server/src/sources/GiftSource.ts) để có thể thay thế bằng nguồn webhook/API chính thức hoặc bên thứ ba trong tương lai mà không phải viết lại game engine hay overlay.
> 4. **Quyền riêng tư:** Hệ thống không lưu thông tin riêng tư; chỉ lưu `userId`, `uniqueId`, `nickname`, URL avatar công khai và tổng điểm/kim cương thi đấu, đồng thời tự động xóa dữ liệu cũ sau **30 ngày** (`purgeExpiredData`).

---

## 7. Lưu ý tăng trưởng: SEO vs Giữ chân người xem TikTok Live

- **SEO trên `apps/web` chỉ giúp kéo lưu lượng tìm kiếm tự nhiên (Google/chia sẻ ảnh Quán Quân OG) về website và chuyển hướng sang kênh TikTok.**
- **Lượt xem thực tế trên TikTok Live phụ thuộc trực tiếp vào thời gian giữ chân người xem (viewer retention) và nhịp tương tác trong phiên live.** Do đó, màn hình `/overlay` được thiết kế chuyên biệt cho retention:
  - Trận đua ngắn gọn (**~75 giây**), kịch tính dồn về nửa cuối nhờ rubber-banding nhẹ và nhiễu tốc độ mượt có seed.
  - Đồng hồ đếm ngược rõ ràng (`5 → 1` khi xuất phát và dòng *"Trận kế tiếp sau mm:ss"* luôn hiện).
  - Vinh danh tên người tặng qua popup gom cụm (`×N`), shout-out Sét đánh và banner Siêu xe vàng.
  - Bảng **"Tặng gì được gì"** luôn hiển thị gọn ở chân màn hình để người mới vào live hiểu luật trong 3 giây.
  - Dải **Hàng chờ trận kế** hiển thị cố định (`#1 @ten • #2 @ten...`) để người đã tặng quà yên tâm ở lại chờ tới lượt mình.

---

## 8. Giả định thiết kế (Assumptions)

1. **Tương tác giữa `byGiftName` và chuỗi quà streak:** Trong `config/gifts.json`, `byGiftName` chứa các quà đặc trưng đơn lẻ/theo khu vực (`Doughnut`, `Corgi`, `Galaxy`, `Whale Diving`, `Lion`, `TikTok Universe`), còn quà chuỗi giá rẻ (`Rose`, `Finger Heart`) để `byDiamondTier` tự động nâng mốc khi người xem gửi streak lớn (ví dụ gửi `Rose × 12` = 12💎 sẽ tự kích hoạt **Turbo** thay vì chỉ Nitro Mini). Streamer vẫn có thể thêm bất kỳ tên quà nào vào `byGiftName` để ép cố định.
2. **Quà vào phòng chờ (`LOBBY`):** Quà đầu tiên của người chơi vừa là vé vào đường đua vừa nạp sẵn hiệu ứng vật phẩm của mốc đó trên xe; đồng hồ đếm ngược thời gian hiệu lực của vật phẩm chỉ bắt đầu trừ khi chuyển sang trạng thái `RACING`, giúp người vào sớm không bị thiệt buff.
3. **Vệt dầu (`oil_mega_nitro`):** Đặt trên mặt đường phía sau xe thả (`pos - 0.03`) tồn tại 12 giây; xe chủ nhân miễn nhiễm với vệt dầu của chính mình, còn các xe chạy sau đi ngang qua bị giảm −40% tốc độ trong 4 giây (mỗi xe chỉ dính tối đa 1 lần trên cùng một vệt dầu).
4. **Hồi chiêu & chống spam:** Mỗi loại vật phẩm có hồi chiêu riêng (`2.2s–10s`) nhằm chống spam khóa buff liên tục, nhưng **tất cả kim cương vẫn luôn được cộng đầy đủ** vào cấp độ xe (`Lv1..Lv5`), mục tiêu trận và bảng xếp hạng.
5. **Chế độ Preview tĩnh (Vercel):** Khi `/overlay/` được mở trên hosting tĩnh không có WebSocket server đi kèm (và không đặt `?demo=0`), overlay tự chuyển sang chế độ **DEMO OFFLINE** chạy cục bộ `RaceEngine` (được lazy-load riêng để không phình bundle live) giúp khách xem thử ngay 60 FPS mà không thấy màn hình trắng.
6. **Phân phối đường dẫn bản dựng:** Ở môi trường production/Docker/Vercel, trang SEO phục vụ tại `/`, màn hình live tại `/overlay/`, và trang quản trị tại `/admin/` (đều gắn `noindex` trong HTML, header `X-Robots-Tag` và chặn trong `robots.txt`).

---

## 9. Lộ trình phát triển tiếp theo (Next Steps)

1. **Cơ chế "Tài trợ xe" cho khán giả ngoài trận:** Cho phép người xem chưa có làn tặng quà kèm số xe (qua chat `#3` hoặc cấu hình mặc định hỗ trợ xe gần nhất) để tiếp Nitro/Khiên cho tay đua họ cổ vũ.
2. **Đấu Đội (Team Battle 4v4 / Red vs Blue):** Chia 8 làn thành 2 phe tranh tổng điểm và mở khóa hiệu ứng cổ vũ tập thể.
3. **Đọc tên người tặng bằng giọng nói (TTS) & gói âm thanh tùy biến:** Tích hợp Web Speech API / audio sprite cho streamer thích bình luận tự động.
4. **Đồng bộ Bảng Xếp Hạng Live sang Webhook rebuild tự động:** Thiết lập cron job xuất `data/leaderboard-export.json` mỗi giờ và gọi deploy hook để trang `/bang-xep-hang/` luôn hiển thị top ngày/tuần mới nhất.
5. **Adapter nguồn quà mở rộng:** Bổ sung `WebhookGiftSource` hoặc đối tác TikTok LIVE chính thức thực thi cùng interface `GiftSource`.

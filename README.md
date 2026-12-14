# MOTO RUSH LIVE — Đua Xe Máy Tặng Quà TikTok Live

Web tương tác trực tiếp dành cho **TikTok LIVE / OBS Studio / TikTok LIVE Studio**: mỗi khi người xem tặng quà, họ lập tức sở hữu một chiếc xe máy phân khối lớn mang tên & avatar của mình vào vạch xuất phát và đua kịch tính để **random người chiến thắng**!

## Tính Năng Chính

- **Tặng Quà Vào Đường Đua Tự Động**:
  - Đang chờ / Đếm ngược: tặng quà là lên xe xếp làn ngay kèm tiếng rồ ga + thông báo trực tiếp.
  - Đang đua: người đã trên đường đua tặng thêm quà sẽ **bốc đầu kích hoạt Nitro**; người mới tặng đầu chặng (<25%) lao thẳng vào đua, tặng cuối chặng tự động xếp hàng vào ván tiếp theo.
- **Đua Xe Máy 60 FPS & Random Người Thắng Công Bằng**:
  - Chế độ **🎲 100% Random Công Bằng** (mặc định): mọi người tặng quà đều có cơ hội thắng ngang nhau, kèm biến cố ngẫu nhiên kịch tính trên đường đua (*🔥 Bốc đầu Nitro, ⚡ Bắt gió đuôi, 🍌 Trượt vũng dầu, ⚠️ Vấp ổ gà, 💨 Nước rút chặng cuối*).
  - Tùy chọn **🔥 Quà Lớn Thêm Nitro** cho streamer muốn ưu ái nhẹ quà lớn mà vẫn giữ bất ngờ.
  - **Vòng lặp tự động (Auto-Loop)**: Hết ván hiện bục vinh danh + pháo hoa + lưu **Bảng Vàng Nhà Vô Địch**, tự động mở ván mới để treo máy livestream liên tục.
- **Sẵn Sàng Cho OBS / TikTok LIVE Studio & Điện Thoại**:
  - Chuyển nhanh khung **9:16 Dọc (TikTok)** hoặc **16:9 Ngang**.
  - **Chế độ OBS** (phím `H` hoặc link `/?obs=1&layout=vertical&ws=ws://localhost:21213`) ẩn bảng điều khiển để quay sạch đường đua.
- **2 Cách Kết Nối Quà TikTok LIVE Thật + Bộ Mô Phỏng Sẵn Trên Web**:
  1. **Chơi & Test ngay trên web**: Bấm 7 loại quà TikTok mẫu hoặc bật **Auto-Viewer LIVE** để xem phòng live hoạt động tức thì.
  2. **Kết nối TikFinity (Không cần code)**: Mở *TikFinity* → bật WebSocket Server (`ws://localhost:21213`) → vào tab **Nối TikTok Live** bấm **Kết Nối LIVE**.
  3. **Kết nối bằng Bridge đi kèm (`bridge/server.js`)**:
     ```bash
     cd bridge
     npm install
     TIKTOK_USER=ten_kenh_tiktok_cua_ban npm start
     ```

## Chạy & Kiểm Thử Local

```bash
npm install
npm run dev        # Khởi chạy local server
npm test           # Chạy Unit Test logic đường đua & random
npm run lint       # Kiểm tra code với Oxlint
npm run build      # Build bản production (dist/)
npm run test:e2e   # Kiểm thử E2E giao diện Desktop & Mobile bằng Playwright
```

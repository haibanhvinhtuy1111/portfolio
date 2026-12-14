/**
 * MOTO RUSH LIVE — Local TikTok LIVE WebSocket Bridge
 *
 * Cách chạy trên máy tính khi livestream:
 *   cd bridge
 *   npm install
 *   TIKTOK_USER=ten_kenh_tiktok_cua_ban npm start
 *
 * Bridge mở WebSocket tại ws://localhost:21213 (tương thích chuẩn TikFinity)
 * và tự động đẩy mọi sự kiện tặng quà thật lên web Đua Xe Máy Live TikTok!
 */

import { WebSocketServer } from 'ws';
import { WebcastPushConnection } from 'tiktok-live-connector';

const PORT = Number(process.env.PORT || 21213);
const TIKTOK_USER = (process.env.TIKTOK_USER || process.argv[2] || '').replace(/^@/, '').trim();

if (!TIKTOK_USER) {
  console.error('❌ Thiếu tên kênh TikTok! Chạy lệnh: TIKTOK_USER=ten_kenh npm start');
  process.exit(1);
}

const wss = new WebSocketServer({ port: PORT });
const clients = new Set();

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.send(
    JSON.stringify({
      event: 'bridge_status',
      data: { connected: true, username: TIKTOK_USER },
    }),
  );
  ws.on('close', () => clients.delete(ws));
});

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === 1) ws.send(msg);
  }
}

const tiktok = new WebcastPushConnection(TIKTOK_USER, {
  processInitialData: false,
  enableExtendedGiftInfo: true,
});

tiktok
  .connect()
  .then((state) => {
    console.log(`✅ Đã kết nối TikTok LIVE @${TIKTOK_USER} (Room ID: ${state.roomId})`);
    console.log(`📡 WebSocket đang phát tại ws://localhost:${PORT}`);
  })
  .catch((err) => {
    console.error('❌ Không kết nối được phòng LIVE (hãy chắc chắn kênh đang bật LIVE):', err.message);
  });

tiktok.on('gift', (data) => {
  // Với quà streak (type 1), gửi khi kết thúc chuỗi hoặc từng đơn lẻ
  if (data.giftType === 1 && !data.repeatEnd) return;
  const count = Math.max(1, Number(data.repeatCount || 1));
  const coins = Math.max(1, Number(data.diamondCount || 1)) * count;

  broadcast({
    event: 'gift',
    data: {
      uniqueId: data.uniqueId,
      nickname: data.nickname || data.uniqueId,
      profilePictureUrl: data.profilePictureUrl || '',
      giftId: data.giftId,
      giftName: data.giftName || 'Quà TikTok',
      repeatCount: count,
      diamondCount: coins,
    },
  });
  console.log(`🎁 @${data.uniqueId} tặng ${count}× ${data.giftName} (${coins} xu)`);
});

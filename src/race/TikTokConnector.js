/**
 * TikTokConnector — Dual-protocol WebSocket client for real TikTok LIVE gifts.
 * Supports:
 *  1) TikFinity Desktop App WebSocket (`ws://localhost:21213`)
 *  2) Bundled local Node bridge (`bridge/server.js` using `tiktok-live-connector`)
 *  3) Custom JSON gift payloads `{ event: 'gift', data: { uniqueId, nickname, giftName, repeatCount, diamondCount, profilePictureUrl } }`
 */

import { matchGiftMeta } from '../data/gifts.js';

/**
 * Pure parser converting TikFinity or bridge WebSocket JSON messages into normalized gift events.
 */
export function parseTikTokMessage(rawText) {
  let msg;
  try {
    msg = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;

  const eventName = String(msg.event || msg.type || '').toLowerCase();
  if (eventName === 'bridge_status') {
    return { kind: 'status', username: msg.data?.username || '' };
  }

  if (eventName !== 'gift') return null;
  const d = msg.data || msg;

  // Ignore intermediate TikTok combo streak ticks if repeatEnd is explicitly false
  if (d.giftType === 1 && d.repeatEnd === false) return null;

  const uniqueId = String(d.uniqueId || d.userId || d.username || 'viewer').replace(/^@/, '');
  const nickname = String(d.nickname || uniqueId);
  const repeatCount = Math.max(1, Number(d.repeatCount || d.count || 1));
  const unitCoins = Math.max(1, Number(d.diamondCount || d.coins || 1));
  const totalCoins = d.totalCoins ? Number(d.totalCoins) : unitCoins * repeatCount;
  const giftName = String(d.giftName || d.gift?.name || 'Quà TikTok');
  const meta = matchGiftMeta(giftName, unitCoins);

  return {
    kind: 'gift',
    uniqueId,
    nickname,
    avatarUrl: String(d.profilePictureUrl || d.avatarUrl || ''),
    giftId: meta.id,
    giftName: giftName || meta.name,
    emoji: meta.emoji,
    repeatCount,
    coins: totalCoins,
    nitroPower: meta.nitroPower,
    bikeTier: meta.bikeTier,
  };
}

export class TikTokConnector {
  constructor({ onGift, onStatusChange }) {
    this.onGift = onGift;
    this.onStatusChange = onStatusChange;
    this.ws = null;
    this.status = 'disconnected'; // disconnected | connecting | connected | error
    this.url = 'ws://localhost:21213';
    this.channelName = '';
    this.reconnectTimer = null;
    this.shouldReconnect = false;
  }

  connect(wsUrl = 'ws://localhost:21213', channelName = '') {
    this.disconnect();
    this.url = wsUrl.trim() || 'ws://localhost:21213';
    this.channelName = channelName.replace(/^@/, '').trim();
    this.shouldReconnect = true;
    this._openSocket();
  }

  _openSocket() {
    if (typeof WebSocket === 'undefined') {
      this._setStatus('error', 'Trình duyệt không hỗ trợ WebSocket.');
      return;
    }

    this._setStatus('connecting', `Đang kết nối ${this.url}...`);
    try {
      this.ws = new WebSocket(this.url);
    } catch (err) {
      this._setStatus('error', `URL không hợp lệ: ${err.message}`);
      return;
    }

    this.ws.onopen = () => {
      this._setStatus(
        'connected',
        this.channelName ? `Đang nhận quà LIVE @${this.channelName}` : `Đã kết nối LIVE (${this.url})`,
      );
    };

    this.ws.onmessage = (ev) => {
      const parsed = parseTikTokMessage(ev.data);
      if (!parsed) return;
      if (parsed.kind === 'status' && parsed.username) {
        this.channelName = parsed.username;
        this._setStatus('connected', `Đang nhận quà LIVE @${parsed.username}`);
      } else if (parsed.kind === 'gift') {
        this.onGift?.(parsed);
      }
    };

    this.ws.onerror = () => {
      this._setStatus('error', 'Không tìm thấy TikFinity / Bridge tại cổng này. Bật bridge hoặc dùng Mô phỏng quà.');
    };

    this.ws.onclose = () => {
      if (this.shouldReconnect) {
        this._setStatus('connecting', 'Mất kết nối — đang thử kết nối lại sau 4 giây...');
        this.reconnectTimer = window.setTimeout(() => this._openSocket(), 4000);
      } else if (this.status !== 'error') {
        this._setStatus('disconnected', 'Chế độ Độc lập (Chưa nối TikTok Live)');
      }
    };
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this._setStatus('disconnected', 'Chế độ Độc lập (Sẵn sàng kết nối TikTok Live)');
  }

  _setStatus(status, message) {
    this.status = status;
    this.onStatusChange?.({ status, message, url: this.url, channelName: this.channelName });
  }
}

import {
  ControlEvent,
  TikTokLiveConnection,
  WebcastEvent,
  type TikTokLiveConstructorConnectionOptions,
  type User,
} from 'tiktok-live-connector';
import type { EngagementEvent, RawGiftEvent } from '@race/shared';
import type { GiftSource, GiftSourceCallbacks, GiftSourceStatus } from './GiftSource.js';

export interface TikTokConnectorOptions {
  uniqueId: string;
  signApiKey?: string;
  sessionCookie?: string;
}

function extractAvatarUrl(user: User | undefined): string {
  return (
    user?.avatarThumb?.urlList?.[0] ??
    user?.avatarMedium?.urlList?.[0] ??
    user?.avatarLarge?.urlList?.[0] ??
    ''
  );
}

function parseCookieSession(
  rawCookie: string | undefined,
): { sessionId: string; ttTargetIdc: string } | null {
  if (!rawCookie) return null;
  const sessionMatch = /(?:^|;\s*)sessionid=([^;]+)/i.exec(rawCookie);
  const idcMatch = /(?:^|;\s*)tt-target-idc=([^;]+)/i.exec(rawCookie);
  if (!sessionMatch?.[1]) return null;
  return {
    sessionId: sessionMatch[1].trim(),
    ttTargetIdc: idcMatch?.[1]?.trim() || 'alisg',
  };
}

/**
 * Real TikTok LIVE adapter backed by unofficial `tiktok-live-connector` v2.6+.
 * Implements the pluggable `GiftSource` interface so swapping to another provider
 * requires zero changes in RaceEngine, Overlay, or Admin.
 *
 * Listens to: gift, member, like, follow, share, chat, roomUser, streamEnd.
 * Reconnects automatically with exponential backoff (2s -> 4s -> 8s -> ... -> 60s).
 */
export class TikTokLiveConnectorSource implements GiftSource {
  readonly kind = 'tiktok' as const;
  private readonly uniqueId: string;
  private readonly signApiKey?: string;
  private readonly sessionCookie?: string;

  private connection: TikTokLiveConnection | null = null;
  private callbacks: GiftSourceCallbacks | null = null;
  private status: GiftSourceStatus = 'idle';
  private detail = 'Chưa kết nối TikTok Live';
  private stopped = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: TikTokConnectorOptions) {
    this.uniqueId = options.uniqueId.replace(/^@+/, '').trim();
    this.signApiKey = options.signApiKey?.trim() || undefined;
    this.sessionCookie = options.sessionCookie?.trim() || undefined;
  }

  getStatus(): { status: GiftSourceStatus; detail: string } {
    return { status: this.status, detail: this.detail };
  }

  async start(callbacks: GiftSourceCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.stopped = false;
    this.reconnectAttempts = 0;

    if (!this.uniqueId) {
      this.setStatus('error', 'Thiếu TIKTOK_USERNAME trong cấu hình .env');
      return;
    }

    await this.connectNow();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    await this.cleanupConnection();
    this.setStatus('stopped', `Đã ngắt kết nối @${this.uniqueId}`);
  }

  private async connectNow(): Promise<void> {
    if (this.stopped) return;
    await this.cleanupConnection();

    this.setStatus('connecting', `Đang kết nối TikTok LIVE @${this.uniqueId}...`);

    const parsedSession = parseCookieSession(this.sessionCookie);
    const connOptions: TikTokLiveConstructorConnectionOptions = parsedSession
      ? {
          processInitialData: false,
          enableExtendedGiftInfo: true,
          fetchRoomInfoOnConnect: true,
          ...(this.signApiKey ? { apiKey: this.signApiKey } : {}),
          authenticateWs: true,
          session: {
            cookie: {
              type: 'cookie',
              value: parsedSession,
            },
          },
        }
      : {
          processInitialData: false,
          enableExtendedGiftInfo: true,
          fetchRoomInfoOnConnect: true,
          ...(this.signApiKey ? { apiKey: this.signApiKey } : {}),
        };

    const conn = new TikTokLiveConnection(this.uniqueId, connOptions);
    this.connection = conn;

    conn.on(ControlEvent.CONNECTED, (state) => {
      this.reconnectAttempts = 0;
      this.setStatus('connected', `Đã kết nối @${this.uniqueId} (roomId: ${state.roomId})`);
    });

    conn.on(ControlEvent.DISCONNECTED, (ev) => {
      if (this.stopped) return;
      this.setStatus(
        'reconnecting',
        `Mất kết nối @${this.uniqueId} (code ${ev.code}${ev.reason ? `: ${ev.reason}` : ''})`,
      );
      this.scheduleReconnect();
    });

    conn.on(ControlEvent.ERROR, (err: unknown) => {
      if (this.stopped) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatus('error', `Lỗi TikTok connector: ${msg}`);
    });

    // ---- GIFT ----
    conn.on(WebcastEvent.GIFT, (msg) => {
      const user = msg.user;
      const userId = user?.id || user?.displayId || 'unknown';
      const uniqueId = user?.displayId || user?.nickname || userId;
      const nickname = user?.nickname || uniqueId;
      const giftName = msg.gift?.name || `Gift #${msg.giftId}`;
      const diamondCount = msg.gift?.diamondCount ?? 1;
      const repeatCount = Math.max(1, msg.repeatCount || 1);
      const giftType = msg.gift?.type ?? (msg.gift?.combo ? 1 : 0);
      const repeatEnd = Boolean(msg.repeatEnd);

      const rawGift: RawGiftEvent = {
        source: 'tiktok',
        userId: String(userId),
        uniqueId,
        nickname,
        avatarUrl: extractAvatarUrl(user),
        giftId: String(msg.giftId || msg.gift?.id || '0'),
        giftName,
        diamondCount,
        repeatCount,
        giftType,
        repeatEnd,
        msgId: msg.common?.msgId || `${userId}_${msg.giftId}_${Date.now()}_${repeatCount}`,
        timestamp: Date.now(),
      };
      this.callbacks?.onGift(rawGift);
    });

    // ---- MEMBER ----
    conn.on(WebcastEvent.MEMBER, (msg) => {
      this.emitEngagement({
        type: 'member',
        userId: msg.user?.id,
        uniqueId: msg.user?.displayId,
        nickname: msg.user?.nickname,
        avatarUrl: extractAvatarUrl(msg.user),
        timestamp: Date.now(),
      });
    });

    // ---- LIKE ----
    conn.on(WebcastEvent.LIKE, (msg) => {
      this.emitEngagement({
        type: 'like',
        userId: msg.user?.id,
        uniqueId: msg.user?.displayId,
        nickname: msg.user?.nickname,
        count: msg.count || 1,
        timestamp: Date.now(),
      });
    });

    // ---- FOLLOW ----
    conn.on(WebcastEvent.FOLLOW, (msg) => {
      this.emitEngagement({
        type: 'follow',
        userId: msg.user?.id,
        uniqueId: msg.user?.displayId,
        nickname: msg.user?.nickname,
        avatarUrl: extractAvatarUrl(msg.user),
        timestamp: Date.now(),
      });
    });

    // ---- SHARE ----
    conn.on(WebcastEvent.SHARE, (msg) => {
      this.emitEngagement({
        type: 'share',
        userId: msg.user?.id,
        uniqueId: msg.user?.displayId,
        nickname: msg.user?.nickname,
        avatarUrl: extractAvatarUrl(msg.user),
        timestamp: Date.now(),
      });
    });

    // ---- CHAT ----
    conn.on(WebcastEvent.CHAT, (msg) => {
      this.emitEngagement({
        type: 'chat',
        userId: msg.user?.id,
        uniqueId: msg.user?.displayId,
        nickname: msg.user?.nickname,
        comment: msg.content,
        timestamp: Date.now(),
      });
    });

    // ---- ROOM USER COUNT ----
    conn.on(WebcastEvent.ROOM_USER, (msg) => {
      const parsed = Number.parseInt(msg.total || msg.totalUser || '0', 10);
      this.emitEngagement({
        type: 'roomUser',
        viewerCount: Number.isFinite(parsed) ? parsed : 0,
        timestamp: Date.now(),
      });
    });

    // ---- STREAM END ----
    conn.on(WebcastEvent.STREAM_END, () => {
      this.emitEngagement({
        type: 'streamEnd',
        timestamp: Date.now(),
      });
      if (!this.stopped) {
        this.setStatus('reconnecting', `Phiên live @${this.uniqueId} đã kết thúc — chờ live mới...`);
        this.scheduleReconnect(30_000);
      }
    });

    try {
      await conn.connect();
    } catch (err) {
      if (this.stopped) return;
      const message = err instanceof Error ? err.message : String(err);
      this.setStatus('reconnecting', `Không kết nối được @${this.uniqueId}: ${message}`);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(explicitDelayMs?: number): void {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectAttempts++;
    const delayMs =
      explicitDelayMs ?? Math.min(60_000, 2000 * Math.pow(2, Math.min(5, this.reconnectAttempts - 1)));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectNow();
    }, delayMs);
  }

  private async cleanupConnection(): Promise<void> {
    if (!this.connection) return;
    const prev = this.connection;
    this.connection = null;
    try {
      prev.removeAllListeners();
      await prev.disconnect();
    } catch {
      // Safe cleanup on failed or closed socket
    }
  }

  private emitEngagement(ev: EngagementEvent): void {
    this.callbacks?.onEngagement(ev);
  }

  private setStatus(status: GiftSourceStatus, detail: string): void {
    this.status = status;
    this.detail = detail;
    this.callbacks?.onStatusChange(status, detail);
  }
}

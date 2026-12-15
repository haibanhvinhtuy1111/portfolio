import type { EngagementEvent, RawGiftEvent } from '@race/shared';

export type GiftSourceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'stopped' | 'error';

export interface GiftSourceCallbacks {
  onGift: (event: RawGiftEvent) => void;
  onEngagement: (event: EngagementEvent) => void;
  onStatusChange: (status: GiftSourceStatus, detail: string) => void;
}

/**
 * Unified adapter interface for ingesting TikTok Live events.
 * Allows swapping between `TikTokLiveConnectorSource`, `SimulatorSource`,
 * or any official/third-party webhook source without touching game logic.
 */
export interface GiftSource {
  readonly kind: 'tiktok' | 'simulator';
  start(callbacks: GiftSourceCallbacks): Promise<void>;
  stop(): Promise<void>;
  getStatus(): { status: GiftSourceStatus; detail: string };
}

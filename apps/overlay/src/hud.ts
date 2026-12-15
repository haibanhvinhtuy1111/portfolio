import {
  ITEM_SPECS,
  MAX_SIMULTANEOUS_POPUPS,
  type DiamondTier,
  type RacePhase,
  type RaceSnapshot,
} from '@race/shared';
import type { ConnectionState } from './wsClient.js';

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const PHASE_LABELS: Record<RacePhase, string> = {
  LOBBY: 'PHÒNG CHỜ',
  COUNTDOWN: 'CHUẨN BỊ',
  RACING: 'ĐANG ĐUA',
  FINISH: 'VỀ ĐÍCH',
  INTERMISSION: 'BẢNG XẾP HẠNG',
};

interface PooledPopupNode {
  root: HTMLDivElement;
  title: HTMLDivElement;
  sub: HTMLDivElement;
  badge: HTMLSpanElement;
}

/**
 * Pooled zero-churn DOM HUD layered cleanly over the PixiJS WebGL2 canvas.
 * Keeps crisp Vietnamese typography for:
 *  - Countdown clock, Match Goal progress bar, "Trận kế tiếp sau mm:ss"
 *  - Always-visible compact Gift Tier cheat sheet ("Tặng gì được gì")
 *  - Fixed FIFO Waiting Queue bar
 *  - Pooled 5 Gift Popups + Lightning Shoutout + Golden Supercar Cinematic Banner
 *  - Podium Top 3 & Intermission Daily/Weekly Leaderboard
 */
export class OverlayHud {
  private readonly root: HTMLElement;
  private connBadge!: HTMLElement;
  private matchLabel!: HTMLElement;
  private phaseBadge!: HTMLElement;
  private timerEl!: HTMLElement;
  private nextMatchEl!: HTMLElement;
  private viewerEl!: HTMLElement;
  private goalFillEl!: HTMLElement;
  private goalTextEl!: HTMLElement;
  private tierListEl!: HTMLElement;
  private queueStripEl!: HTMLElement;
  private countdownModal!: HTMLElement;
  private countdownNumber!: HTMLElement;
  private bannerEl!: HTMLElement;
  private podiumModal!: HTMLElement;
  private podiumGrid!: HTMLElement;
  private intermissionModal!: HTMLElement;
  private intermissionList!: HTMLElement;
  private popupNodes: PooledPopupNode[] = [];

  private renderedTierSignature = '';
  private renderedQueueSignature = '';
  private renderedPodiumMatch = -1;
  private renderedIntermissionMatch = -1;

  constructor(root: HTMLElement) {
    this.root = root;
    this.mountStructure();
  }

  setConnectionState(state: ConnectionState, detail: string): void {
    this.connBadge.textContent = detail;
    this.connBadge.dataset['state'] = state;
  }

  update(snapshot: RaceSnapshot): void {
    this.matchLabel.textContent = `TRẬN #${snapshot.matchId}`;
    this.phaseBadge.textContent = PHASE_LABELS[snapshot.phase];
    this.phaseBadge.dataset['phase'] = snapshot.phase;
    this.timerEl.textContent = formatClock(snapshot.phaseRemainingMs);
    this.viewerEl.textContent = `${snapshot.viewerCount.toLocaleString('vi-VN')} mắt xem`;

    if (snapshot.phase === 'LOBBY') {
      const slotsLeft = Math.max(0, snapshot.rules.maxPlayers - snapshot.cars.length);
      this.nextMatchEl.textContent =
        slotsLeft > 0
          ? `Tặng ≥${snapshot.rules.joinMinDiamonds}💎 để vào đua (còn ${slotsLeft} chỗ)`
          : 'Đủ tay đua — chuẩn bị xuất phát!';
    } else {
      this.nextMatchEl.textContent = `Trận kế tiếp sau ${formatClock(snapshot.nextMatchInMs)}`;
    }

    const goalPct = Math.min(100, (snapshot.matchDiamonds / Math.max(1, snapshot.matchGoalDiamonds)) * 100);
    this.goalFillEl.style.width = `${goalPct.toFixed(1)}%`;
    this.goalTextEl.textContent = `Mục tiêu trận: ${snapshot.matchDiamonds.toLocaleString('vi-VN')} / ${snapshot.matchGoalDiamonds.toLocaleString('vi-VN')} 💎`;

    this.syncGiftTiers(snapshot.giftTiers);
    this.syncQueue(snapshot);
    this.syncPopups(snapshot);
    this.syncCountdown(snapshot);
    this.syncPodium(snapshot);
    this.syncIntermission(snapshot);
  }

  private mountStructure(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-row">
          <div class="hud-pill-group">
            <span class="conn-badge" data-state="connecting">Đang kết nối...</span>
            <span class="match-label">TRẬN #1</span>
            <span class="phase-badge" data-phase="LOBBY">PHÒNG CHỜ</span>
          </div>
          <div class="hud-clock-box">
            <span class="clock-value">02:00</span>
            <span class="viewer-count">0 mắt xem</span>
          </div>
        </div>

        <div class="goal-wrap">
          <div class="goal-track"><div class="goal-fill" style="width:0%"></div></div>
          <div class="goal-meta">
            <span class="goal-text">Mục tiêu trận: 0 / 2.500 💎</span>
            <span class="next-match">Trận kế tiếp sau 00:00</span>
          </div>
        </div>
      </div>

      <div class="cinematic-banner" hidden></div>

      <div class="popup-stack"></div>

      <div class="countdown-modal" hidden>
        <div class="countdown-label">SẴN SÀNG XUẤT PHÁT!</div>
        <div class="countdown-num">5</div>
      </div>

      <div class="podium-modal" hidden>
        <div class="modal-kicker">KẾT QUẢ CHUNG CUỘC</div>
        <div class="modal-title">TOP 3 PODIUM</div>
        <div class="podium-grid"></div>
      </div>

      <div class="intermission-modal" hidden>
        <div class="modal-kicker">BẢNG VÀNG HÔM NAY</div>
        <div class="modal-title">TOP TAY ĐUA &amp; NGƯỜI TẶNG QUÀ</div>
        <div class="intermission-list"></div>
      </div>

      <div class="hud-bottom">
        <div class="queue-strip"></div>
        <div class="gift-sheet">
          <div class="sheet-title">TẶNG QUÀ ĐỂ VÀO ĐUA &amp; KÍCH HOẠT VẬT PHẨM</div>
          <div class="tier-list"></div>
        </div>
      </div>
    `;

    this.connBadge = this.root.querySelector('.conn-badge')!;
    this.matchLabel = this.root.querySelector('.match-label')!;
    this.phaseBadge = this.root.querySelector('.phase-badge')!;
    this.timerEl = this.root.querySelector('.clock-value')!;
    this.nextMatchEl = this.root.querySelector('.next-match')!;
    this.viewerEl = this.root.querySelector('.viewer-count')!;
    this.goalFillEl = this.root.querySelector('.goal-fill')!;
    this.goalTextEl = this.root.querySelector('.goal-text')!;
    this.tierListEl = this.root.querySelector('.tier-list')!;
    this.queueStripEl = this.root.querySelector('.queue-strip')!;
    this.countdownModal = this.root.querySelector('.countdown-modal')!;
    this.countdownNumber = this.root.querySelector('.countdown-num')!;
    this.bannerEl = this.root.querySelector('.cinematic-banner')!;
    this.podiumModal = this.root.querySelector('.podium-modal')!;
    this.podiumGrid = this.root.querySelector('.podium-grid')!;
    this.intermissionModal = this.root.querySelector('.intermission-modal')!;
    this.intermissionList = this.root.querySelector('.intermission-list')!;

    // Pre-allocate exactly MAX_SIMULTANEOUS_POPUPS (5) pooled DOM popup nodes
    const stack = this.root.querySelector('.popup-stack')!;
    for (let i = 0; i < MAX_SIMULTANEOUS_POPUPS; i++) {
      const card = document.createElement('div');
      card.className = 'popup-card';
      card.hidden = true;

      const title = document.createElement('div');
      title.className = 'popup-title';

      const sub = document.createElement('div');
      sub.className = 'popup-sub';

      const badge = document.createElement('span');
      badge.className = 'popup-badge';

      const textWrap = document.createElement('div');
      textWrap.className = 'popup-text';
      textWrap.append(title, sub);

      card.append(textWrap, badge);
      stack.appendChild(card);

      this.popupNodes.push({ root: card, title, sub, badge });
    }
  }

  private syncGiftTiers(tiers: DiamondTier[]): void {
    const sig = tiers.map((t) => `${t.minDiamonds}-${t.maxDiamonds}:${t.name}`).join('|');
    if (sig === this.renderedTierSignature) return;
    this.renderedTierSignature = sig;

    this.tierListEl.innerHTML = '';
    for (const tier of tiers) {
      const item = document.createElement('div');
      item.className = 'tier-chip';
      const color = ITEM_SPECS[tier.itemId]?.colorHex ?? '#00F0FF';
      item.style.borderColor = color;

      const rangeText =
        tier.maxDiamonds === null
          ? `≥${tier.minDiamonds.toLocaleString('vi-VN')}💎`
          : `${tier.minDiamonds}–${tier.maxDiamonds}💎`;

      const rangeSpan = document.createElement('span');
      rangeSpan.className = 'tier-range';
      rangeSpan.style.color = color;
      rangeSpan.textContent = rangeText;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'tier-name';
      nameSpan.textContent = tier.name;

      item.append(rangeSpan, nameSpan);
      this.tierListEl.appendChild(item);
    }
  }

  private syncQueue(snapshot: RaceSnapshot): void {
    const sig = snapshot.queue.map((q) => `${q.position}:${q.uniqueId}`).join(',');
    if (sig === this.renderedQueueSignature) return;
    this.renderedQueueSignature = sig;

    if (snapshot.queue.length === 0) {
      this.queueStripEl.textContent = `Hàng chờ trận kế: Trống — Tặng ≥${snapshot.rules.joinMinDiamonds}💎 để giữ chỗ trước!`;
      return;
    }

    const preview = snapshot.queue
      .slice(0, 5)
      .map((q) => `#${q.position} @${q.uniqueId}`)
      .join('  •  ');
    const extra = snapshot.queue.length > 5 ? ` (+${snapshot.queue.length - 5})` : '';
    this.queueStripEl.textContent = `Hàng chờ trận kế (${snapshot.queue.length}): ${preview}${extra}`;
  }

  private syncPopups(snapshot: RaceSnapshot): void {
    let bannerText = '';
    let bannerKind = '';

    for (let i = 0; i < this.popupNodes.length; i++) {
      const node = this.popupNodes[i]!;
      const popup = snapshot.popups[i];
      if (!popup) {
        node.root.hidden = true;
        continue;
      }

      node.root.hidden = false;
      const spec = ITEM_SPECS[popup.itemId];
      node.root.style.borderLeftColor = spec?.colorHex ?? '#00F0FF';
      node.root.dataset['highlight'] = popup.goldenBanner
        ? 'golden'
        : popup.shoutout
          ? 'lightning'
          : 'normal';

      const countSuffix = popup.count > 1 ? ` x${popup.count}` : '';
      node.title.textContent = `@${popup.uniqueId} vừa tặng ${popup.giftName}${countSuffix}`;
      node.sub.textContent = `→ ${popup.itemLabel}`;
      node.badge.textContent =
        popup.totalDiamonds > 0 ? `${popup.totalDiamonds.toLocaleString('vi-VN')}💎` : 'BUFF';

      if (popup.goldenBanner) {
        bannerText = `★ SIÊU XE VÀNG! @${popup.uniqueId} kích hoạt MIỄN NHIỄM +80% TỐC ĐỘ! ★`;
        bannerKind = 'golden';
      } else if (popup.shoutout && bannerKind !== 'golden') {
        bannerText = `⚡ SÉT ĐÁNH TOÀN SÂN! Cảm ơn @${popup.uniqueId} (${popup.totalDiamonds.toLocaleString('vi-VN')}💎)!`;
        bannerKind = 'lightning';
      }
    }

    if (bannerText) {
      this.bannerEl.hidden = false;
      this.bannerEl.textContent = bannerText;
      this.bannerEl.dataset['kind'] = bannerKind;
    } else {
      this.bannerEl.hidden = true;
    }
  }

  private syncCountdown(snapshot: RaceSnapshot): void {
    if (snapshot.phase === 'COUNTDOWN') {
      this.countdownModal.hidden = false;
      const sec = Math.max(1, Math.ceil(snapshot.phaseRemainingMs / 1000));
      this.countdownNumber.textContent = String(sec);
    } else {
      this.countdownModal.hidden = true;
    }
  }

  private syncPodium(snapshot: RaceSnapshot): void {
    if (snapshot.phase !== 'FINISH' || snapshot.podium.length === 0) {
      this.podiumModal.hidden = true;
      return;
    }
    this.podiumModal.hidden = false;
    if (this.renderedPodiumMatch === snapshot.matchId) return;
    this.renderedPodiumMatch = snapshot.matchId;

    this.podiumGrid.innerHTML = '';
    const ordered = [snapshot.podium[1], snapshot.podium[0], snapshot.podium[2]].filter(Boolean);
    for (const entry of ordered) {
      if (!entry) continue;
      const card = document.createElement('div');
      card.className = `podium-card rank-${entry.rank}`;

      const medal = document.createElement('div');
      medal.className = 'podium-rank';
      medal.textContent = `#${entry.rank}`;

      const avatar = document.createElement('div');
      avatar.className = 'podium-avatar';
      if (entry.avatarUrl) {
        const img = document.createElement('img');
        img.src = entry.avatarUrl;
        img.alt = entry.nickname;
        img.width = 72;
        img.height = 72;
        img.onerror = () => {
          img.remove();
          avatar.textContent = entry.initials;
        };
        avatar.appendChild(img);
      } else {
        avatar.textContent = entry.initials;
      }

      const name = document.createElement('div');
      name.className = 'podium-name';
      name.textContent = entry.isBot ? `[BOT] ${entry.nickname}` : entry.nickname;

      const stats = document.createElement('div');
      stats.className = 'podium-stats';
      stats.textContent = `${(entry.finishTimeMs / 1000).toFixed(2)}s • ${entry.totalDiamonds.toLocaleString('vi-VN')}💎`;

      card.append(medal, avatar, name, stats);
      this.podiumGrid.appendChild(card);
    }
  }

  private syncIntermission(snapshot: RaceSnapshot): void {
    if (snapshot.phase !== 'INTERMISSION') {
      this.intermissionModal.hidden = true;
      return;
    }
    this.intermissionModal.hidden = false;
    if (this.renderedIntermissionMatch === snapshot.matchId) return;
    this.renderedIntermissionMatch = snapshot.matchId;

    this.intermissionList.innerHTML = '';
    const rows =
      snapshot.leaderboardDaily.length > 0
        ? snapshot.leaderboardDaily.slice(0, 6)
        : snapshot.podium.map((p) => ({
            uniqueId: p.uniqueId,
            nickname: p.nickname,
            wins: p.rank === 1 ? 1 : 0,
            totalDiamonds: p.totalDiamonds,
            points: p.rank === 1 ? 100 : p.rank === 2 ? 65 : 45,
          }));

    rows.forEach((row, idx) => {
      const el = document.createElement('div');
      el.className = 'lb-row';
      const left = document.createElement('span');
      left.textContent = `#${idx + 1} ${row.nickname} (@${row.uniqueId})`;
      const right = document.createElement('span');
      right.className = 'lb-score';
      right.textContent = `${row.wins} thắng · ${row.totalDiamonds.toLocaleString('vi-VN')}💎 · ${row.points}đ`;
      el.append(left, right);
      this.intermissionList.appendChild(el);
    });
  }
}

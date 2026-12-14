/**
 * UIController — Broadcast Stage HUD + Streamer Control Dock for MOTO RUSH LIVE.
 * Supports 9:16 TikTok Vertical Mode, 16:9 Widescreen Mode, OBS Clean Overlay Mode (H key),
 * Interactive TikTok Gift Simulator, Auto-Viewer Live Demo, Real TikTok WebSocket Connection,
 * Live Podium Winner Celebration, and Persistent Hall of Fame Leaderboard.
 */

import { DEMO_VIEWERS, TIKTOK_GIFTS } from '../data/gifts.js';

export class UIController {
  constructor({ rootEl, raceEngine, audioEngine, connector, initialOpts = {} }) {
    this.root = rootEl;
    this.engine = raceEngine;
    this.audio = audioEngine;
    this.connector = connector;

    this.layout = initialOpts.layout === 'vertical' ? 'vertical' : 'wide';
    this.obsClean = Boolean(initialOpts.obs);
    this.activeTab = 'sim'; // sim | connect | settings
    this.autoDemo = false;
    this.autoDemoTimer = null;
    this.feedItems = [];
    this.wsInfo = {
      status: 'disconnected',
      message: 'Chế độ Độc lập (Dùng mô phỏng hoặc kết nối TikFinity / Bridge)',
      url: initialOpts.ws || 'ws://localhost:21213',
      channelName: initialOpts.user || '',
    };

    this._mount();
    this._bindGlobalKeys();

    if (initialOpts.ws) {
      this.connector.connect(initialOpts.ws, initialOpts.user || '');
    }
  }

  _mount() {
    this.root.innerHTML = `
      <div id="layout-frame" class="layout-frame layout--${this.layout} ${this.obsClean ? 'obs-clean' : ''}">
        <!-- BROADCAST STAGE (Ready for TikTok LIVE Studio / OBS Capture) -->
        <section class="broadcast-stage" aria-label="Sân khấu Đua Xe Máy Live">
          <header class="stage-topbar">
            <div class="stage-brand">
              <span class="live-pill"><i class="live-dot"></i>LIVE</span>
              <div class="brand-titles">
                <h1>MOTO RUSH LIVE</h1>
                <span id="stage-round-meta" class="mono-meta">VÁN #1 · 🎲 100% RANDOM</span>
              </div>
            </div>

            <div class="stage-metrics">
              <span id="stage-racer-count" class="metric-chip">🏍️ 0 Tay đua</span>
              <span id="stage-gift-count" class="metric-chip metric-chip--gold">🎁 0 Quà</span>
              <button id="btn-sound-toggle" class="icon-pill" type="button" title="Bật/Tắt âm thanh">Âm: Bật</button>
              <button id="btn-layout-toggle" class="icon-pill" type="button" title="Đổi khung 9:16 TikTok / 16:9">
                ${this.layout === 'vertical' ? '16:9' : '9:16'}
              </button>
              <button id="btn-obs-toggle" class="icon-pill" type="button" title="Ẩn/Hiện bảng điều khiển (Phím H)">
                ${this.obsClean ? 'Hiện Bảng' : 'Chế độ OBS'}
              </button>
            </div>
          </header>

          <!-- Live Top 3 Strip & Call-to-Action Banner -->
          <div class="stage-subbar">
            <div id="live-top3" class="live-top3">
              <span class="top-placeholder">🎁 Tặng quà bất kỳ để lên xe xuất phát — Random người thắng!</span>
            </div>
            <div id="live-queue-pill" class="queue-pill hidden"></div>
          </div>

          <!-- 60 FPS Canvas Street-Circuit Track -->
          <div class="track-viewport">
            <canvas id="race-canvas" aria-label="Đường đua xe máy trực tiếp"></canvas>

            <!-- Live Gift Feed Overlay (stays strictly inside upper sky band) -->
            <div id="gift-feed" class="gift-feed" aria-live="polite"></div>

            <!-- Winner Podium Celebration Modal inside Stage -->
            <div id="podium-overlay" class="podium-overlay hidden"></div>
          </div>

          <!-- Bottom Live Commentary Ticker -->
          <footer class="stage-footer">
            <div id="live-commentary" class="live-commentary">
              Tặng quà bất kỳ để lên xe vào vạch xuất phát!
            </div>
            <div id="ws-pill-stage" class="ws-pill ws-pill--disconnected">● Độc lập</div>
          </footer>
        </section>

        <!-- STREAMER CONTROL DOCK (Collapsible for clean OBS Capture) -->
        <aside class="control-dock" aria-label="Bảng điều khiển Streamer">
          <nav class="dock-tabs" role="tablist">
            <button id="tab-sim" class="dock-tab active" data-tab="sim" type="button">🎁 Tặng Quà & Đua</button>
            <button id="tab-connect" class="dock-tab" data-tab="connect" type="button">📡 Nối TikTok Live</button>
            <button id="tab-settings" class="dock-tab" data-tab="settings" type="button">🏆 BXH & Cài Đặt</button>
          </nav>

          <div id="dock-body" class="dock-body"></div>
        </aside>
      </div>
    `;

    this.canvas = document.getElementById('race-canvas');
    this._bindStageControls();
    this._renderDockBody();
  }

  _bindStageControls() {
    document.getElementById('btn-sound-toggle').addEventListener('click', (e) => {
      this.audio.unlock();
      this.audio.setMuted(!this.audio.muted);
      e.currentTarget.textContent = this.audio.muted ? 'Âm: Tắt' : 'Âm: Bật';
    });

    document.getElementById('btn-layout-toggle').addEventListener('click', (e) => {
      this.layout = this.layout === 'vertical' ? 'wide' : 'vertical';
      const frame = document.getElementById('layout-frame');
      frame.classList.toggle('layout--vertical', this.layout === 'vertical');
      frame.classList.toggle('layout--wide', this.layout === 'wide');
      e.currentTarget.textContent = this.layout === 'vertical' ? '16:9' : '9:16';
      window.dispatchEvent(new Event('resize'));
    });

    document.getElementById('btn-obs-toggle').addEventListener('click', () => this.toggleObsClean());

    this.root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this.root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        this._renderDockBody();
      });
    });
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'KeyH') {
        this.toggleObsClean();
      }
    });
  }

  toggleObsClean() {
    this.obsClean = !this.obsClean;
    const frame = document.getElementById('layout-frame');
    frame.classList.toggle('obs-clean', this.obsClean);
    const btn = document.getElementById('btn-obs-toggle');
    if (btn) btn.textContent = this.obsClean ? 'Hiện Bảng' : 'Chế độ OBS';
    window.dispatchEvent(new Event('resize'));
  }

  _renderDockBody() {
    const body = document.getElementById('dock-body');
    if (!body) return;

    if (this.activeTab === 'sim') {
      const s = this.engine.settings;
      body.innerHTML = `
        <div class="dock-section">
          <div class="section-head">
            <h3>Điều Khiển Vòng Đua</h3>
            <span class="phase-tag" id="dock-phase-tag">${this._phaseLabel(this.engine.phase)}</span>
          </div>
          <div class="action-grid">
            <button id="btn-start-race" class="btn-primary" type="button">🏁 BẮT ĐẦU ĐUA NGAY</button>
            <button id="btn-spawn-demo" class="btn-secondary" type="button">➕ Thêm 5 Tay Đua</button>
            <button id="btn-auto-demo" class="btn-secondary ${this.autoDemo ? 'btn-active' : ''}" type="button">
              ${this.autoDemo ? '⏹ Dừng Auto-Viewer' : '🤖 Bật Auto-Viewer LIVE'}
            </button>
            <button id="btn-reset-race" class="btn-ghost" type="button">🔄 Mở Ván Mới</button>
          </div>
        </div>

        <div class="dock-section">
          <div class="section-head">
            <h3>Giả Lập Người Xem Tặng Quà</h3>
            <small>${s.fairnessMode === 'pure_random' ? '100% Random' : 'Quà lớn thêm Nitro'}</small>
          </div>
          <label class="field-row">
            <span>Tên người xem (để trống = random)</span>
            <input id="input-viewer-name" type="text" placeholder="VD: @tuan_biker, Minh Anh..." maxlength="24" />
          </label>
          <div class="gift-grid">
            ${TIKTOK_GIFTS.map(
              (g) => `
              <button class="gift-btn" type="button" data-gift-id="${g.id}" style="--gift-col:${g.color}">
                <span class="gift-emoji">${g.emoji}</span>
                <strong class="gift-name">${g.name}</strong>
                <small class="gift-coins">${g.coins.toLocaleString()} xu · ${g.bikeTier}</small>
              </button>
            `,
            ).join('')}
          </div>
        </div>

        <div class="dock-section">
          <div class="section-head">
            <h3 id="dock-roster-title">Danh Sách Vạch Xuất Phát (${this.engine.racers.length}/${s.maxRacersPerRace})</h3>
          </div>
          <div id="dock-roster" class="dock-roster">
            ${this._renderRosterItems()}
          </div>
        </div>
      `;

      document.getElementById('btn-start-race').addEventListener('click', () => {
        this.audio.unlock();
        this.engine.startRaceNow();
      });
      document.getElementById('btn-spawn-demo').addEventListener('click', () => {
        this.audio.unlock();
        this.engine.spawnDemoGrid(5);
      });
      document.getElementById('btn-auto-demo').addEventListener('click', () => {
        this.audio.unlock();
        this.toggleAutoDemo();
      });
      document.getElementById('btn-reset-race').addEventListener('click', () => {
        this.audio.unlock();
        this.engine.resetToLobby();
      });

      body.querySelectorAll('[data-gift-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.unlock();
          const gift = TIKTOK_GIFTS.find((g) => g.id === btn.dataset.giftId);
          if (!gift) return;
          const rawName = document.getElementById('input-viewer-name')?.value.trim();
          let uniqueId;
          let nickname;
          if (rawName) {
            nickname = rawName.replace(/^@/, '');
            uniqueId = nickname.toLowerCase().replace(/\s+/g, '_');
          } else {
            const demo = DEMO_VIEWERS[Math.floor(Math.random() * DEMO_VIEWERS.length)];
            uniqueId = demo.uniqueId;
            nickname = demo.nickname;
          }
          this.engine.handleGift({
            uniqueId,
            nickname,
            giftName: gift.name,
            emoji: gift.emoji,
            coins: gift.coins,
            repeatCount: 1,
          });
        });
      });
    } else if (this.activeTab === 'connect') {
      const obsUrl = `${window.location.origin}/?obs=1&layout=vertical&ws=${encodeURIComponent(this.wsInfo.url)}`;
      body.innerHTML = `
        <div class="dock-section">
          <div class="section-head">
            <h3>Kết Nối Phòng LIVE TikTok Thật</h3>
            <span class="ws-pill ws-pill--${this.wsInfo.status}">${this.wsInfo.status.toUpperCase()}</span>
          </div>
          <p class="dock-note">${this.wsInfo.message}</p>

          <label class="field-row">
            <span>Tên kênh TikTok (không bắt buộc nếu dùng TikFinity)</span>
            <input id="input-tiktok-user" type="text" value="${this.wsInfo.channelName}" placeholder="@ten_kenh_cua_ban" />
          </label>
          <label class="field-row">
            <span>Địa chỉ WebSocket (TikFinity / Bridge)</span>
            <input id="input-ws-url" type="text" value="${this.wsInfo.url}" placeholder="ws://localhost:21213" />
          </label>

          <div class="action-grid">
            <button id="btn-ws-connect" class="btn-primary" type="button">📡 Kết Nối LIVE</button>
            <button id="btn-ws-disconnect" class="btn-ghost" type="button">Ngắt Kết Nối</button>
          </div>
        </div>

        <div class="dock-section">
          <div class="section-head">
            <h3>Link OBS / TikTok LIVE Studio</h3>
          </div>
          <p class="dock-note">Dán link này vào <strong>Browser Source</strong> (khung 540×960) để hiện đường đua sạch không có bảng điều khiển:</p>
          <div class="copy-box">
            <input id="input-obs-url" type="text" readonly value="${obsUrl}" />
            <button id="btn-copy-obs" class="btn-secondary" type="button">Sao chép</button>
          </div>
        </div>

        <div class="dock-section">
          <div class="section-head">
            <h3>Hướng Dẫn 2 Cách Nhận Quà Thật</h3>
          </div>
          <ol class="guide-list">
            <li><strong>Cách 1 (Không cần code — TikFinity):</strong> Mở app <em>TikFinity</em> → đăng nhập kênh TikTok → bật <em>WebSocket Server (cổng 21213)</em> → bấm <strong>Kết Nối LIVE</strong> ở trên.</li>
            <li><strong>Cách 2 (Dùng Bridge đi kèm repo):</strong> Mở terminal trong thư mục <code>bridge/</code>, chạy <code>npm install</code> rồi <code>TIKTOK_USER=ten_kenh npm start</code> → web tự nhận quà tức thì!</li>
          </ol>
        </div>
      `;

      document.getElementById('btn-ws-connect').addEventListener('click', () => {
        const url = document.getElementById('input-ws-url').value.trim();
        const user = document.getElementById('input-tiktok-user').value.trim();
        this.connector.connect(url, user);
      });
      document.getElementById('btn-ws-disconnect').addEventListener('click', () => {
        this.connector.disconnect();
      });
      document.getElementById('btn-copy-obs').addEventListener('click', async (e) => {
        try {
          await navigator.clipboard.writeText(obsUrl);
          e.currentTarget.textContent = 'Đã chép ✓';
          window.setTimeout(() => {
            if (e.currentTarget) e.currentTarget.textContent = 'Sao chép';
          }, 1600);
        } catch {
          document.getElementById('input-obs-url')?.select();
        }
      });
    } else {
      const s = this.engine.settings;
      const leaders = this.engine.getTopLeaderboard(8);
      body.innerHTML = `
        <div class="dock-section">
          <div class="section-head">
            <h3>Luật Đua & Độ Ngẫu Nhiên</h3>
          </div>
          <div class="mode-toggle-row">
            <button id="mode-pure-random" class="mode-btn ${s.fairnessMode === 'pure_random' ? 'active' : ''}" data-fairness="pure_random" type="button">
              <strong>🎲 100% Random Công Bằng</strong>
              <small>Ai tặng quà cũng có cơ hội thắng ngang nhau</small>
            </button>
            <button id="mode-gift-boost" class="mode-btn ${s.fairnessMode === 'gift_boost' ? 'active' : ''}" data-fairness="gift_boost" type="button">
              <strong>🔥 Quà Lớn Thêm Nitro</strong>
              <small>Vẫn có biến cố random, quà lớn nhỉnh tốc độ nhẹ</small>
            </button>
          </div>

          <label class="field-row">
            <span>Đếm ngược mở cổng: <strong id="lbl-countdown">${s.countdownSeconds}s</strong></span>
            <input id="range-countdown" type="range" min="4" max="30" step="1" value="${s.countdownSeconds}" />
          </label>
          <label class="field-row">
            <span>Thời lượng đường đua: <strong id="lbl-duration">${s.raceDurationSeconds}s</strong></span>
            <input id="range-duration" type="range" min="8" max="24" step="1" value="${s.raceDurationSeconds}" />
          </label>
          <label class="toggle-row">
            <input id="chk-autoloop" type="checkbox" ${s.autoLoop ? 'checked' : ''} />
            <span>Tự động mở ván mới liên tục (treo máy LIVE)</span>
          </label>
        </div>

        <div class="dock-section">
          <div class="section-head">
            <h3>🏆 Bảng Vàng Nhà Vô Địch</h3>
            <button id="btn-clear-lb" class="btn-mini-danger" type="button">Xóa BXH</button>
          </div>
          <div class="leaderboard-list">
            ${
              leaders.length === 0
                ? '<p class="dock-note">Chưa có nhà vô địch nào. Hãy bắt đầu ván đua đầu tiên!</p>'
                : leaders
                    .map(
                      (row, idx) => `
                    <div class="lb-row">
                      <span class="lb-rank">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}</span>
                      <span class="lb-name">@${row.nickname}</span>
                      <span class="lb-stat">${row.wins} thắng · ${row.totalCoins.toLocaleString()} xu</span>
                    </div>
                  `,
                    )
                    .join('')
            }
          </div>
        </div>
      `;

      body.querySelectorAll('[data-fairness]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.updateSettings({ fairnessMode: btn.dataset.fairness });
          this._renderDockBody();
        });
      });
      document.getElementById('range-countdown').addEventListener('input', (e) => {
        const val = Number(e.target.value);
        document.getElementById('lbl-countdown').textContent = `${val}s`;
        this.engine.updateSettings({ countdownSeconds: val });
      });
      document.getElementById('range-duration').addEventListener('input', (e) => {
        const val = Number(e.target.value);
        document.getElementById('lbl-duration').textContent = `${val}s`;
        this.engine.updateSettings({ raceDurationSeconds: val });
      });
      document.getElementById('chk-autoloop').addEventListener('change', (e) => {
        this.engine.updateSettings({ autoLoop: e.target.checked });
      });
      document.getElementById('btn-clear-lb').addEventListener('click', () => {
        this.engine.resetLeaderboard();
        this._renderDockBody();
      });
    }
  }

  _renderRosterItems() {
    if (this.engine.racers.length === 0) {
      return '<p class="dock-note">Chưa có tay đua nào. Bấm một món quà ở trên để vào vạch xuất phát!</p>';
    }
    return this.engine.getRankedRacers()
      .map(
        (r, idx) => `
      <div class="roster-pill">
        <span class="roster-dot" style="background:${r.livery.body}"></span>
        <span class="roster-rank">#${idx + 1}</span>
        <strong class="roster-name">@${r.nickname}</strong>
        <small class="roster-tier">${r.lastGiftEmoji} ${r.giftCoins} xu</small>
      </div>
    `,
      )
      .join('');
  }

  toggleAutoDemo() {
    this.autoDemo = !this.autoDemo;
    if (this.autoDemo) {
      this.engine.simulateRandomGift();
      this.autoDemoTimer = window.setInterval(() => {
        if (this.engine.phase === 'PODIUM') return;
        this.engine.simulateRandomGift();
      }, 1700);
    } else if (this.autoDemoTimer) {
      window.clearInterval(this.autoDemoTimer);
      this.autoDemoTimer = null;
    }
    if (this.activeTab === 'sim') this._renderDockBody();
  }

  pushFeedEvent(ev) {
    this.feedItems.unshift({ ...ev, id: Date.now() + Math.random() });
    if (this.feedItems.length > 2) this.feedItems.pop();
    const el = document.getElementById('gift-feed');
    if (!el) return;
    el.innerHTML = this.feedItems
      .map((item) => `<div class="feed-item" style="--feed-col:${item.color || '#00F0FF'}">${item.text}</div>`)
      .join('');
  }

  updateWsStatus(info) {
    this.wsInfo = { ...this.wsInfo, ...info };
    const pill = document.getElementById('ws-pill-stage');
    if (pill) {
      pill.className = `ws-pill ws-pill--${info.status}`;
      pill.textContent =
        info.status === 'connected'
          ? `● LIVE ${info.channelName ? `@${info.channelName}` : 'WebSocket'}`
          : info.status === 'connecting'
            ? '● Đang nối...'
            : '● Độc lập';
    }
    if (this.activeTab === 'connect') this._renderDockBody();
  }

  syncState() {
    const eng = this.engine;
    const roundMeta = document.getElementById('stage-round-meta');
    if (roundMeta) {
      roundMeta.textContent = `VÁN #${eng.roundNumber} · ${eng.settings.fairnessMode === 'pure_random' ? '🎲 100% RANDOM' : '🔥 QUÀ THÊM NITRO'}`;
    }

    const racerCount = document.getElementById('stage-racer-count');
    if (racerCount) racerCount.textContent = `🏍️ ${eng.racers.length} Tay đua`;

    const giftCount = document.getElementById('stage-gift-count');
    if (giftCount) giftCount.textContent = `🎁 ${eng.totalGiftsReceived} Quà`;

    const qPill = document.getElementById('live-queue-pill');
    if (qPill) {
      qPill.classList.toggle('hidden', eng.nextRaceQueue.length === 0);
      qPill.textContent = `⏳ Chờ ván sau: ${eng.nextRaceQueue.length}`;
    }

    const commentaryEl = document.getElementById('live-commentary');
    if (commentaryEl) commentaryEl.textContent = eng.commentary;

    // Live Top 3 Leaderboard Strip
    const top3El = document.getElementById('live-top3');
    if (top3El) {
      const ranked = eng.getRankedRacers().slice(0, 3);
      if (ranked.length === 0) {
        top3El.innerHTML = '<span class="top-placeholder">🎁 Tặng quà bất kỳ để lên xe xuất phát — Random người thắng!</span>';
      } else {
        const medals = ['🥇', '🥈', '🥉'];
        top3El.innerHTML = ranked
          .map(
            (r, i) => `
          <span class="top3-badge" style="--b-col:${r.livery.body}">
            ${medals[i]} <strong>@${r.nickname}</strong> <small>${Math.round(r.progress * 100)}%</small>
          </span>
        `,
          )
          .join('');
      }
    }

    // Sync Roster, counter title & Start button state inside Sim dock
    const rosterTitle = document.getElementById('dock-roster-title');
    if (rosterTitle) {
      rosterTitle.textContent = `Danh Sách Vạch Xuất Phát (${eng.racers.length}/${eng.settings.maxRacersPerRace})`;
    }
    const rosterEl = document.getElementById('dock-roster');
    if (rosterEl) rosterEl.innerHTML = this._renderRosterItems();
    const phaseTag = document.getElementById('dock-phase-tag');
    if (phaseTag) phaseTag.textContent = this._phaseLabel(eng.phase);

    const startBtn = document.getElementById('btn-start-race');
    if (startBtn) {
      const isRacing = eng.phase === 'RACING';
      startBtn.disabled = isRacing;
      startBtn.textContent = isRacing ? '🏎️ ĐANG ĐUA TRÊN ĐƯỜNG...' : '🏁 BẮT ĐẦU ĐUA NGAY';
    }

    // Winner Podium Overlay
    const podiumEl = document.getElementById('podium-overlay');
    if (podiumEl) {
      if (eng.phase === 'PODIUM' && eng.podium.length > 0) {
        const winner = eng.podium[0];
        const nextSec = Math.ceil(eng.phaseTimer);
        const topList = eng.podium
          .slice(0, 3)
          .map(
            (r, i) => `
          <div class="podium-row">
            <span>${['🥇', '🥈', '🥉'][i]}</span>
            <strong>@${r.nickname}</strong>
            <small>${r.finishTime ? `${r.finishTime.toFixed(2)}s` : `${Math.round(r.progress * 100)}%`}</small>
          </div>
        `,
          )
          .join('');

        podiumEl.classList.remove('hidden');
        podiumEl.innerHTML = `
          <div class="podium-card">
            <div class="podium-crown">🏆 NHÀ VÔ ĐỊCH VÁN #${eng.roundNumber}</div>
            <div class="winner-avatar" style="background:${winner.livery.body}">${winner.initials}</div>
            <h2 id="winner-name" class="winner-name">@${winner.nickname}</h2>
            <p class="winner-sub">Xe #${winner.bikeNumber} · ${winner.bikeTier} · Về đích ${winner.finishTime.toFixed(2)}s</p>
            <div class="podium-list">${topList}</div>
            <div class="podium-actions">
              <button id="btn-podium-next" class="btn-primary" type="button">
                ${eng.settings.autoLoop ? `🏁 Ván mới sau ${nextSec}s (Hoặc bấm ngay)` : '🏁 MỞ VÁN MỚI NGAY'}
              </button>
            </div>
          </div>
        `;
        document.getElementById('btn-podium-next')?.addEventListener('click', () => {
          this.audio.unlock();
          this.engine.resetToLobby();
        });
      } else {
        podiumEl.classList.add('hidden');
      }
    }
  }

  _phaseLabel(phase) {
    if (phase === 'LOBBY') return 'ĐANG CHỜ QUÀ';
    if (phase === 'COUNTDOWN') return `ĐẾM NGƯỢC ${Math.ceil(this.engine.phaseTimer)}s`;
    if (phase === 'RACING') return 'ĐANG ĐUA';
    return 'VINH DANH';
  }
}

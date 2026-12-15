import './styles.css';
import type { GiftConfig, LeaderboardEntry, ThemeId } from '@race/shared';

interface AdminStateResponse {
  ok: boolean;
  paused: boolean;
  theme: ThemeId;
  source: {
    kind: 'simulator' | 'tiktok';
    tiktokUsername: string;
    status: string;
    detail: string;
  };
  config: GiftConfig;
  bans: Array<{ uniqueId: string; reason: string; createdAt: number }>;
  diagnostics: {
    totalGiftsProcessed: number;
    droppedQueueEvents: number;
    dedupCacheSize: number;
    activeCars: number;
    queueLength: number;
  };
  snapshotSummary: {
    matchId: number;
    phase: string;
    phaseRemainingMs: number;
    cars: number;
    queue: number;
    matchDiamonds: number;
  };
  leaderboardDaily: LeaderboardEntry[];
  leaderboardWeekly: LeaderboardEntry[];
}

const TOKEN_KEY = 'race_admin_token';

const QUICK_GIFTS: ReadonlyArray<{ label: string; giftName: string; diamonds: number }> = [
  { label: 'Rose (1💎 → Nitro)', giftName: 'Rose', diamonds: 1 },
  { label: 'Tim Tay (15💎 → Turbo)', giftName: 'Finger Heart', diamonds: 15 },
  { label: 'Donut (55💎 → Khiên)', giftName: 'Doughnut', diamonds: 55 },
  { label: 'Corgi (299💎 → Tên lửa)', giftName: 'Corgi', diamonds: 299 },
  { label: 'Galaxy (1000💎 → Dầu+Mega)', giftName: 'Galaxy', diamonds: 1000 },
  { label: 'Cá Voi (2150💎 → Sét)', giftName: 'Whale Diving', diamonds: 2150 },
  { label: 'Sư Tử (5000💎 → Siêu xe vàng)', giftName: 'Lion', diamonds: 5000 },
];

class AdminApp {
  private readonly root: HTMLElement;
  private token: string = sessionStorage.getItem(TOKEN_KEY) ?? '';
  private state: AdminStateResponse | null = null;
  private pollTimer: number | null = null;
  private toastTimer: number | null = null;
  private configDirty = false;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  async init(): Promise<void> {
    if (!this.token) {
      this.renderAuth();
      return;
    }
    const ok = await this.fetchState();
    if (!ok) {
      this.renderAuth('Token không hợp lệ hoặc máy chủ chưa khởi chạy.');
      return;
    }
    this.renderDashboard();
    this.startPolling();
  }

  private async api<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': this.token,
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`${res.status}: ${txt}`);
    }
    return (await res.json()) as T;
  }

  private async fetchState(): Promise<boolean> {
    try {
      this.state = await this.api<AdminStateResponse>('/api/admin/state');
      return true;
    } catch {
      return false;
    }
  }

  private startPolling(): void {
    if (this.pollTimer !== null) window.clearInterval(this.pollTimer);
    this.pollTimer = window.setInterval(() => {
      void this.fetchState().then((ok) => {
        if (ok) this.patchLiveMetrics();
      });
    }, 1500);
  }

  private showToast(message: string, isErr = false): void {
    let el = document.getElementById('admin-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'admin-toast';
      document.body.appendChild(el);
    }
    el.className = `toast${isErr ? ' err' : ''}`;
    el.textContent = message;
    el.hidden = false;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (el) el.hidden = true;
    }, 3200);
  }

  private renderAuth(errMsg = ''): void {
    this.root.innerHTML = `
      <div class="wrap">
        <div class="card auth-box">
          <h2>TikTok Live Gift Race — Quản Trị (/admin)</h2>
          <p class="muted">Nhập <code>ADMIN_TOKEN</code> (trong file <code>.env</code>) để mở bảng điều khiển trận đua, mốc quà và danh sách chặn.</p>
          <form id="auth-form">
            <div class="field-row">
              <input id="token-input" type="password" placeholder="Nhập ADMIN_TOKEN..." required autocomplete="current-password" />
            </div>
            <button type="submit" class="primary" style="width:100%">Đăng nhập Quản trị</button>
          </form>
          ${errMsg ? `<p style="color:#fda4af;margin-top:12px;font-weight:700">${this.esc(errMsg)}</p>` : ''}
        </div>
      </div>
    `;

    const form = document.getElementById('auth-form') as HTMLFormElement;
    const input = document.getElementById('token-input') as HTMLInputElement;
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      this.token = input.value.trim();
      const ok = await this.fetchState();
      if (!ok) {
        this.renderAuth('Token sai hoặc không kết nối được máy chủ API (/api/admin/state).');
        return;
      }
      sessionStorage.setItem(TOKEN_KEY, this.token);
      this.renderDashboard();
      this.startPolling();
    });
  }

  private renderDashboard(): void {
    const s = this.state;
    if (!s) return;

    this.root.innerHTML = `
      <div class="wrap">
        <header class="topbar">
          <div class="brand">
            <h1>TikTok Live Gift Race — Admin</h1>
            <span id="source-badge" class="badge ok">${this.esc(s.source.kind.toUpperCase())} · ${this.esc(s.source.status)}</span>
          </div>
          <div class="btn-row">
            <a class="link-btn" href="/overlay/" target="_blank" rel="noopener">Mở Overlay 9:16</a>
            <a class="link-btn" href="/overlay/?layout=landscape" target="_blank" rel="noopener">Overlay 16:9</a>
            <a class="link-btn" href="/overlay/?bg=green" target="_blank" rel="noopener">Overlay Phông Xanh</a>
            <a class="link-btn" href="/api/og/winner.png" target="_blank" rel="noopener">Ảnh Quán Quân OG</a>
            <button id="btn-logout" class="danger">Đăng xuất</button>
          </div>
        </header>

        <section class="stats-row">
          <div class="stat"><div class="stat-label">Trận hiện tại</div><div class="stat-value" id="st-match">#${s.snapshotSummary.matchId}</div></div>
          <div class="stat"><div class="stat-label">Trạng thái</div><div class="stat-value" id="st-phase">${this.esc(s.snapshotSummary.phase)}</div></div>
          <div class="stat"><div class="stat-label">Tay đua / Hàng chờ</div><div class="stat-value" id="st-cars">${s.snapshotSummary.cars} / ${s.snapshotSummary.queue}</div></div>
          <div class="stat"><div class="stat-label">Kim cương trận</div><div class="stat-value" id="st-diamonds">${s.snapshotSummary.matchDiamonds.toLocaleString('vi-VN')} 💎</div></div>
          <div class="stat"><div class="stat-label">Quà đã xử lý / Rớt</div><div class="stat-value" id="st-diag">${s.diagnostics.totalGiftsProcessed} / ${s.diagnostics.droppedQueueEvents}</div></div>
        </section>

        <div class="grid">
          <section class="card">
            <h2>Điều Khiển Trận Đua &amp; Chủ Đề</h2>
            <div class="btn-row" style="margin-bottom:14px">
              <button class="primary" data-ctrl="start">▶ Bắt đầu ngay</button>
              <button id="btn-pause" data-ctrl="${s.paused ? 'resume' : 'pause'}">${s.paused ? '▶ Tiếp tục' : '⏸ Tạm dừng'}</button>
              <button class="danger" data-ctrl="reset">↺ Reset Phòng chờ</button>
            </div>
            <p class="muted" style="margin:0 0 8px">Đổi theme trường đua trực tiếp:</p>
            <div class="btn-row" id="theme-buttons">
              <button data-theme="neon" class="${s.theme === 'neon' ? 'active-theme' : ''}">🌃 Thành phố Neon</button>
              <button data-theme="desert" class="${s.theme === 'desert' ? 'active-theme' : ''}">🏜 Sa mạc</button>
              <button data-theme="snow" class="${s.theme === 'snow' ? 'active-theme' : ''}">❄ Tuyết Bắc Cực</button>
            </div>

            <hr style="border:none;border-top:1px solid var(--border);margin:18px 0" />
            <p class="muted" style="margin:0 0 8px">Chuyển nguồn quà (Adapter GiftSource):</p>
            <div class="field-row">
              <select id="src-kind">
                <option value="simulator" ${s.source.kind === 'simulator' ? 'selected' : ''}>SimulatorSource (Giả lập)</option>
                <option value="tiktok" ${s.source.kind === 'tiktok' ? 'selected' : ''}>TikTokLiveConnectorSource (Live thật)</option>
              </select>
              <input id="src-user" type="text" placeholder="@tiktok_username" value="${this.esc(s.source.tiktokUsername)}" />
            </div>
            <button id="btn-switch-source" class="gold">Áp dụng nguồn quà</button>
            <p class="muted" id="source-detail" style="margin-top:8px">${this.esc(s.source.detail)}</p>
          </section>

          <section class="card">
            <h2>Gửi Quà Giả Lập &amp; Test Tải</h2>
            <div class="field-row">
              <input id="sim-user" type="text" value="minh_biker99" placeholder="uniqueId người tặng" />
              <input id="sim-nick" type="text" value="Minh Biker 99" placeholder="Tên hiển thị" />
            </div>
            <div class="btn-row" id="quick-gift-btns" style="margin-bottom:14px">
              ${QUICK_GIFTS.map(
                (g, i) =>
                  `<button data-gift-idx="${i}">${this.esc(g.label)}</button>`,
              ).join('')}
            </div>
            <button id="btn-burst" class="danger" style="width:100%">⚡ Bắn Burst 200 quà / giây (Load Test)</button>
          </section>

          <section class="card">
            <h2>Chặn Người Dùng (Moderation)</h2>
            <form id="ban-form">
              <div class="field-row">
                <input id="ban-uid" type="text" placeholder="@uniqueId cần chặn" required />
                <input id="ban-reason" type="text" placeholder="Lý do (tuỳ chọn)" />
              </div>
              <button type="submit" class="danger">Chặn người dùng</button>
            </form>
            <table class="table" style="margin-top:14px">
              <thead><tr><th>@uniqueId</th><th>Lý do</th><th></th></tr></thead>
              <tbody id="ban-tbody"></tbody>
            </table>
          </section>

          <section class="card">
            <h2>Bảng Xếp Hạng Hôm Nay</h2>
            <table class="table">
              <thead><tr><th>#</th><th>Tay đua</th><th>Thắng</th><th>💎</th><th>Điểm</th></tr></thead>
              <tbody id="lb-tbody"></tbody>
            </table>
          </section>

          <section class="card span-2">
            <h2>Cấu Hình Mốc Quà &amp; Luật Đua (Hot-Reload config/gifts.json)</h2>
            <div class="checkbox-row">
              <label><input type="checkbox" id="chk-bots" ${s.config.raceRules.fillBots ? 'checked' : ''} /> Tự điền BOT nếu thiếu người (gắn nhãn BOT)</label>
              <label><input type="checkbox" id="chk-likes" ${s.config.engagementHooks.enableLikes ? 'checked' : ''} /> Bật mốc thả tim (mưa xu + Nitro Mini)</label>
              <label><input type="checkbox" id="chk-follow" ${s.config.engagementHooks.enableFollowBuff ? 'checked' : ''} /> Buff nhẹ khi Follow</label>
              <label><input type="checkbox" id="chk-share" ${s.config.engagementHooks.enableShareBuff ? 'checked' : ''} /> Buff nhẹ khi Share</label>
            </div>
            <textarea id="cfg-json" class="code" spellcheck="false">${this.esc(JSON.stringify(s.config, null, 2))}</textarea>
            <div class="btn-row" style="margin-top:12px">
              <button id="btn-save-cfg" class="primary">Lưu &amp; Hot-Reload (Không cần restart)</button>
              <button id="btn-reload-cfg">Tải lại JSON hiện hành</button>
            </div>
          </section>
        </div>
      </div>
    `;

    this.bindEvents();
    this.renderBansAndLeaderboard();
  }

  private bindEvents(): void {
    document.getElementById('btn-logout')?.addEventListener('click', () => {
      sessionStorage.removeItem(TOKEN_KEY);
      this.token = '';
      if (this.pollTimer !== null) window.clearInterval(this.pollTimer);
      this.renderAuth();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-ctrl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset['ctrl'];
        if (!action) return;
        try {
          await this.api('/api/admin/control', {
            method: 'POST',
            body: JSON.stringify({ action }),
          });
          await this.fetchState();
          this.patchLiveMetrics();
          this.showToast(`Đã thực thi lệnh: ${action}`);
        } catch (err) {
          this.showToast(String(err), true);
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const theme = btn.dataset['theme'];
        if (!theme) return;
        try {
          await this.api('/api/admin/theme', {
            method: 'POST',
            body: JSON.stringify({ theme }),
          });
          this.root.querySelectorAll('[data-theme]').forEach((b) => b.classList.remove('active-theme'));
          btn.classList.add('active-theme');
          this.showToast(`Đã đổi theme sang ${theme}`);
        } catch (err) {
          this.showToast(String(err), true);
        }
      });
    });

    document.getElementById('btn-switch-source')?.addEventListener('click', async () => {
      const kind = (document.getElementById('src-kind') as HTMLSelectElement).value;
      const tiktokUsername = (document.getElementById('src-user') as HTMLInputElement).value.trim();
      try {
        await this.api('/api/admin/control', {
          method: 'POST',
          body: JSON.stringify({ action: 'switch_source', source: kind, tiktokUsername }),
        });
        await this.fetchState();
        this.patchLiveMetrics();
        this.showToast(`Đã chuyển nguồn quà sang ${kind}`);
      } catch (err) {
        this.showToast(String(err), true);
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-gift-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset['giftIdx']);
        const g = QUICK_GIFTS[idx];
        if (!g) return;
        const uniqueId = (document.getElementById('sim-user') as HTMLInputElement).value.trim() || 'vip_fan';
        const nickname = (document.getElementById('sim-nick') as HTMLInputElement).value.trim() || uniqueId;
        try {
          await this.api('/api/admin/simulate-gift', {
            method: 'POST',
            body: JSON.stringify({
              uniqueId,
              nickname,
              giftName: g.giftName,
              diamondCount: g.diamonds,
              repeatCount: 1,
            }),
          });
          this.showToast(`Đã gửi ${g.giftName} (${g.diamonds}💎) cho @${uniqueId}`);
        } catch (err) {
          this.showToast(String(err), true);
        }
      });
    });

    document.getElementById('btn-burst')?.addEventListener('click', async () => {
      try {
        await this.api('/api/admin/simulate-gift', {
          method: 'POST',
          body: JSON.stringify({ burst: true, burstCount: 200 }),
        });
        this.showToast('Đã kích hoạt burst 200 quà/giây!');
      } catch (err) {
        this.showToast(String(err), true);
      }
    });

    document.getElementById('ban-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const uidEl = document.getElementById('ban-uid') as HTMLInputElement;
      const reasonEl = document.getElementById('ban-reason') as HTMLInputElement;
      try {
        await this.api('/api/admin/ban', {
          method: 'POST',
          body: JSON.stringify({ uniqueId: uidEl.value.trim(), reason: reasonEl.value.trim() }),
        });
        uidEl.value = '';
        reasonEl.value = '';
        await this.fetchState();
        this.renderBansAndLeaderboard();
        this.showToast('Đã chặn người dùng thành công');
      } catch (err) {
        this.showToast(String(err), true);
      }
    });

    const cfgTextarea = document.getElementById('cfg-json') as HTMLTextAreaElement;
    cfgTextarea?.addEventListener('input', () => {
      this.configDirty = true;
    });

    const syncCheckboxesToJson = (): void => {
      try {
        const parsed = JSON.parse(cfgTextarea.value) as GiftConfig;
        parsed.raceRules.fillBots = (document.getElementById('chk-bots') as HTMLInputElement).checked;
        parsed.engagementHooks.enableLikes = (document.getElementById('chk-likes') as HTMLInputElement).checked;
        parsed.engagementHooks.enableFollowBuff = (document.getElementById('chk-follow') as HTMLInputElement).checked;
        parsed.engagementHooks.enableShareBuff = (document.getElementById('chk-share') as HTMLInputElement).checked;
        cfgTextarea.value = JSON.stringify(parsed, null, 2);
        this.configDirty = true;
      } catch {
        this.showToast('JSON cấu hình hiện đang sai cú pháp', true);
      }
    };

    ['chk-bots', 'chk-likes', 'chk-follow', 'chk-share'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', syncCheckboxesToJson);
    });

    document.getElementById('btn-save-cfg')?.addEventListener('click', async () => {
      try {
        const parsed = JSON.parse(cfgTextarea.value) as unknown;
        const res = await this.api<{ ok: boolean; config: GiftConfig }>('/api/admin/config', {
          method: 'PUT',
          body: JSON.stringify(parsed),
        });
        cfgTextarea.value = JSON.stringify(res.config, null, 2);
        this.configDirty = false;
        this.showToast('Đã lưu & hot-reload config/gifts.json!');
      } catch (err) {
        this.showToast(`Lỗi lưu cấu hình: ${String(err)}`, true);
      }
    });

    document.getElementById('btn-reload-cfg')?.addEventListener('click', async () => {
      await this.fetchState();
      if (this.state) {
        cfgTextarea.value = JSON.stringify(this.state.config, null, 2);
        this.configDirty = false;
        this.showToast('Đã tải lại cấu hình hiện hành');
      }
    });
  }

  private patchLiveMetrics(): void {
    const s = this.state;
    if (!s) return;
    const set = (id: string, text: string): void => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('st-match', `#${s.snapshotSummary.matchId}`);
    set('st-phase', s.paused ? `${s.snapshotSummary.phase} (TẠM DỪNG)` : s.snapshotSummary.phase);
    set('st-cars', `${s.snapshotSummary.cars} / ${s.snapshotSummary.queue}`);
    set('st-diamonds', `${s.snapshotSummary.matchDiamonds.toLocaleString('vi-VN')} 💎`);
    set('st-diag', `${s.diagnostics.totalGiftsProcessed} / ${s.diagnostics.droppedQueueEvents}`);
    set('source-badge', `${s.source.kind.toUpperCase()} · ${s.source.status}`);
    set('source-detail', s.source.detail);

    const pauseBtn = document.getElementById('btn-pause') as HTMLButtonElement | null;
    if (pauseBtn) {
      pauseBtn.dataset['ctrl'] = s.paused ? 'resume' : 'pause';
      pauseBtn.textContent = s.paused ? '▶ Tiếp tục' : '⏸ Tạm dừng';
    }

    if (!this.configDirty) {
      const cfgTextarea = document.getElementById('cfg-json') as HTMLTextAreaElement | null;
      if (cfgTextarea && document.activeElement !== cfgTextarea) {
        cfgTextarea.value = JSON.stringify(s.config, null, 2);
      }
    }

    this.renderBansAndLeaderboard();
  }

  private renderBansAndLeaderboard(): void {
    const s = this.state;
    if (!s) return;

    const banTbody = document.getElementById('ban-tbody');
    if (banTbody) {
      banTbody.innerHTML =
        s.bans.length === 0
          ? '<tr><td colspan="3" class="muted">Chưa có tài khoản bị chặn.</td></tr>'
          : s.bans
              .map(
                (b) => `
              <tr>
                <td>@${this.esc(b.uniqueId)}</td>
                <td>${this.esc(b.reason)}</td>
                <td><button data-unban="${this.esc(b.uniqueId)}">Gỡ chặn</button></td>
              </tr>`,
              )
              .join('');

      banTbody.querySelectorAll<HTMLButtonElement>('[data-unban]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset['unban'];
          if (!uid) return;
          await this.api(`/api/admin/ban/${encodeURIComponent(uid)}`, { method: 'DELETE' });
          await this.fetchState();
          this.renderBansAndLeaderboard();
          this.showToast(`Đã gỡ chặn @${uid}`);
        });
      });
    }

    const lbTbody = document.getElementById('lb-tbody');
    if (lbTbody) {
      lbTbody.innerHTML =
        s.leaderboardDaily.length === 0
          ? '<tr><td colspan="5" class="muted">Chưa có trận đấu hoàn tất hôm nay.</td></tr>'
          : s.leaderboardDaily
              .map(
                (row, i) => `
              <tr>
                <td>#${i + 1}</td>
                <td>${this.esc(row.nickname)} <span class="muted">@${this.esc(row.uniqueId)}</span></td>
                <td>${row.wins}</td>
                <td>${row.totalDiamonds.toLocaleString('vi-VN')}</td>
                <td>${row.points}</td>
              </tr>`,
              )
              .join('');
    }
  }

  private esc(s: string): string {
    return s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  void new AdminApp(appRoot).init();
}

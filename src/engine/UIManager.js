/**
 * UIManager — Military Sci-Fi Tactical Interface, Interactive Menu Screens & Real-Time Combat HUD.
 * Every button across all 10 Main Menu sections, In-Game HUD, Pause, Cinematics, Dialogue,
 * and Mission Debrief is wired to live game state with zero decorative dead controls.
 */

import { CHAPTERS, ZONES, ALL_MISSIONS } from '../data/chapters.js';
import { CHARACTERS, CHARACTER_MAP } from '../data/characters.js';
import { WEAPONS, WEAPON_CATEGORIES, WEAPON_MAP, RARITY_META, getEffectiveWeaponStats, getWeaponUpgradeCost } from '../data/weapons.js';
import { ITEMS, ITEM_MAP, CRAFTING_RECIPES } from '../data/items.js';
import { SKILL_BRANCHES, SKILL_NODE_MAP } from '../data/skills.js';
import { ENEMIES } from '../data/enemies.js';
import { BOSSES } from '../data/bosses.js';
import { CODEX_ENTRIES, ACHIEVEMENTS } from '../data/codex.js';

export class UIManager {
  constructor(engine) {
    this.engine = engine;
    this.menuRoot = document.getElementById('menu-root');
    this.hudRoot = document.getElementById('hud-root');
    this.overlayRoot = document.getElementById('overlay-root');
    this.toastRoot = document.getElementById('toast-root');

    this.activeScreen = 'home';
    this.arsenalFilter = 'all';
    this.selectedCharId = this.engine.saveManager.data.activeCharacterId;
    this.inventoryTab = 'bag'; // bag | craft | shop
    this.codexTab = 'lore'; // lore | enemies | bosses | achievements
    this.freePlayUnlocked = false; // Campaign sandbox unlock toggle

    this._hudMounted = false;
    this._radarCtx = null;
    this._hitTimer = null;
    this._streakTimer = null;
  }

  get save() {
    return this.engine.saveManager.data;
  }

  onStateChange(state) {
    const inGame = state === 'PLAYING' || state === 'PAUSED' || state === 'INVENTORY';
    this.menuRoot.classList.toggle('hidden', state !== 'MENU');
    this.hudRoot.classList.toggle('hidden', !inGame);

    if (inGame && !this._hudMounted) {
      this._mountHud();
    }
    if (inGame) {
      this.updateHud();
    }
  }

  clearOverlay() {
    this.overlayRoot.innerHTML = '';
  }

  toast(message, variant = 'info') {
    if (!this.toastRoot) return;
    const el = document.createElement('div');
    el.className = `toast toast--${variant}`;
    el.textContent = message;
    this.toastRoot.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('fade-out');
      window.setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  showToastMessage(msg, variant = 'accent') {
    this.toast(msg, variant);
  }

  // =========================================================================
  // MAIN MENU & ALL 10 SCREENS
  // =========================================================================

  renderMainMenu(screen = 'home') {
    this.activeScreen = screen;
    const s = this.save;
    const activeChar = this.engine.characterSystem.getActiveCharacter();
    const canContinue = s.hasStarted || Boolean(s.checkpoint) || s.completedMissions.length > 0;
    const nextMission = ALL_MISSIONS.find((m) => m.order === s.unlockedMissionIndex) || ALL_MISSIONS[0];

    if (screen === 'home') {
      this.menuRoot.innerHTML = `
        <div class="menu-shell menu-shell--home">
          <header class="menu-topbar">
            <div class="brand-badge">
              <span class="brand-dot"></span>
              <span>BLACK ZERO // TACTICAL OS v2.147</span>
            </div>
            <div class="profile-strip">
              <span class="chip chip--accent">ĐẶC NHIỆM: ${activeChar.name}</span>
              <span class="chip">LV.${s.level} (${s.xp}/${this.engine.saveManager.getXpForNextLevel()} XP)</span>
              <span class="chip chip--gold">${s.credits.toLocaleString()} CR</span>
              <span class="chip chip--cyan">${s.skillPoints} ĐIỂM KỸ NĂNG</span>
            </div>
          </header>

          <main class="home-grid">
            <section class="home-hero">
              <p class="eyebrow">NĂM 2147 · DỰ ÁN ETERNITY · HỒ SƠ MẬT #00</p>
              <h1 class="game-title">
                PROJECT APOCALYPSE
                <span>LAST HUMAN</span>
              </h1>
              <p class="hero-lead">
                AI trung tâm <strong>NEMESIS</strong> đã thức tỉnh và tuyên bố nhân loại là lỗi hệ thống.
                Nhập vai <strong>Kai Ryder</strong>, dẫn dắt 12 đặc nhiệm qua 10 chương chiến dịch, 14 khu vực
                và 25 vũ khí tối tân để vén màn bí mật thật sự của Dự án ETERNITY.
              </p>

              <nav class="primary-nav" aria-label="Menu chính">
                <button id="btn-new-game" class="menu-btn menu-btn--primary" data-action="new-game">
                  <span class="btn-tag">01</span>
                  <span class="btn-label">NEW GAME</span>
                  <span class="btn-sub">Khởi động Chương I: Bệnh Viện Bỏ Hoang</span>
                </button>
                <button id="btn-continue" class="menu-btn ${canContinue ? 'menu-btn--accent' : ''}" data-action="continue">
                  <span class="btn-tag">02</span>
                  <span class="btn-label">CONTINUE</span>
                  <span class="btn-sub">${s.checkpoint ? `Tiếp tục Checkpoint (${s.checkpoint.missionId.toUpperCase()})` : `Nhiệm vụ tiếp: ${nextMission.title}`}</span>
                </button>
                <div class="secondary-nav-grid">
                  <button id="btn-campaign" class="menu-tile" data-nav="campaign"><strong>CAMPAIGN</strong><small>10 Chương · 20 Nhiệm Vụ</small></button>
                  <button id="btn-character" class="menu-tile" data-nav="character"><strong>CHARACTER</strong><small>${s.unlockedCharacters.length}/12 Đặc Nhiệm</small></button>
                  <button id="btn-arsenal" class="menu-tile" data-nav="arsenal"><strong>ARSENAL</strong><small>${s.unlockedWeapons.length}/25 Vũ Khí</small></button>
                  <button id="btn-inventory" class="menu-tile" data-nav="inventory"><strong>INVENTORY</strong><small>Trang Bị · Chế Tạo · Kho</small></button>
                  <button id="btn-upgrade" class="menu-tile" data-nav="upgrade"><strong>UPGRADE</strong><small>Cây Kỹ Năng (${s.skillPoints} SP)</small></button>
                  <button id="btn-codex" class="menu-tile" data-nav="codex"><strong>CODEX</strong><small>Cốt Truyện · Quái · Boss</small></button>
                  <button id="btn-settings" class="menu-tile" data-nav="settings"><strong>SETTINGS</strong><small>${s.settings.preset} · ${s.settings.fov}° FOV</small></button>
                  <button id="btn-credits" class="menu-tile" data-nav="credits"><strong>CREDITS</strong><small>Đội Ngũ & Engine</small></button>
                </div>
              </nav>
            </section>

            <aside class="home-intel-panel">
              <div class="intel-card">
                <div class="intel-header">
                  <span>TÍN HIỆU VÔ TUYẾN // 03:14</span>
                  <span class="pulse-dot"></span>
                </div>
                <blockquote>
                  “Đừng tin những gì anh nhìn thấy. Dự án ETERNITY chưa bao giờ thất bại. Nó đã hoàn thành.”
                </blockquote>
                <div class="intel-stats">
                  <div><span>CHƯƠNG HOÀN THÀNH</span><strong>${s.completedChapters.length} / 10</strong></div>
                  <div><span>MỤC TIÊU HẠ GỤC</span><strong>${s.stats.kills}</strong></div>
                  <div><span>BOSS ĐÃ TIÊU DIỆT</span><strong>${s.stats.bossKills} / 10</strong></div>
                  <div><span>CHẾ ĐỘ ĐỒ HỌA</span><strong>${s.settings.preset}</strong></div>
                </div>
              </div>

              <div class="intel-card">
                <div class="intel-header"><span>TRANG BỊ XUẤT KÍCH HIỆN TẠI</span></div>
                <div class="loadout-preview">
                  ${s.loadout
                    .map((wid, idx) => {
                      const w = WEAPON_MAP[wid];
                      const lvl = this.engine.inventory.getWeaponLevel(wid);
                      return `<div class="loadout-row"><span class="slot-num">[${idx + 1}]</span><span>${w.name}</span><small>LV.${lvl}</small></div>`;
                    })
                    .join('')}
                </div>
                <div class="controls-mini">
                  <span>WASD Di chuyển</span><span>Shift Chạy</span><span>Ctrl Ngồi</span><span>Space Nhảy</span>
                  <span>LMB Bắn</span><span>RMB Ngắm</span><span>R Nạp</span><span>E Tương tác</span>
                  <span>Q Kỹ năng</span><span>G Lựu đạn</span><span>Tab Túi</span><span>Esc Dừng</span>
                </div>
              </div>
            </aside>
          </main>
        </div>
      `;

      this.menuRoot.querySelector('[data-action="new-game"]').addEventListener('click', () => {
        this.engine.audio.unlock();
        this.engine.audio.playUiClick(740);
        this.engine.missionManager.startMission('m1_1', { skipIntro: false });
      });

      this.menuRoot.querySelector('[data-action="continue"]').addEventListener('click', () => {
        this.engine.audio.unlock();
        this.engine.audio.playUiClick(740);
        const resumeId = s.checkpoint?.missionId || nextMission.id;
        this.engine.missionManager.startMission(resumeId, { skipIntro: Boolean(s.checkpoint) });
      });

      this.menuRoot.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.audio.unlock();
          this.engine.audio.playUiClick(620);
          this.renderMainMenu(btn.dataset.nav);
        });
      });
      return;
    }

    // Sub-screen wrapper with consistent back bar & live resources
    let bodyHtml = '';
    let title = '';
    if (screen === 'campaign') {
      title = 'CHIẾN DỊCH — 10 CHƯƠNG · 20 NHIỆM VỤ · 14 KHU VỰC';
      bodyHtml = this._renderCampaignBody();
    } else if (screen === 'character') {
      title = 'ĐỘI HÌNH ĐẶC NHIỆM — 12 NHÂN VẬT';
      bodyHtml = this._renderCharacterBody();
    } else if (screen === 'arsenal') {
      title = 'KHO VŨ KHÍ — 25 KHẨU SÚNG & NÂNG CẤP';
      bodyHtml = this._renderArsenalBody();
    } else if (screen === 'inventory') {
      title = 'TÚI ĐỒ · TRANG BỊ · CHẾ TẠO · CHỢ ĐEN';
      bodyHtml = this._renderInventoryBody();
    } else if (screen === 'upgrade') {
      title = 'CÂY KỸ NĂNG — 4 NHÁNH NÂNG CẤP';
      bodyHtml = this._renderUpgradeBody();
    } else if (screen === 'codex') {
      title = 'CODEX — HỒ SƠ MẬT, QUÁI VẬT, BOSS & THÀNH TÍCH';
      bodyHtml = this._renderCodexBody();
    } else if (screen === 'settings') {
      title = 'THIẾT LẬP ĐỒ HỌA, ÂM THANH & ĐIỀU KHIỂN';
      bodyHtml = this._renderSettingsBody();
    } else if (screen === 'credits') {
      title = 'CREDITS & KIẾN TRÚC ENGINE';
      bodyHtml = this._renderCreditsBody();
    }

    this.menuRoot.innerHTML = `
      <div class="menu-shell menu-shell--sub">
        <header class="sub-header">
          <button id="btn-back-home" class="btn-outline" data-back="home">← QUAY LẠI MENU</button>
          <h2>${title}</h2>
          <div class="profile-strip">
            <span class="chip">LV.${s.level}</span>
            <span class="chip chip--gold">${s.credits.toLocaleString()} CR</span>
            <span class="chip chip--cyan">${s.skillPoints} SP</span>
            <span class="chip">◆ ${this.engine.inventory.getItemCount('rare_crystal')}</span>
          </div>
        </header>
        <div class="sub-content">${bodyHtml}</div>
      </div>
    `;

    this.menuRoot.querySelector('[data-back="home"]').addEventListener('click', () => {
      this.engine.audio.playUiClick(520);
      this.renderMainMenu('home');
    });

    this._bindSubScreenEvents(screen);
  }

  _renderCampaignBody() {
    const s = this.save;
    const zoneListHtml = Object.values(ZONES)
      .map(
        (z) => `<span class="zone-pill"><strong>${String(z.index).padStart(2, '0')}</strong> ${z.name}</span>`,
      )
      .join('');

    const chaptersHtml = CHAPTERS.map((ch) => {
      const done = s.completedChapters.includes(ch.id);
      const missionsHtml = ch.missions
        .map((m) => {
          const unlocked = this.freePlayUnlocked || m.order <= s.unlockedMissionIndex;
          const completed = s.completedMissions.includes(m.id);
          const zone = ZONES[m.zoneId];
          return `
            <div class="mission-row ${unlocked ? '' : 'locked'}">
              <div class="mission-info">
                <div class="mission-title-line">
                  <span class="mono-pill">M${String(m.order).padStart(2, '0')}</span>
                  <strong>${m.title}</strong>
                  ${m.flagship ? '<span class="badge badge--cyan">CỐT LÕI CHƯƠNG 1-3</span>' : ''}
                  ${m.bossId ? '<span class="badge badge--danger">BOSS</span>' : ''}
                  ${completed ? '<span class="badge badge--ok">ĐÃ HOÀN THÀNH</span>' : ''}
                </div>
                <p class="muted">${zone.name} · ${m.mainObjective}</p>
                <p class="side-hint">Nhiệm vụ phụ: ${m.sideQuest} · Thưởng: +${m.rewardCredits} CR / +${m.rewardXp} XP</p>
              </div>
              <button class="btn-solid ${unlocked ? '' : 'btn-disabled'}" data-launch-mission="${m.id}" ${unlocked ? '' : 'disabled'}>
                ${completed ? 'CHƠI LẠI' : unlocked ? 'TRIỂN KHAI' : 'ĐANG KHÓA'}
              </button>
            </div>
          `;
        })
        .join('');

      return `
        <article class="chapter-card ${done ? 'chapter-card--done' : ''}">
          <div class="chapter-head">
            <div>
              <h3>${ch.title}</h3>
              <p class="muted">${ch.subtitle}</p>
            </div>
            <span class="chip">${done ? 'HOÀN TẤT' : `CHƯƠNG ${ch.id}/10`}</span>
          </div>
          <div class="mission-list">${missionsHtml}</div>
        </article>
      `;
    }).join('');

    return `
      <div class="campaign-toolbar">
        <div>
          <strong>Bản đồ 14 khu vực chiến dịch:</strong>
          <div class="zone-pills">${zoneListHtml}</div>
        </div>
        <button id="btn-toggle-freeplay" class="btn-outline" data-action="toggle-freeplay">
          ${this.freePlayUnlocked ? '✓ Đang mở tự do toàn bộ 20 nhiệm vụ' : 'Mở khóa thử nghiệm nhanh 10 chương'}
        </button>
      </div>
      <div class="chapters-grid">${chaptersHtml}</div>
    `;
  }

  _renderCharacterBody() {
    const s = this.save;
    const selected = CHARACTER_MAP[this.selectedCharId] || CHARACTERS[0];
    const unlocked = this.engine.characterSystem.isUnlocked(selected.id);
    const isActive = s.activeCharacterId === selected.id;
    const skinRec = s.characterSkins[selected.id] || { owned: ['default'], equipped: 'default' };
    const ownedUpgs = s.characterUpgrades[selected.id] || [];

    const rosterHtml = CHARACTERS.map((c) => {
      const own = this.engine.characterSystem.isUnlocked(c.id);
      const act = s.activeCharacterId === c.id;
      const sel = selected.id === c.id;
      return `
        <button class="roster-card ${sel ? 'selected' : ''} ${own ? '' : 'locked'}" data-select-char="${c.id}" style="--char-accent:${c.accent}">
          <div class="roster-avatar">${c.name.slice(0, 2)}</div>
          <div class="roster-meta">
            <strong>${c.name}</strong>
            <small>${c.role}</small>
          </div>
          <span class="roster-tag">${act ? 'ĐANG DÙNG' : own ? 'SẴN SÀNG' : `${c.unlockCost} CR`}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="split-layout">
        <div class="roster-list">${rosterHtml}</div>
        <section class="detail-panel" style="--char-accent:${selected.accent}">
          <div class="detail-head">
            <div>
              <span class="mono-pill">${selected.codename}</span>
              <h3>${selected.name} — ${selected.role}</h3>
            </div>
            ${
              unlocked
                ? `<button class="btn-solid" data-equip-char="${selected.id}" ${isActive ? 'disabled' : ''}>${isActive ? 'ĐANG XUẤT KÍCH' : 'CHỌN NHÂN VẬT'}</button>`
                : `<button class="btn-solid btn-gold" data-unlock-char="${selected.id}">CHIÊU MỘ (${selected.unlockCost} CR)</button>`
            }
          </div>
          <p class="lore-text">${selected.bio}</p>
          <p class="quote-line">“${selected.quotes.intro}”</p>

          <div class="stat-bars">
            <div><span>MÁU</span><strong>${selected.stats.maxHealth}</strong></div>
            <div><span>GIÁP</span><strong>${selected.stats.maxArmor}</strong></div>
            <div><span>TỐC ĐỘ</span><strong>${Math.round(selected.stats.moveSpeed * 100)}%</strong></div>
            <div><span>CHÍ MẠNG</span><strong>${Math.round(selected.stats.critChance * 100)}%</strong></div>
            <div><span>SÁT THƯƠNG</span><strong>${Math.round(selected.stats.damageMult * 100)}%</strong></div>
          </div>

          <div class="skill-pair">
            <div class="mini-card">
              <span class="badge badge--cyan">BỊ ĐỘNG</span>
              <h4>${selected.passive.name}</h4>
              <p>${selected.passive.desc}</p>
            </div>
            <div class="mini-card">
              <span class="badge badge--danger">CHỦ ĐỘNG [Q] · CD ${selected.active.cooldown}s</span>
              <h4>${selected.active.name}</h4>
              <p>${selected.active.desc}</p>
            </div>
          </div>

          <h4>NGOẠI TRANG CHIẾN ĐẤU</h4>
          <div class="skin-row">
            ${selected.skins
              .map((sk) => {
                const isOwned = skinRec.owned.includes(sk.id);
                const isEq = skinRec.equipped === sk.id;
                return `
                  <button class="skin-btn ${isEq ? 'active' : ''}" data-skin-char="${selected.id}" data-skin-id="${sk.id}" ${unlocked ? '' : 'disabled'}>
                    <span class="swatch" style="background:${sk.color}"></span>
                    <span>${sk.name}</span>
                    <small>${isEq ? 'Đang mặc' : isOwned ? 'Trang bị' : `${sk.cost} CR`}</small>
                  </button>
                `;
              })
              .join('')}
          </div>

          <h4>CÂY NÂNG CẤP RIÊNG</h4>
          <div class="upg-row">
            ${selected.upgrades
              .map((u) => {
                const done = ownedUpgs.includes(u.id);
                return `
                  <div class="mini-card ${done ? 'mini-card--done' : ''}">
                    <strong>${u.name}</strong>
                    <p>${u.desc}</p>
                    <button class="btn-outline" data-char-upg="${selected.id}|${u.id}" ${done || !unlocked ? 'disabled' : ''}>
                      ${done ? 'ĐÃ NÂNG CẤP' : `NÂNG (${u.cost} CR)`}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>
      </div>
    `;
  }

  _renderArsenalBody() {
    const s = this.save;
    const filtered =
      this.arsenalFilter === 'all' ? WEAPONS : WEAPONS.filter((w) => w.category === this.arsenalFilter);

    const tabs = WEAPON_CATEGORIES.map(
      (cat) => `
        <button class="tab-pill ${this.arsenalFilter === cat.id ? 'active' : ''}" data-weapon-cat="${cat.id}">
          ${cat.label}
        </button>
      `,
    ).join('');

    const cards = filtered
      .map((w) => {
        const owned = this.engine.inventory.isWeaponUnlocked(w.id);
        const lvl = this.engine.inventory.getWeaponLevel(w.id);
        const eff = getEffectiveWeaponStats(w.id, lvl);
        const rarity = RARITY_META[w.rarity] || RARITY_META.Common;
        const slotIdx = s.loadout.indexOf(w.id);
        const upgCost = getWeaponUpgradeCost(w.id, lvl);

        return `
          <article class="weapon-card ${owned ? '' : 'locked'}" style="--rarity:${rarity.color}">
            <div class="weapon-head">
              <div>
                <span class="rarity-tag" style="color:${rarity.color}">${w.rarity.toUpperCase()}</span>
                <h4>${w.name}</h4>
              </div>
              <span class="mono-pill">${owned ? `LV.${lvl}/${w.maxLevel}` : `${w.unlockCost} CR`}</span>
            </div>
            <p class="muted">${w.description}</p>
            <div class="weapon-stats">
              <span>DMG <b>${eff.damage}${w.pellets > 1 ? `×${w.pellets}` : ''}</b></span>
              <span>RPM <b>${Math.round(eff.fireRate * 60)}</b></span>
              <span>MAG <b>${eff.magSize}</b></span>
              <span>ACC <b>${Math.round(w.accuracy * 100)}%</b></span>
              <span>RNG <b>${w.range}m</b></span>
            </div>
            <div class="weapon-actions">
              ${
                owned
                  ? `
                    <div class="slot-group">
                      ${[0, 1, 2]
                        .map(
                          (slot) => `
                          <button class="btn-mini ${slotIdx === slot ? 'active' : ''}" data-equip-weapon="${w.id}|${slot}">
                            Khe ${slot + 1}
                          </button>
                        `,
                        )
                        .join('')}
                    </div>
                    <button class="btn-outline" data-upgrade-weapon="${w.id}" ${lvl >= w.maxLevel ? 'disabled' : ''}>
                      ${lvl >= w.maxLevel ? 'MAX LV' : `NÂNG (${upgCost.credits} CR · ◆${upgCost.crystals})`}
                    </button>
                  `
                  : `<button class="btn-solid btn-gold" data-unlock-weapon="${w.id}">MỞ KHÓA (${w.unlockCost} CR)</button>`
              }
            </div>
          </article>
        `;
      })
      .join('');

    return `
      <div class="filter-bar">${tabs}</div>
      <div class="weapons-grid">${cards}</div>
    `;
  }

  _renderInventoryBody() {
    const s = this.save;
    const eq = s.equippedGear;
    const gearSlotsHtml = [
      { key: 'armor_mod', label: 'KHE GIÁP (ARMOR MOD)' },
      { key: 'chip', label: 'KHE CHIP (SKILL CHIP)' },
      { key: 'core', label: 'KHE LÕI (MYTHIC CORE)' },
    ]
      .map((slot) => {
        const itemId = eq[slot.key];
        const item = itemId ? ITEM_MAP[itemId] : null;
        return `
          <div class="gear-slot-card">
            <small>${slot.label}</small>
            <strong>${item ? `${item.icon} ${item.name}` : '— Trống —'}</strong>
            ${
              item
                ? `<button class="btn-mini" data-unequip-gear="${slot.key}">Tháo ra</button>`
                : '<span class="muted">Trang bị từ túi đồ</span>'
            }
          </div>
        `;
      })
      .join('');

    let tabContent = '';
    if (this.inventoryTab === 'bag') {
      tabContent = `<div class="items-grid">${ITEMS.map((item) => {
        const qty = this.engine.inventory.getItemCount(item.id);
        const r = RARITY_META[item.rarity] || RARITY_META.Common;
        const equipped = item.type === 'gear' && eq[item.slot] === item.id;
        return `
          <div class="item-card ${qty === 0 ? 'empty' : ''}" style="--rarity:${r.color}">
            <div class="item-head">
              <span class="item-icon">${item.icon}</span>
              <div>
                <strong>${item.name}</strong>
                <small style="color:${r.color}">${item.rarity} · Sở hữu: ×${qty}</small>
              </div>
            </div>
            <p class="muted">${item.desc}</p>
            <div class="item-actions">
              ${
                item.type === 'gear'
                  ? `<button class="btn-outline" data-equip-gear="${item.id}" ${qty === 0 || equipped ? 'disabled' : ''}>${equipped ? 'ĐANG MẶC' : 'TRANG BỊ'}</button>`
                  : ''
              }
              <button class="btn-mini" data-sell-item="${item.id}" ${qty === 0 ? 'disabled' : ''}>Bán (+${item.sellPrice} CR)</button>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    } else if (this.inventoryTab === 'craft') {
      tabContent = `<div class="items-grid">${CRAFTING_RECIPES.map((rec) => {
        const out = ITEM_MAP[rec.outputId];
        const can = this.engine.inventory.canCraft(rec.id);
        const ingText = rec.ingredients
          .map((ing) => `${ITEM_MAP[ing.itemId].name} (${this.engine.inventory.getItemCount(ing.itemId)}/${ing.qty})`)
          .join(' + ');
        return `
          <div class="item-card">
            <div class="item-head">
              <span class="item-icon">${out.icon}</span>
              <div>
                <strong>${rec.outputQty}× ${out.name}</strong>
                <small class="muted">Chi phí: ${rec.credits} CR</small>
              </div>
            </div>
            <p class="muted">${rec.desc}</p>
            <p class="side-hint">Nguyên liệu: ${ingText}</p>
            <button class="btn-solid" data-craft-id="${rec.id}" ${can ? '' : 'disabled'}>CHẾ TẠO</button>
          </div>
        `;
      }).join('')}</div>`;
    } else {
      tabContent = `<div class="items-grid">${ITEMS.map((item) => {
        const r = RARITY_META[item.rarity] || RARITY_META.Common;
        const canBuy = s.credits >= item.buyPrice;
        return `
          <div class="item-card" style="--rarity:${r.color}">
            <div class="item-head">
              <span class="item-icon">${item.icon}</span>
              <div>
                <strong>${item.name}</strong>
                <small style="color:${r.color}">${item.rarity} · Hiện có ×${this.engine.inventory.getItemCount(item.id)}</small>
              </div>
            </div>
            <p class="muted">${item.desc}</p>
            <button class="btn-solid btn-gold" data-buy-item="${item.id}" ${canBuy ? '' : 'disabled'}>MUA (${item.buyPrice} CR)</button>
          </div>
        `;
      }).join('')}</div>`;
    }

    return `
      <div class="gear-strip">${gearSlotsHtml}</div>
      <div class="filter-bar">
        <button class="tab-pill ${this.inventoryTab === 'bag' ? 'active' : ''}" data-inv-tab="bag">TÚI ĐỒ & TRANG BỊ</button>
        <button class="tab-pill ${this.inventoryTab === 'craft' ? 'active' : ''}" data-inv-tab="craft">BÀN CHẾ TẠO (5 CÔNG THỨC)</button>
        <button class="tab-pill ${this.inventoryTab === 'shop' ? 'active' : ''}" data-inv-tab="shop">TIẾP TẾ QUÂN NHU (MUA VẬT PHẨM)</button>
      </div>
      ${tabContent}
    `;
  }

  _renderUpgradeBody() {
    const s = this.save;
    return `
      <div class="skill-banner">
        <span>Điểm kỹ năng khả dụng: <strong class="cyan">${s.skillPoints} SP</strong></span>
        <span class="muted">Tiêu diệt kẻ địch và hoàn thành nhiệm vụ để nhận XP thăng cấp (+1 SP mỗi cấp).</span>
      </div>
      <div class="skill-tree-grid">
        ${SKILL_BRANCHES.map(
          (branch) => `
          <section class="skill-branch" style="--branch-color:${branch.color}">
            <header class="branch-head">
              <h3>${branch.name}</h3>
              <small>${branch.subtitle}</small>
            </header>
            <div class="branch-nodes">
              ${branch.nodes
                .map((node) => {
                  const unlocked = s.unlockedSkills.includes(node.id);
                  const reqMet = !node.requires || s.unlockedSkills.includes(node.requires);
                  const affordable = s.skillPoints >= node.cost;
                  return `
                    <div class="skill-node ${unlocked ? 'unlocked' : reqMet ? 'available' : 'locked'}">
                      <div class="node-head">
                        <strong>${node.name}</strong>
                        <span class="mono-pill">${unlocked ? 'ĐÃ HỌC' : `${node.cost} SP`}</span>
                      </div>
                      <p>${node.desc}</p>
                      <button class="btn-outline" data-unlock-skill="${node.id}" ${unlocked || !reqMet || !affordable ? 'disabled' : ''}>
                        ${unlocked ? 'ĐÃ KÍCH HOẠT' : !reqMet ? 'CẦN BẬC TRƯỚC' : `MỞ KHÓA (${node.cost} SP)`}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </section>
        `,
        ).join('')}
      </div>
    `;
  }

  _renderCodexBody() {
    const s = this.save;
    let content = '';
    if (this.codexTab === 'lore') {
      content = `<div class="codex-grid">${CODEX_ENTRIES.map((e) => {
        const open = s.unlockedCodex.includes(e.id);
        return `
          <article class="codex-card ${open ? '' : 'locked'}">
            <span class="badge badge--cyan">${e.category}</span>
            <h4>${e.title}</h4>
            <p>${open ? e.body : 'Hồ sơ bị mã hóa — hoàn thành các chương chiến dịch để giải mã.'}</p>
          </article>
        `;
      }).join('')}</div>`;
    } else if (this.codexTab === 'enemies') {
      content = `<div class="codex-grid">${ENEMIES.map(
        (e) => `
        <article class="codex-card">
          <div class="node-head">
            <h4>${e.name}</h4>
            <span class="mono-pill">HP ${e.hp} · ${e.archetype.toUpperCase()}</span>
          </div>
          <p>${e.description}</p>
          <small class="muted">Điểm yếu: ×${e.weakpointMult} · Thưởng: ${e.xp} XP / ${e.credits} CR</small>
        </article>
      `,
      ).join('')}</div>`;
    } else if (this.codexTab === 'bosses') {
      content = `<div class="codex-grid">${BOSSES.map(
        (b) => `
        <article class="codex-card">
          <span class="badge badge--danger">CHƯƠNG ${b.chapter} BOSS</span>
          <h4>${b.name}</h4>
          <p class="muted">${b.subtitle} · HP ${b.hp}</p>
          <p><strong>Điểm yếu:</strong> ${b.weakpoint}</p>
          <small class="side-hint">Phần thưởng: Mở khóa vũ khí ${WEAPON_MAP[b.weaponUnlock]?.name || 'Đặc biệt'}</small>
        </article>
      `,
      ).join('')}</div>`;
    } else {
      content = `<div class="codex-grid">${ACHIEVEMENTS.map((a) => {
        const done = s.achievements.includes(a.id);
        return `
          <article class="codex-card ${done ? 'codex-card--done' : ''}">
            <div class="node-head">
              <h4>${a.title}</h4>
              <span class="badge ${done ? 'badge--ok' : ''}">${done ? 'ĐẠT ĐƯỢC' : 'CHƯA MỞ'}</span>
            </div>
            <p>${a.desc}</p>
          </article>
        `;
      }).join('')}</div>`;
    }

    return `
      <div class="filter-bar">
        <button class="tab-pill ${this.codexTab === 'lore' ? 'active' : ''}" data-codex-tab="lore">HỒ SƠ MẬT (${s.unlockedCodex.length}/${CODEX_ENTRIES.length})</button>
        <button class="tab-pill ${this.codexTab === 'enemies' ? 'active' : ''}" data-codex-tab="enemies">KẺ ĐỊCH (${ENEMIES.length})</button>
        <button class="tab-pill ${this.codexTab === 'bosses' ? 'active' : ''}" data-codex-tab="bosses">BOSS (${BOSSES.length})</button>
        <button class="tab-pill ${this.codexTab === 'achievements' ? 'active' : ''}" data-codex-tab="achievements">THÀNH TÍCH (${s.achievements.length}/${ACHIEVEMENTS.length})</button>
      </div>
      ${content}
    `;
  }

  _renderSettingsBody() {
    const st = this.save.settings;
    return `
      <div class="settings-grid">
        <section class="settings-card">
          <h3>CHẤT LƯỢNG ĐỒ HỌA & HIỆU NĂNG</h3>
          <div class="preset-row">
            ${['LOW', 'MEDIUM', 'HIGH']
              .map(
                (p) =>
                  `<button id="preset-${p.toLowerCase()}" class="preset-btn ${st.preset === p ? 'active' : ''}" data-preset="${p}">${p}</button>`,
              )
              .join('')}
          </div>
          <label class="setting-row">
            <span>Tỉ lệ độ phân giải (${Math.round(st.resolutionScale * 100)}%)</span>
            <input type="range" min="0.5" max="1.5" step="0.05" value="${st.resolutionScale}" data-setting="resolutionScale" />
          </label>
          <label class="setting-row">
            <span>Góc nhìn FOV (${st.fov}°)</span>
            <input type="range" min="65" max="95" step="1" value="${st.fov}" data-setting="fov" />
          </label>
          <label class="setting-toggle">
            <input type="checkbox" ${st.shadows ? 'checked' : ''} data-toggle="shadows" />
            <span>Đổ bóng động (Shadow Mapping)</span>
          </label>
          <label class="setting-toggle">
            <input type="checkbox" ${st.bloom ? 'checked' : ''} data-toggle="bloom" />
            <span>Hiệu ứng phát sáng Bloom & Post-FX GLSL</span>
          </label>
          <label class="setting-toggle">
            <input type="checkbox" ${st.autoQuality ? 'checked' : ''} data-toggle="autoQuality" />
            <span>Tự động giảm chất lượng khi FPS xuống thấp (Mục tiêu 60 FPS)</span>
          </label>
        </section>

        <section class="settings-card">
          <h3>ÂM THANH & ĐIỀU KHIỂN</h3>
          <label class="setting-row">
            <span>Âm lượng tổng (${Math.round(st.masterVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${st.masterVolume}" data-setting="masterVolume" />
          </label>
          <label class="setting-row">
            <span>Hiệu ứng SFX (${Math.round(st.sfxVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${st.sfxVolume}" data-setting="sfxVolume" />
          </label>
          <label class="setting-row">
            <span>Nhạc nền & Boss (${Math.round(st.musicVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${st.musicVolume}" data-setting="musicVolume" />
          </label>
          <label class="setting-row">
            <span>Độ nhạy chuột (${st.mouseSensitivity.toFixed(2)}×)</span>
            <input type="range" min="0.3" max="2.5" step="0.05" value="${st.mouseSensitivity}" data-setting="mouseSensitivity" />
          </label>

          <h4 style="margin:1rem 0 0.5rem;font-family:var(--font-display);color:var(--cyan);">ĐIỀU KHIỂN CẢM ỨNG (MOBILE / TABLET)</h4>
          <div class="preset-row">
            ${[
              { id: 'auto', label: 'TỰ ĐỘNG' },
              { id: 'on', label: 'LUÔN BẬT' },
              { id: 'off', label: 'TẮT' },
            ]
              .map(
                (opt) =>
                  `<button id="touch-mode-${opt.id}" class="preset-btn ${(st.touchControls || 'auto') === opt.id ? 'active' : ''}" data-touch-mode="${opt.id}">${opt.label}</button>`,
              )
              .join('')}
          </div>
          <label class="setting-row">
            <span>Độ nhạy xoay cảm ứng (${(st.touchSensitivity || 1.15).toFixed(2)}×)</span>
            <input type="range" min="0.5" max="2.5" step="0.05" value="${st.touchSensitivity || 1.15}" data-setting="touchSensitivity" />
          </label>
          <label class="setting-toggle">
            <input type="checkbox" ${st.aimAssist !== false ? 'checked' : ''} data-toggle="aimAssist" />
            <span>Hỗ trợ ngắm Mobile (Aim Assist nhẹ)</span>
          </label>

          <div class="danger-zone">
            <p class="muted">Dữ liệu tiến trình được tự động lưu vào IndexedDB & LocalStorage.</p>
            <button id="btn-reset-save" class="btn-danger" data-action="reset-save">XÓA DỮ LIỆU LƯU GAME</button>
          </div>
        </section>
      </div>
    `;
  }

  _renderCreditsBody() {
    return `
      <div class="credits-panel">
        <h3>PROJECT APOCALYPSE: LAST HUMAN</h3>
        <p class="lore-text">
          Tựa game bắn súng FPS 3D chạy trực tiếp trên trình duyệt web bằng <strong>HTML5, CSS3, ES Modules, Three.js WebGL2, GLSL Shaders, Pointer Lock API, Web Audio API & IndexedDB</strong>.
        </p>
        <div class="credits-grid">
          <div class="mini-card"><h4>Kiến Trúc 14 Module</h4><p>GameEngine · PlayerController · WeaponSystem · EnemyAI · BossController · MissionManager · InventorySystem · CharacterSystem · QuestSystem · AudioManager · SaveManager · UIManager · EffectsManager · LevelManager</p></div>
          <div class="mini-card"><h4>Tối Ưu Hiệu Năng</h4><p>InstancedMesh · Object Pooling (Particles / Projectiles / Tracers / Shockwaves) · Shared PBR CanvasTextures · Dynamic Light Cap · Auto-FPS Quality Scaler</p></div>
          <div class="mini-card"><h4>Nội Dung Chiến Dịch</h4><p>10 Chương · 20 Nhiệm Vụ · 14 Khu Vực · 12 Đặc Nhiệm · 25 Vũ Khí · 20 Loài Kẻ Địch · 10 Boss Đa Giai Đoạn · 4 Nhánh Kỹ Năng · Hệ Thống Chế Tạo</p></div>
        </div>
      </div>
    `;
  }

  _bindSubScreenEvents(screen) {
    if (screen === 'campaign') {
      this.menuRoot.querySelector('[data-action="toggle-freeplay"]')?.addEventListener('click', () => {
        this.freePlayUnlocked = !this.freePlayUnlocked;
        this.engine.audio.playUiClick(700);
        this.renderMainMenu('campaign');
      });
      this.menuRoot.querySelectorAll('[data-launch-mission]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.audio.unlock();
          this.engine.audio.playUiClick(780);
          this.engine.missionManager.startMission(btn.dataset.launchMission);
        });
      });
    } else if (screen === 'character') {
      this.menuRoot.querySelectorAll('[data-select-char]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedCharId = btn.dataset.selectChar;
          this.engine.audio.playUiClick(600);
          this.renderMainMenu('character');
        });
      });
      this.menuRoot.querySelector('[data-equip-char]')?.addEventListener('click', (e) => {
        const res = this.engine.characterSystem.selectCharacter(e.currentTarget.dataset.equipChar);
        this.toast(res.message || res.reason, res.ok ? 'accent' : 'warning');
        this.renderMainMenu('character');
      });
      this.menuRoot.querySelector('[data-unlock-char]')?.addEventListener('click', (e) => {
        const res = this.engine.characterSystem.unlockCharacter(e.currentTarget.dataset.unlockChar);
        this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
        this.renderMainMenu('character');
      });
      this.menuRoot.querySelectorAll('[data-skin-char]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.characterSystem.buyOrEquipSkin(btn.dataset.skinChar, btn.dataset.skinId);
          this.toast(res.message || res.reason, res.ok ? 'accent' : 'warning');
          this.renderMainMenu('character');
        });
      });
      this.menuRoot.querySelectorAll('[data-char-upg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [cid, uid] = btn.dataset.charUpg.split('|');
          const res = this.engine.characterSystem.buyCharacterUpgrade(cid, uid);
          this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
          this.renderMainMenu('character');
        });
      });
    } else if (screen === 'arsenal') {
      this.menuRoot.querySelectorAll('[data-weapon-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.arsenalFilter = btn.dataset.weaponCat;
          this.renderMainMenu('arsenal');
        });
      });
      this.menuRoot.querySelectorAll('[data-unlock-weapon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.unlockWeapon(btn.dataset.unlockWeapon);
          this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
          this.renderMainMenu('arsenal');
        });
      });
      this.menuRoot.querySelectorAll('[data-upgrade-weapon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.upgradeWeapon(btn.dataset.upgradeWeapon);
          this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
          this.renderMainMenu('arsenal');
        });
      });
      this.menuRoot.querySelectorAll('[data-equip-weapon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [wid, slot] = btn.dataset.equipWeapon.split('|');
          const res = this.engine.inventory.equipWeaponToSlot(wid, Number(slot));
          this.toast(res.message || res.reason, res.ok ? 'accent' : 'warning');
          this.renderMainMenu('arsenal');
        });
      });
    } else if (screen === 'inventory') {
      this.menuRoot.querySelectorAll('[data-inv-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.inventoryTab = btn.dataset.invTab;
          this.renderMainMenu('inventory');
        });
      });
      this.menuRoot.querySelectorAll('[data-equip-gear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.equipGear(btn.dataset.equipGear);
          this.toast(res.message || res.reason, res.ok ? 'accent' : 'warning');
          this.renderMainMenu('inventory');
        });
      });
      this.menuRoot.querySelectorAll('[data-unequip-gear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.unequipGear(btn.dataset.unequipGear);
          this.toast(res.message || 'Đã tháo trang bị', 'info');
          this.renderMainMenu('inventory');
        });
      });
      this.menuRoot.querySelectorAll('[data-sell-item]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.sellItem(btn.dataset.sellItem);
          this.toast(res.message || res.reason, res.ok ? 'info' : 'warning');
          this.renderMainMenu('inventory');
        });
      });
      this.menuRoot.querySelectorAll('[data-buy-item]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.buyItem(btn.dataset.buyItem);
          this.toast(res.message || res.reason, res.ok ? 'accent' : 'warning');
          this.renderMainMenu('inventory');
        });
      });
      this.menuRoot.querySelectorAll('[data-craft-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.inventory.craft(btn.dataset.craftId);
          this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
          this.renderMainMenu('inventory');
        });
      });
    } else if (screen === 'upgrade') {
      this.menuRoot.querySelectorAll('[data-unlock-skill]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.engine.characterSystem.unlockSkillNode(btn.dataset.unlockSkill, SKILL_NODE_MAP);
          this.toast(res.message || res.reason, res.ok ? 'legendary' : 'warning');
          this.renderMainMenu('upgrade');
        });
      });
    } else if (screen === 'codex') {
      this.menuRoot.querySelectorAll('[data-codex-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.codexTab = btn.dataset.codexTab;
          this.renderMainMenu('codex');
        });
      });
    } else if (screen === 'settings') {
      this.menuRoot.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.saveManager.applyGraphicsPreset(btn.dataset.preset);
          this.engine.applyGraphicsSettings();
          this.toast(`Đã chuyển đồ họa sang ${btn.dataset.preset}`, 'accent');
          this.renderMainMenu('settings');
        });
      });
      this.menuRoot.querySelectorAll('[data-setting]').forEach((input) => {
        input.addEventListener('input', () => {
          const key = input.dataset.setting;
          this.engine.saveManager.updateSettings({ [key]: Number(input.value) });
          this.engine.applyGraphicsSettings();
        });
      });
      this.menuRoot.querySelectorAll('[data-toggle]').forEach((input) => {
        input.addEventListener('change', () => {
          const key = input.dataset.toggle;
          const updates = { [key]: input.checked };
          if (key === 'bloom') updates.postFx = input.checked;
          this.engine.saveManager.updateSettings(updates);
          this.engine.applyGraphicsSettings();
        });
      });
      this.menuRoot.querySelectorAll('[data-touch-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.saveManager.updateSettings({ touchControls: btn.dataset.touchMode });
          this.engine.applyGraphicsSettings();
          this.toast(`Điều khiển cảm ứng: ${btn.textContent}`, 'accent');
          this.renderMainMenu('settings');
        });
      });
      this.menuRoot.querySelector('[data-action="reset-save"]')?.addEventListener('click', () => {
        this.engine.saveManager.resetSave();
        this.toast('Đã đặt lại toàn bộ dữ liệu lưu game.', 'warning');
        this.renderMainMenu('home');
      });
    }
  }

  // =========================================================================
  // IN-GAME TACTICAL HUD
  // =========================================================================

  _mountHud() {
    this._hudMounted = true;
    this._lastSlotSig = '';
    this.hudRoot.innerHTML = `
      <div class="hud-top-left">
        <canvas id="hud-radar" width="144" height="144" class="hud-radar"></canvas>
        <div id="hud-objectives" class="hud-objectives"></div>
      </div>

      <div id="hud-boss-bar" class="hud-boss-bar hidden">
        <div class="boss-bar-head">
          <span id="hud-boss-name">BOSS</span>
          <span id="hud-boss-phase" class="mono-pill">GIAI ĐOẠN I</span>
        </div>
        <div class="boss-track"><div id="hud-boss-fill" class="boss-fill"></div></div>
        <div id="hud-boss-weakpoint" class="boss-weakpoint"></div>
      </div>

      <div class="hud-top-right">
        <div id="hud-telemetry" class="hud-telemetry">60 FPS · MEDIUM</div>
        <div class="hud-quick-btns">
          <button id="hud-btn-fullscreen" class="hud-mini-btn" title="Toàn màn hình">⛶</button>
          <button id="hud-btn-bag" class="hud-mini-btn" title="Túi đồ (Tab)">TÚI</button>
          <button id="hud-btn-pause" class="hud-mini-btn" title="Tạm dừng (Esc)">DỪNG</button>
        </div>
        <div id="hud-streak" class="hud-streak hidden"></div>
      </div>

      <div id="hud-pointer-hint" class="hud-pointer-hint">
        Nhấp chuột để khóa tâm ngắm FPS · Mũi tên để xoay góc nhìn
      </div>

      <div id="hud-crosshair" class="hud-crosshair">
        <span class="ch-line ch-t"></span>
        <span class="ch-line ch-b"></span>
        <span class="ch-line ch-l"></span>
        <span class="ch-line ch-r"></span>
        <span class="ch-dot"></span>
        <div id="hud-hitmarker" class="hud-hitmarker"></div>
      </div>

      <div id="hud-interact" class="hud-interact hidden"></div>
      <div id="hud-boss-announce" class="hud-boss-announce hidden"></div>

      <div class="hud-bottom-left">
        <div class="hud-operative-tag" id="hud-operative-tag">KAI RYDER</div>
        <div class="vital-row">
          <span>HP</span>
          <div class="bar-track"><div id="hud-hp-fill" class="bar-fill bar-fill--hp"></div></div>
          <strong id="hud-hp-val">120</strong>
        </div>
        <div class="vital-row">
          <span>AP</span>
          <div class="bar-track"><div id="hud-ap-fill" class="bar-fill bar-fill--ap"></div></div>
          <strong id="hud-ap-val">80</strong>
        </div>
        <div class="vital-row vital-row--thin">
          <span>STA</span>
          <div class="bar-track"><div id="hud-sta-fill" class="bar-fill bar-fill--sta"></div></div>
        </div>
        <div class="skill-hud-box" id="hud-skill-box">
          <span class="keycap">Q</span>
          <div>
            <strong id="hud-skill-name">Tactical Overdrive</strong>
            <div class="bar-track bar-track--sm"><div id="hud-en-fill" class="bar-fill bar-fill--en"></div></div>
          </div>
          <span id="hud-skill-state" class="mono-pill">SẴN SÀNG</span>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div id="hud-reload-wrap" class="hud-reload-wrap hidden">
          <span>ĐANG THAY ĐẠN...</span>
          <div class="bar-track"><div id="hud-reload-fill" class="bar-fill bar-fill--en"></div></div>
        </div>
        <div class="weapon-hud-main">
          <div>
            <div id="hud-weapon-name" class="weapon-hud-name">AR-15 Tactical</div>
            <div id="hud-weapon-slots" class="weapon-hud-slots"></div>
          </div>
          <div class="ammo-readout">
            <span id="hud-ammo-mag" class="ammo-mag">30</span>
            <span class="ammo-sep">/</span>
            <span id="hud-ammo-res" class="ammo-res">210</span>
          </div>
        </div>
        <div class="tactical-belt">
          <span id="hud-grenade-qty">[G] Lựu đạn: 4</span>
          <span id="hud-medkit-qty">[H] Medkit: 3</span>
          <span id="hud-credits-qty">CR: 650</span>
        </div>
      </div>
    `;

    this._radarCtx = document.getElementById('hud-radar').getContext('2d');
    document.getElementById('hud-btn-pause').addEventListener('click', () => this.engine.pauseGame());
    document.getElementById('hud-btn-bag').addEventListener('click', () => this.engine.toggleInGameInventory());
    document.getElementById('hud-btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
    document.getElementById('hud-weapon-slots').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-slot-idx]');
      if (!btn) return;
      this.engine.weaponSystem.switchSlot(Number(btn.dataset.slotIdx));
      this.updateHud();
    });
  }

  updateHud() {
    if (!this._hudMounted) return;
    const p = this.engine.player;
    const ws = this.engine.weaponSystem;
    const slot = ws.getActiveSlotState();
    const char = this.engine.characterSystem.getActiveCharacter();
    const qs = this.engine.questSystem;
    const isTouch = Boolean(this.engine.touchControls?.active);

    // Vitals
    document.getElementById('hud-operative-tag').textContent = `${char.name} · ${this.engine.levelManager.currentZone?.code || ''}`;
    document.getElementById('hud-hp-fill').style.width = `${(p.health / p.maxHealth) * 100}%`;
    document.getElementById('hud-hp-val').textContent = `${Math.ceil(p.health)}`;
    document.getElementById('hud-ap-fill').style.width = `${(p.armor / p.maxArmor) * 100}%`;
    document.getElementById('hud-ap-val').textContent = `${Math.ceil(p.armor)}`;
    document.getElementById('hud-sta-fill').style.width = `${(p.stamina / p.maxStamina) * 100}%`;
    document.getElementById('hud-en-fill').style.width = `${(p.energy / p.maxEnergy) * 100}%`;

    // Skill Q readiness
    document.getElementById('hud-skill-name').textContent = char.active.name;
    const cd = this.engine.characterSystem.cooldownTimer;
    const act = this.engine.characterSystem.activeSkillTimer;
    const skillStateEl = document.getElementById('hud-skill-state');
    if (act > 0) skillStateEl.textContent = `ACTIVE ${act.toFixed(1)}s`;
    else if (cd > 0) skillStateEl.textContent = `CD ${cd.toFixed(0)}s`;
    else if (p.energy < char.active.energyCost) skillStateEl.textContent = `CẦN ${char.active.energyCost} EN`;
    else skillStateEl.textContent = 'SẴN SÀNG';

    // Weapon & Ammo (re-render tappable slot strip only when loadout or active slot changes)
    if (slot) {
      document.getElementById('hud-weapon-name').textContent = `${slot.stats.name} (LV.${slot.stats.level})`;
      document.getElementById('hud-ammo-mag').textContent = `${slot.mag}`;
      document.getElementById('hud-ammo-res').textContent = `${slot.reserve}`;
      const sig = `${ws.activeSlot}:${ws.slotStates.map((s) => s.weaponId).join(',')}`;
      if (sig !== this._lastSlotSig) {
        this._lastSlotSig = sig;
        document.getElementById('hud-weapon-slots').innerHTML = ws.slotStates
          .map(
            (s, i) =>
              `<button type="button" class="weapon-slot-btn ${i === ws.activeSlot ? 'active' : ''}" data-slot-idx="${i}">[${i + 1}] ${s.stats.name.split(' ')[0]}</button>`,
          )
          .join('');
      }
    }
    const relWrap = document.getElementById('hud-reload-wrap');
    relWrap.classList.toggle('hidden', !ws.reloading);
    if (ws.reloading) {
      document.getElementById('hud-reload-fill').style.width = `${Math.min(100, ws.reloadProgress * 100)}%`;
    }

    document.getElementById('hud-grenade-qty').textContent = `[G] Lựu đạn: ${this.engine.inventory.getItemCount('grenade')}`;
    document.getElementById('hud-medkit-qty').textContent = `[H] Medkit: ${this.engine.inventory.getItemCount('medkit')}`;
    document.getElementById('hud-credits-qty').textContent = `CR: ${this.save.credits}`;

    // Crosshair ADS tightening
    document.getElementById('hud-crosshair').classList.toggle('ads', p.isAds);

    // Telemetry & Pointer hint
    document.getElementById('hud-telemetry').textContent = `${this.engine.fps} FPS · ${this.save.settings.preset}`;
    document
      .getElementById('hud-pointer-hint')
      .classList.toggle('hidden', isTouch || p.isPointerLocked || this.engine.state !== 'PLAYING');

    // Interact prompt (hidden in touch mode because #touch-interact-btn displays it directly)
    const interactEl = document.getElementById('hud-interact');
    if (p.nearbyInteractable && !isTouch) {
      interactEl.textContent = p.nearbyInteractable.label;
      interactEl.classList.remove('hidden');
    } else {
      interactEl.classList.add('hidden');
    }

    // Objectives & Side quest
    const objHtml = qs.activeObjectives
      .map(
        (o) =>
          `<div class="obj-line ${o.completed ? 'done' : ''}"><span>${o.completed ? '✓' : '▸'} ${o.label}</span><strong>${o.current}/${o.target}</strong></div>`,
      )
      .join('');
    const sideHtml = qs.sideQuest
      ? `<div class="obj-side ${qs.sideQuest.completed ? 'done' : ''}">★ Phụ: ${qs.sideQuest.label} (${qs.sideQuest.current}/${qs.sideQuest.target})</div>`
      : '';
    document.getElementById('hud-objectives').innerHTML = `
      <div class="obj-title">${this.engine.missionManager.currentMission?.title || 'NHIỆM VỤ'}</div>
      ${objHtml}
      ${sideHtml}
    `;

    // Boss Health Bar
    const boss = this.engine.bossController.boss;
    const bossBar = document.getElementById('hud-boss-bar');
    if (boss && boss.alive) {
      bossBar.classList.remove('hidden');
      document.getElementById('hud-boss-name').textContent = boss.def.name;
      document.getElementById('hud-boss-phase').textContent = `GIAI ĐOẠN ${['I', 'II', 'III'][boss.phase - 1] || 'I'}${boss.shieldActive ? ' · KHIÊN BẬT' : ''}`;
      document.getElementById('hud-boss-fill').style.width = `${(boss.hp / boss.maxHp) * 100}%`;
      document.getElementById('hud-boss-weakpoint').textContent = `Điểm yếu: ${boss.def.weakpoint}`;
    } else {
      bossBar.classList.add('hidden');
    }

    this._drawRadar();
  }

  _drawRadar() {
    const ctx = this._radarCtx;
    if (!ctx) return;
    const size = 144;
    const half = size / 2;
    const range = 36 * (this.engine.characterSystem.getTotalStats().radarRangeMult || 1);
    const scale = (half - 10) / range;
    const p = this.engine.player;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(7, 14, 21, 0.85)';
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.fill();

    // Radar range rings & crosslines
    ctx.strokeStyle = 'rgba(46, 230, 214, 0.22)';
    ctx.lineWidth = 1;
    for (const r of [24, 48, 68]) {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // View cone pointing up
    ctx.fillStyle = 'rgba(46, 230, 214, 0.14)';
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.arc(half, half, 56, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    const cos = Math.cos(p.yaw);
    const sin = Math.sin(p.yaw);
    const plot = (wx, wz, color, r = 3.2) => {
      const dx = wx - p.position.x;
      const dz = wz - p.position.z;
      const rx = (dx * cos - dz * sin) * scale;
      const ry = (dx * sin + dz * cos) * scale;
      const dist = Math.hypot(rx, ry);
      const clamp = dist > half - 8 ? (half - 8) / dist : 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(half + rx * clamp, half + ry * clamp, r, 0, Math.PI * 2);
      ctx.fill();
    };

    // Interactables (terminals cyan, caches gold, doors orange)
    for (const item of this.engine.levelManager.interactables) {
      if (item.used) continue;
      const col = item.type === 'terminal' ? '#2EE6D6' : item.type === 'cache' ? '#FACC15' : '#FF6B35';
      plot(item.pos.x, item.pos.z, col, 3.2);
    }

    // Enemies in crimson
    for (const e of this.engine.enemyAI.enemies) {
      if (!e.alive) continue;
      plot(e.position.x, e.position.z, '#FF4757', 3.4);
    }

    // Boss pulsing large marker
    if (this.engine.bossController.boss?.alive) {
      const b = this.engine.bossController.boss;
      plot(b.position.x, b.position.z, '#FF1E56', 5.8);
    }

    // Player center triangle
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(half, half - 5);
    ctx.lineTo(half - 4, half + 4);
    ctx.lineTo(half + 4, half + 4);
    ctx.closePath();
    ctx.fill();
  }

  flashHitMarker(isHeadshot = false) {
    const el = document.getElementById('hud-hitmarker');
    if (!el) return;
    el.classList.remove('active', 'headshot');
    void el.offsetWidth;
    el.classList.add('active');
    if (isHeadshot) el.classList.add('headshot');
    window.clearTimeout(this._hitTimer);
    this._hitTimer = window.setTimeout(() => el.classList.remove('active', 'headshot'), 140);
  }

  showKillstreak(combo, streak) {
    const el = document.getElementById('hud-streak');
    if (!el) return;
    el.textContent = `${combo}× COMBO KILL · STREAK ${streak}`;
    el.classList.remove('hidden');
    window.clearTimeout(this._streakTimer);
    this._streakTimer = window.setTimeout(() => el.classList.add('hidden'), 2400);
  }

  showBossAnnouncement(title, quote) {
    const el = document.getElementById('hud-boss-announce');
    if (!el) return;
    el.innerHTML = `<strong>${title}</strong><span>${quote}</span>`;
    el.classList.remove('hidden');
    window.setTimeout(() => el.classList.add('hidden'), 4200);
  }

  // =========================================================================
  // OVERLAYS: LOADING, CINEMATIC, DIALOGUE, PAUSE, IN-GAME BAG, DEBRIEF
  // =========================================================================

  showLoading(text, onDone) {
    this.engine.setState('LOADING');
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal loading-screen">
        <div class="loading-box">
          <p class="eyebrow">BLACK ZERO // DEPLOYMENT LINK</p>
          <h3>${text}</h3>
          <div class="loading-track"><div id="loading-bar-fill" class="loading-fill"></div></div>
          <small class="muted">Đang khởi tạo địa hình 3D, shader khí quyển và AI chiến thuật...</small>
        </div>
      </div>
    `;
    requestAnimationFrame(() => {
      const fill = document.getElementById('loading-bar-fill');
      if (fill) fill.style.width = '100%';
    });
    window.setTimeout(() => {
      this.clearOverlay();
      onDone();
    }, 450);
  }

  showCinematic(chapter, onContinue) {
    this.engine.setState('CINEMATIC');
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal cinematic-modal">
        <div class="cinematic-card">
          <p class="eyebrow">ĐOẠN MỞ ĐẦU ĐIỆN ẢNH · CHƯƠNG ${chapter.id}</p>
          <h2>${chapter.title}</h2>
          <p class="muted">${chapter.subtitle}</p>
          <div class="cinematic-lines">
            ${chapter.cinematicIntro.map((line) => `<p>${line}</p>`).join('')}
          </div>
          <button id="btn-cinematic-next" class="btn-solid">TIẾP TỤC NHIỆM VỤ →</button>
        </div>
      </div>
    `;
    document.getElementById('btn-cinematic-next').addEventListener('click', () => {
      this.engine.audio.playUiClick(700);
      this.clearOverlay();
      onContinue();
    });
  }

  showDialogue(dialogue, onChoice) {
    this.engine.setState('CINEMATIC');
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal dialogue-modal">
        <div class="dialogue-card">
          <div class="dialogue-speaker">${dialogue.speaker}</div>
          <p class="dialogue-text">“${dialogue.text}”</p>
          <div class="dialogue-choices">
            ${dialogue.choices
              .map(
                (c, i) => `
              <button class="choice-btn" data-choice-idx="${i}">
                <span class="btn-tag">0${i + 1}</span>
                <span>${c.label}</span>
              </button>
            `,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.overlayRoot.querySelectorAll('[data-choice-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = dialogue.choices[Number(btn.dataset.choiceIdx)];
        this.engine.audio.playUiClick(760);
        this.overlayRoot.innerHTML = `
          <div class="overlay-modal dialogue-modal">
            <div class="dialogue-card">
              <div class="dialogue-speaker">${dialogue.speaker}</div>
              <p class="dialogue-text">“${choice.reply}”</p>
              <button id="btn-dialogue-deploy" class="btn-solid">XUẤT KÍCH NGAY →</button>
            </div>
          </div>
        `;
        document.getElementById('btn-dialogue-deploy').addEventListener('click', () => {
          this.clearOverlay();
          onChoice(choice);
        });
      });
    });
  }

  showPauseMenu() {
    const st = this.save.settings;
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal pause-modal">
        <div class="pause-card">
          <p class="eyebrow">TẠM DỪNG CHIẾN DỊCH</p>
          <h2>${this.engine.missionManager.currentMission?.title || 'PAUSED'}</h2>
          <div class="preset-row">
            ${['LOW', 'MEDIUM', 'HIGH']
              .map((p) => `<button class="preset-btn ${st.preset === p ? 'active' : ''}" data-pause-preset="${p}">${p}</button>`)
              .join('')}
          </div>
          <div class="pause-actions">
            <button id="btn-pause-resume" class="btn-solid">TIẾP TỤC CHIẾN ĐẤU</button>
            <button id="btn-pause-retry" class="btn-outline">CHƠI LẠI NHIỆM VỤ</button>
            <button id="btn-pause-menu" class="btn-danger">VỀ MENU CHÍNH</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-pause-resume').addEventListener('click', () => this.engine.resumeGame());
    document.getElementById('btn-pause-retry').addEventListener('click', () => {
      this.clearOverlay();
      this.engine.missionManager.retryCurrentMission();
    });
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.engine.returnToMainMenu());
    this.overlayRoot.querySelectorAll('[data-pause-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.saveManager.applyGraphicsPreset(btn.dataset.pausePreset);
        this.engine.applyGraphicsSettings();
        this.toast(`Đồ họa: ${btn.dataset.pausePreset}`, 'accent');
        this.showPauseMenu();
      });
    });
  }

  showInGameInventoryModal() {
    const consumables = ITEMS.filter((i) => i.type === 'consumable' || i.type === 'tactical');
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal pause-modal">
        <div class="pause-card pause-card--wide">
          <div class="detail-head">
            <h3>TÚI ĐỒ CHIẾN TRƯỜNG [TAB]</h3>
            <button id="btn-close-bag" class="btn-outline">ĐÓNG [TAB]</button>
          </div>
          <div class="bag-quick-grid">
            ${consumables
              .map((item) => {
                const qty = this.engine.inventory.getItemCount(item.id);
                return `
                  <div class="mini-card">
                    <strong>${item.icon} ${item.name} (×${qty})</strong>
                    <p>${item.desc}</p>
                    <button class="btn-solid" data-use-item="${item.id}" ${qty <= 0 ? 'disabled' : ''}>SỬ DỤNG</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-close-bag').addEventListener('click', () => this.engine.resumeGame());
    this.overlayRoot.querySelectorAll('[data-use-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.useInventoryItem(btn.dataset.useItem);
        this.showInGameInventoryModal();
      });
    });
  }

  showMissionDebrief(info) {
    const { victory, mission, chapter, chapterDone, kills, headshots, secrets, rewardCredits, rewardXp, unlocks, nextMission } =
      info;
    this.overlayRoot.innerHTML = `
      <div class="overlay-modal debrief-modal">
        <div class="debrief-card ${victory ? 'victory' : 'defeat'}">
          <p class="eyebrow">${victory ? 'NHIỆM VỤ HOÀN THÀNH' : 'ĐẶC NHIỆM HY SINH'}</p>
          <h2>${mission?.title || 'KẾT THÚC'}</h2>
          ${victory && chapterDone ? `<p class="epilogue-text">${chapter.epilogue}</p>` : ''}
          <div class="intel-stats">
            <div><span>TIÊU DIỆT</span><strong>${kills}</strong></div>
            <div><span>HEADSHOT</span><strong>${headshots}</strong></div>
            <div><span>BÍ MẬT</span><strong>${secrets}</strong></div>
            ${victory ? `<div><span>THƯỞNG</span><strong>+${rewardCredits} CR / +${rewardXp} XP</strong></div>` : ''}
          </div>
          ${
            unlocks && unlocks.length > 0
              ? `<div class="unlock-list">${unlocks.map((u) => `<span class="badge badge--cyan">★ ${u}</span>`).join('')}</div>`
              : ''
          }
          <div class="pause-actions">
            ${
              victory && nextMission
                ? `<button id="btn-next-mission" class="btn-solid">NHIỆM VỤ TIẾP: ${nextMission.title} →</button>`
                : ''
            }
            <button id="btn-retry-mission" class="btn-outline">${victory ? 'CHƠI LẠI' : 'THỬ LẠI CHECKPOINT'}</button>
            <button id="btn-debrief-menu" class="btn-outline">VỀ MENU CHÍNH</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-next-mission')?.addEventListener('click', () => {
      this.clearOverlay();
      this.engine.missionManager.startMission(nextMission.id);
    });
    document.getElementById('btn-retry-mission').addEventListener('click', () => {
      this.clearOverlay();
      this.engine.missionManager.retryCurrentMission();
    });
    document.getElementById('btn-debrief-menu').addEventListener('click', () => this.engine.returnToMainMenu());
  }
}

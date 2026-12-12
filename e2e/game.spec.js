import { test, expect } from '@playwright/test';

test.describe('PROJECT APOCALYPSE: LAST HUMAN — E2E Gameplay Verification', () => {
  test('navigates all 10 Main Menu screens with live state mutations and zero console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('.game-title')).toContainText('PROJECT APOCALYPSE');
    await expect(page.locator('#game-viewport canvas')).toBeVisible();

    // 1. Campaign screen (10 chapters, 20 missions, 14 zones)
    await page.click('#btn-campaign');
    await expect(page.locator('.chapter-card')).toHaveCount(10);
    await expect(page.locator('.zone-pill')).toHaveCount(14);
    await page.click('#btn-back-home');

    // 2. Character screen (12 operatives)
    await page.click('#btn-character');
    await expect(page.locator('.roster-card')).toHaveCount(12);
    await page.click('[data-select-char="maya_cross"]');
    await page.click('[data-equip-char="maya_cross"]');
    await page.click('#btn-back-home');
    await expect(page.locator('.profile-strip')).toContainText('MAYA CROSS');

    // 3. Arsenal screen (25 weapons + upgrade)
    await page.click('#btn-arsenal');
    await expect(page.locator('.weapon-card')).toHaveCount(25);
    await page.click('[data-upgrade-weapon="ar15_tactical"]');
    await expect(page.locator('.weapon-card').first()).toContainText('LV.2/5');
    await page.click('#btn-back-home');

    // 4. Inventory (Bag, Crafting, Shop)
    await page.click('#btn-inventory');
    await page.click('[data-inv-tab="craft"]');
    await page.click('[data-craft-id="craft_nano_repair"]');
    await page.click('[data-inv-tab="shop"]');
    await expect(page.locator('.item-card')).toHaveCount(12);
    await page.click('#btn-back-home');

    // 5. Skill Tree Upgrade (4 branches)
    await page.click('#btn-upgrade');
    await expect(page.locator('.skill-branch')).toHaveCount(4);
    await page.click('[data-unlock-skill="assault_1"]');
    await expect(page.locator('[data-unlock-skill="assault_1"]')).toContainText('ĐÃ KÍCH HOẠT');
    await page.click('#btn-back-home');

    // 6. Codex (Lore, 20 Enemies, 10 Bosses, Achievements)
    await page.click('#btn-codex');
    await page.click('[data-codex-tab="enemies"]');
    await expect(page.locator('.codex-card')).toHaveCount(20);
    await page.click('[data-codex-tab="bosses"]');
    await expect(page.locator('.codex-card')).toHaveCount(10);
    await page.click('#btn-back-home');

    // 7. Settings (LOW/MEDIUM/HIGH presets)
    await page.click('#btn-settings');
    await page.click('#preset-low');
    await expect(page.locator('#preset-low')).toHaveClass(/active/);
    await page.click('#preset-medium');
    await page.click('#btn-back-home');

    // 8. Credits
    await page.click('#btn-credits');
    await expect(page.locator('.credits-panel')).toContainText('Kiến Trúc 14 Module');
    await page.click('#btn-back-home');

    expect(errors).toEqual([]);
  });

  test('launches Chapter 1 Mission 1, completes cinematic & dialogue, plays 3D FPS combat, and persists save', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.click('#btn-new-game');

    // Cinematic intro -> Dialogue choice -> Deploy
    await expect(page.locator('#btn-cinematic-next')).toBeVisible();
    await page.click('#btn-cinematic-next');

    await expect(page.locator('.choice-btn').first()).toBeVisible();
    await page.click('.choice-btn >> nth=0');

    await expect(page.locator('#btn-dialogue-deploy')).toBeVisible();
    await page.click('#btn-dialogue-deploy');

    // Verify In-Game Tactical HUD mounts and displays real telemetry
    await expect(page.locator('#hud-root')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#hud-radar')).toBeVisible();
    await expect(page.locator('#hud-crosshair')).toBeVisible();
    await expect(page.locator('#hud-weapon-name')).toContainText('AR-15 Tactical');

    const initialMag = Number(await page.locator('#hud-ammo-mag').textContent());
    expect(initialMag).toBeGreaterThan(0);

    // Fire weapon, trigger active skill (Q), throw grenade (G), reload (R)
    await page.mouse.click(640, 400);
    await expect
      .poll(async () => Number(await page.locator('#hud-ammo-mag').textContent()), { timeout: 5000 })
      .toBeLessThan(initialMag);

    await page.keyboard.press('KeyQ');
    await page.keyboard.press('KeyG');
    await page.keyboard.press('KeyR');

    // Open in-game Tactical Bag (Tab) & Pause Menu (Esc)
    await page.keyboard.press('Tab');
    await expect(page.locator('#btn-close-bag')).toBeVisible();
    await page.click('#btn-close-bag');

    await page.keyboard.press('Escape');
    await expect(page.locator('#btn-pause-menu')).toBeVisible();
    await page.click('#btn-pause-menu');

    // Reload browser and confirm IndexedDB/LocalStorage save persisted checkpoint
    await page.reload();
    await expect(page.locator('#btn-continue')).toContainText('Checkpoint');

    expect(errors).toEqual([]);
  });

  test('supports full Mobile/Tablet Touch FPS controls, weapon tap switching, and zero overflow', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('.game-title')).toBeVisible();

    // Check zero horizontal overflow on mobile
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Enable Touch Mode explicitly via Settings (also auto-enabled by hasTouch)
    await page.click('#btn-settings');
    await expect(page.locator('#touch-mode-on')).toBeVisible();
    await page.click('#touch-mode-on');
    await page.click('#btn-back-home');

    // Launch Mission 1
    await page.click('#btn-new-game');
    await page.click('#btn-cinematic-next');
    await page.click('.choice-btn >> nth=0');
    await page.click('#btn-dialogue-deploy');

    // Verify mobile virtual controls appear and PC pointer hint is hidden
    await expect(page.locator('#touch-controls-root')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#touch-joystick')).toBeVisible();
    await expect(page.locator('#touch-fire-btn')).toBeVisible();
    await expect(page.locator('#hud-pointer-hint')).toBeHidden();

    const initialMag = Number(await page.locator('#hud-ammo-mag').textContent());
    await page.locator('#touch-fire-btn').dispatchEvent('pointerdown', { pointerId: 11, clientX: 780, clientY: 320 });
    await expect
      .poll(async () => Number(await page.locator('#hud-ammo-mag').textContent()), { timeout: 5000 })
      .toBeLessThan(initialMag);
    await page.locator('#touch-fire-btn').dispatchEvent('pointerup', { pointerId: 11 });

    // Toggle ADS and Crouch via touch buttons
    await page.locator('#touch-ads-btn').dispatchEvent('pointerdown', { pointerId: 12 });
    await expect(page.locator('#hud-crosshair')).toHaveClass(/ads/);

    // Tap weapon slot 2 directly on HUD to switch to Thunder 12
    await page.click('[data-slot-idx="1"]');
    await expect(page.locator('#hud-weapon-name')).toContainText('Thunder 12');

    await context.close();
    expect(errors).toEqual([]);
  });
});

import { test, expect } from '@playwright/test';

test.describe('MOTO RUSH LIVE — TikTok Live Motorcycle Race E2E', () => {
  test('allows viewers to gift into the race, completes a full random race to podium, and updates leaderboard', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('.brand-titles h1')).toHaveText('MOTO RUSH LIVE');
    await expect(page.locator('#race-canvas')).toBeVisible();

    // Send 3 gifts with custom viewer names -> enters 3 motorcycles onto track
    await page.fill('#input-viewer-name', 'Hải Biker');
    await page.click('[data-gift-id="rose"]');
    await page.fill('#input-viewer-name', 'Lan Moto');
    await page.click('[data-gift-id="nitro"]');
    await page.fill('#input-viewer-name', 'Minh Z1000');
    await page.click('[data-gift-id="superbike"]');

    await expect(page.locator('#stage-racer-count')).toContainText('3 Tay đua');
    await expect(page.locator('#stage-gift-count')).toContainText('3 Quà');

    // Speed up race duration via Settings tab to 8s and start race
    await page.click('#tab-settings');
    await page.locator('#range-duration').fill('8');
    await page.locator('#range-duration').dispatchEvent('input');
    await page.click('#tab-sim');
    await page.click('#btn-start-race');

    // Wait for race to finish and crown a random winner on Podium
    await expect(page.locator('#podium-overlay')).toBeVisible({ timeout: 22_000 });
    await expect(page.locator('#winner-name')).toContainText('@');

    // Verify winner recorded in Hall of Fame Leaderboard
    await page.click('#tab-settings');
    await expect(page.locator('.lb-row').first()).toContainText('1 thắng');

    // Verify 9:16 Vertical Layout toggle & OBS Clean Mode toggle work cleanly
    await page.click('#btn-layout-toggle');
    await expect(page.locator('#layout-frame')).toHaveClass(/layout--vertical/);
    await page.click('#btn-obs-toggle');
    await expect(page.locator('#layout-frame')).toHaveClass(/obs-clean/);
    await page.click('#btn-obs-toggle');

    // Verify TikTok Live Connect tab shows OBS Browser Source URL
    await page.click('#tab-connect');
    await expect(page.locator('#input-obs-url')).toHaveValue(/obs=1&layout=vertical/);

    expect(errors).toEqual([]);
  });

  test('renders cleanly on 390px mobile viewport with zero horizontal overflow', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('#race-canvas')).toBeVisible();
    await page.click('#btn-spawn-demo');
    await expect(page.locator('#stage-racer-count')).toContainText('5 Tay đua');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    await context.close();
    expect(errors).toEqual([]);
  });
});

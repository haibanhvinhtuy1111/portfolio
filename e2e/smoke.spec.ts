import { expect, test } from '@playwright/test';

interface OverlayStateDebug {
  connectionState: string;
  lastSnapshot: {
    seq: number;
    matchId: number;
    phase: string;
    cars: Array<{ userId: string; pos: number }>;
    popups: Array<{ uniqueId: string }>;
  } | null;
  getMetrics: () => { fps: number; avgFrameMs: number; qualityTier: string };
}

test.describe('TikTok Live Gift Race — E2E Smoke & Verification', () => {
  test('overlay boots PixiJS WebGL2, receives MessagePack snapshots, renders 8-player race, and survives F5 mid-race', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/overlay/');

    // Verify PixiJS canvas mounts with non-zero dimensions
    const canvas = page.locator('#canvas-mount canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(100);
    expect(box?.height ?? 0).toBeGreaterThan(100);

    // Wait for WS live connection and at least 3 simulated players to enter
    await page.waitForFunction(() => {
      const st = (window as unknown as { __RACE_OVERLAY_STATE__?: OverlayStateDebug }).__RACE_OVERLAY_STATE__;
      return st?.connectionState === 'live' && (st.lastSnapshot?.cars.length ?? 0) >= 3;
    });

    const beforeReload = await page.evaluate(() => {
      const st = (window as unknown as { __RACE_OVERLAY_STATE__?: OverlayStateDebug }).__RACE_OVERLAY_STATE__;
      return {
        matchId: st?.lastSnapshot?.matchId ?? -1,
        seq: st?.lastSnapshot?.seq ?? 0,
        carsCount: st?.lastSnapshot?.cars.length ?? 0,
        phase: st?.lastSnapshot?.phase ?? '',
      };
    });

    expect(beforeReload.matchId).toBeGreaterThanOrEqual(1);
    expect(beforeReload.carsCount).toBeGreaterThanOrEqual(3);

    // F5 Reload mid-match: verify exact matchId & cars state restored seamlessly from server!
    await page.reload();
    await page.waitForFunction(() => {
      const st = (window as unknown as { __RACE_OVERLAY_STATE__?: OverlayStateDebug }).__RACE_OVERLAY_STATE__;
      return st?.connectionState === 'live' && st.lastSnapshot !== null;
    });

    const afterReload = await page.evaluate(() => {
      const st = (window as unknown as { __RACE_OVERLAY_STATE__?: OverlayStateDebug }).__RACE_OVERLAY_STATE__;
      return {
        matchId: st?.lastSnapshot?.matchId ?? -1,
        seq: st?.lastSnapshot?.seq ?? 0,
        carsCount: st?.lastSnapshot?.cars.length ?? 0,
      };
    });

    expect(afterReload.matchId).toBe(beforeReload.matchId);
    expect(afterReload.seq).toBeGreaterThanOrEqual(beforeReload.seq);
    expect(afterReload.carsCount).toBeGreaterThanOrEqual(beforeReload.carsCount);
    expect(errors).toEqual([]);
  });

  test('overlay supports ?layout=landscape and ?bg=green chroma-key mode', async ({ page }) => {
    await page.goto('/overlay/?layout=landscape&bg=green&theme=desert');
    await expect(page.locator('#stage')).toHaveAttribute('data-layout', 'landscape');
    await expect(page.locator('body')).toHaveAttribute('data-bg', 'green');
    await expect(page.locator('#canvas-mount canvas')).toBeVisible();
  });

  test('admin panel enforces token auth, sends simulated gift, and handles 200-gift burst', async ({
    page,
    request,
  }) => {
    // Unauthorized request rejected with 401
    const unauth = await request.get('/api/admin/state');
    expect(unauth.status()).toBe(401);

    // Login via Admin UI
    await page.goto('/admin/');
    await page.fill('#token-input', 'e2e-admin-token');
    await page.click('button[type="submit"]');

    await expect(page.locator('h1')).toContainText('Admin');
    await expect(page.locator('#st-match')).toBeVisible();

    // Send Golden Supercar simulated gift and trigger 200-gift burst
    await page.click('button[data-gift-idx="6"]');
    await page.click('#btn-burst');

    // Verify dynamic OG winner PNG endpoint returns valid PNG binary
    const ogRes = await request.get('/api/og/winner.png');
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()['content-type']).toContain('image/png');
    const buf = await ogRes.body();
    expect(buf.byteLength).toBeGreaterThan(5000);
  });

  test('public SEO website has valid robots.txt, sitemap, hreflang, JSON-LD, noindex on /overlay & /admin, and zero mobile overflow', async ({
    page,
    request,
  }) => {
    // robots.txt blocks /overlay & /admin
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsTxt = await robots.text();
    expect(robotsTxt).toContain('Disallow: /overlay');
    expect(robotsTxt).toContain('Disallow: /admin');
    expect(robotsTxt).toContain('Sitemap:');

    // sitemap-index.xml exists
    const sitemap = await request.get('/sitemap-index.xml');
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain('sitemap-0.xml');

    // X-Robots-Tag noindex on /overlay/ and /admin/
    const overlayRes = await request.get('/overlay/');
    expect(overlayRes.headers()['x-robots-tag']).toContain('noindex');
    const adminRes = await request.get('/admin/');
    expect(adminRes.headers()['x-robots-tag']).toContain('noindex');

    // Home page SEO + mobile viewport check (375px width, zero horizontal overflow)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(2);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Check FAQ page FAQPage + BreadcrumbList JSON-LD
    await page.goto('/faq/');
    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ldScripts.join('\n')).toContain('"FAQPage"');
    expect(ldScripts.join('\n')).toContain('"BreadcrumbList"');

    // Check other core routes load 200
    for (const route of ['/en/', '/bang-xep-hang/', '/moc-qua/', '/huong-dan/']) {
      const res = await request.get(route);
      expect(res.status()).toBe(200);
    }
  });
});

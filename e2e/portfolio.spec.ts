import { expect, test } from '@playwright/test';

test.describe('Portfolio E2E Verification', () => {
  test('switches cleanly across VI, EN, and ZH locales and updates html[lang]', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phạm Ngọc Hải');

    await page.locator('#lang-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.hero-role')).toContainText('Software Engineering & SMT');

    await page.locator('#lang-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
    await expect(page.locator('.hero-role')).toContainText('软件工程与 SMT');
    await expect(page.locator('#download-cv-btn')).toContainText('导出 / 打印简历');

    await page.locator('#lang-vi').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  });

  test('filters projects, opens Case Study drawer, and navigates with keyboard', async ({ page }) => {
    await page.goto('/');

    await page.locator('#filter-automation').click();
    await expect(page.locator('#projects .project-card')).toHaveCount(1);

    await page.locator('#filter-all').click();
    await expect(page.locator('#projects .project-card')).toHaveCount(5);

    await page.locator('#projects .project-detail-btn').first().click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('#case-drawer-title')).toContainText('Chấm Công');

    await page.keyboard.press('ArrowRight');
    await expect(drawer.locator('#case-drawer-title')).toContainText('Dobest Salary Pro');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });

  test('reconciles SMT BOM via inline stock edit and CSV file upload', async ({ page }) => {
    await page.goto('/');
    await page.locator('#smt-lab').scrollIntoViewIfNeeded();

    // Default BOM has 1 shortage (USB-C-16P-SMD: 1140 vs 1218 needed)
    const usbcInput = page.getByLabel(/USB-C-16P-SMD/);
    await usbcInput.fill('3000');
    await expect(page.locator('.kpi-num').nth(3)).toHaveText('0');
    await expect(page.locator('.coverage-row')).toHaveCount(6);

    // Upload a custom CSV BOM directly through the hidden file input
    const customCsv = [
      'PartNumber,Description,Package,FeederSlot,QtyPerBoard,OnHandQty,ReelSize',
      'RES-0402-1K,RES 1K OHM 1%,0402,F-01,2,5000,10000',
      'IC-TEST-QFN,TEST CONTROLLER,QFN-32,F-09,1,600,1000',
    ].join('\n');

    await page.locator('#bom-csv-input').setInputFiles({
      name: 'custom-wo.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(customCsv, 'utf-8'),
    });

    await expect(page.locator('.bom-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.coverage-row')).toHaveCount(2);
    await expect(page.locator('.workbench-meta')).toContainText('CUSTOM-WO');

    await page.locator('#bom-reset-btn').click();
    await expect(page.locator('.bom-table tbody tr')).toHaveCount(6);
  });

  test('opens Engineering Note reader drawer and Command Palette', async ({ page }) => {
    await page.goto('/');

    await page.locator('#notes .project-detail-btn').first().click();
    const noteDialog = page.getByRole('dialog');
    await expect(noteDialog).toBeVisible();
    await expect(noteDialog.locator('#note-drawer-title')).toContainText('BOM SMT');
    await page.keyboard.press('Escape');
    await expect(noteDialog).toBeHidden();

    await page.locator('#command-palette-trigger').click();
    const palette = page.getByRole('dialog');
    await expect(palette).toBeVisible();
    await palette.locator('input').fill('中文');
    await expect(palette.getByRole('option').first()).toContainText('简体中文');
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('validates serverless contact form inputs cleanly', async ({ page }) => {
    await page.goto('/');
    await page.locator('#contact').scrollIntoViewIfNeeded();

    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('.form-error')).toHaveCount(3);
  });

  test('maintains zero horizontal overflow on 390px mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);

    await page.locator('#mobile-menu-btn').click();
    await expect(page.locator('#mobile-nav-drawer')).toBeVisible();
  });
});

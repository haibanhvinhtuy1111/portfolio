import { expect, test } from '@playwright/test';

test.describe('Portfolio v4.0 World-Class E2E Verification', () => {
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

  test('interacts with 3D PCB modes, inline stock edits, CSV upload, and Rust/WASM 250k benchmark', async ({ page }) => {
    await page.goto('/');
    await page.locator('#smt-lab').scrollIntoViewIfNeeded();

    // Wait for lazy-loaded 3D PCB stage and switch inspection modes
    await expect(page.locator('#pcb-mode-xray')).toBeVisible();
    await page.locator('#pcb-mode-xray').click();
    await expect(page.locator('#pcb-mode-xray')).toHaveAttribute('aria-selected', 'true');
    await page.locator('#pcb-mode-pickplace').click();
    await expect(page.locator('#pcb-mode-pickplace')).toHaveAttribute('aria-selected', 'true');
    await page.locator('#pcb-mode-assembly').click();

    // Edit USB-C on-hand stock inline -> shortage drops to 0
    const usbcInput = page.getByLabel(/USB-C-16P-SMD/);
    await usbcInput.fill('3000');
    await expect(page.locator('.kpi-num').nth(3)).toHaveText('0');
    await expect(page.locator('.coverage-row')).toHaveCount(6);

    // Upload custom CSV BOM file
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
    await page.locator('#bom-reset-btn').click();
    await expect(page.locator('.bom-table tbody tr')).toHaveCount(6);

    // Run real Rust WebAssembly 250,000-line benchmark in Web Worker
    await page.locator('#lab-tab-wasm').click();
    await page.locator('#run-wasm-bench-btn').click();
    await expect(page.locator('#wasm-bench-results')).toBeVisible();
    await expect(page.locator('#wasm-bench-results')).toContainText('100% EXACT');
  });

  test('opens AI Engineering Twin, Workstation Terminal, and Tailored A4 CV Studio', async ({ page }) => {
    await page.goto('/');

    // 1. AI Engineering Twin grounded answer
    await page.locator('#ai-twin-trigger').click();
    const aiDialog = page.getByRole('dialog');
    await expect(aiDialog.locator('#ai-twin-title')).toBeVisible();
    await aiDialog.locator('.ai-starter-btn').first().click();
    await expect(aiDialog.locator('.ai-bubble--assistant')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(aiDialog).toBeHidden();

    // 2. Workstation Terminal live SMT shell command
    await page.locator('#terminal-trigger').click();
    const termDialog = page.getByRole('dialog');
    await expect(termDialog.locator('#terminal-input')).toBeVisible();
    await termDialog.locator('#terminal-input').fill('smt --qty 1500');
    await termDialog.locator('#terminal-input').press('Enter');
    await expect(termDialog.locator('.terminal-output')).toContainText('Build: 1500 pcs');
    await page.keyboard.press('Escape');
    await expect(termDialog).toBeHidden();

    // 3. Tailored A4 CV Studio track switch
    await page.locator('#download-cv-btn').click();
    const cvDialog = page.getByRole('dialog');
    await expect(cvDialog.locator('#cv-studio-title')).toBeVisible();
    await cvDialog.locator('#cv-track-smt').click();
    await expect(cvDialog.locator('#cv-track-smt')).toHaveAttribute('aria-selected', 'true');
    await expect(cvDialog.locator('.cv-a4-sheet')).toContainText('Phạm Ngọc Hải');
    await page.keyboard.press('Escape');
    await expect(cvDialog).toBeHidden();
  });

  test('opens Engineering Note reader, Command Palette, and validates contact form', async ({ page }) => {
    await page.goto('/');

    await page.locator('#notes .project-detail-btn').first().click();
    const noteDialog = page.getByRole('dialog');
    await expect(noteDialog.locator('#note-drawer-title')).toContainText('BOM SMT');
    await page.keyboard.press('Escape');

    await page.locator('#command-palette-trigger').click();
    const palette = page.getByRole('dialog');
    await palette.locator('input').fill('Terminal');
    await expect(palette.getByRole('option').first()).toContainText('Terminal');
    await page.keyboard.press('Escape');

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

const { test, expect } = require('@playwright/test');

test('страница запускается и имеет русскую локализацию', async ({ page }) => {
  const pageErrors = [];
  const failedLocalResponses = [];

  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith('http://127.0.0.1:4173/') && response.status() >= 400) {
      failedLocalResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/RUNIC\.SYS/i);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#tab-studio')).toBeVisible();
  await expect(page.locator('#versionSelect')).toBeVisible();
  await expect(page.locator('#loaderSelect')).toBeVisible();
  await expect(page.locator('#modsList')).toBeVisible();

  expect(failedLocalResponses, 'Локальные файлы не должны отвечать ошибкой').toEqual([]);
  expect(pageErrors, 'Не должно быть необработанных ошибок JavaScript').toEqual([]);
});

test('основная компоновка не создаёт горизонтальную прокрутку', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth
  }));

  expect(
    dimensions.document,
    `Горизонтальное переполнение: viewport=${dimensions.viewport}px, document=${dimensions.document}px`
  ).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('навигация и основные элементы доступны для нажатия', async ({ page }) => {
  await page.goto('/');
  const nav = page.locator('.nav-links .nav-link');
  await expect(nav).toHaveCount(3);
  await expect(page.getByRole('button', { name: /Студия сборки/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /ИИ-Лаборатория/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Хаб лаунчеров/ })).toBeVisible();
});

test('мобильная ИИ-лаборатория располагает элементы вертикально', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();
  await expect(page.locator('#tab-ailab')).toBeVisible();

  const controls = page.locator('#tab-ailab .controls-row:visible').first();
  await expect(controls).toBeVisible();
  const layout = await controls.evaluate(container => {
    const parent = container.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const boxes = Array.from(container.children)
      .filter(el => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      })
      .map(el => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width };
      });
    return {
      parent: { left: parent.left, right: parent.right, width: parent.width },
      viewportWidth,
      boxes
    };
  });

  expect(layout.boxes.length).toBeGreaterThanOrEqual(3);
  for (let i = 1; i < layout.boxes.length; i++) {
    expect(layout.boxes[i].top).toBeGreaterThanOrEqual(layout.boxes[i - 1].bottom - 1);
  }
  expect(layout.parent.left).toBeGreaterThanOrEqual(-1);
  expect(layout.parent.right).toBeLessThanOrEqual(layout.viewportWidth + 1);
  for (const box of layout.boxes) {
    expect(box.width).toBeGreaterThan(0);
    expect(box.left).toBeGreaterThanOrEqual(layout.parent.left - 1);
    expect(box.right).toBeLessThanOrEqual(layout.parent.right + 1);
  }
});

test('мобильная навигация находится в шапке и все разделы доступны', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.locator('.nav-links');
  await expect(nav.locator('.nav-link')).toHaveCount(3);
  await expect(nav).toHaveCSS('position', 'static');
  for (const tab of ['studio', 'ailab', 'hub']) {
    await nav.locator(`[data-tab="${tab}"]`).click();
    await expect(page.locator(`#tab-${tab}`)).toBeVisible();
    await expect(nav.locator(`[data-tab="${tab}"]`)).toHaveClass(/active/);
    await expect(page.locator('#sysStatus')).toHaveText(/READY$/);
  }
});

test('мобильное переключение не включает canvas-оверлей и тяжёлую сборку', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const overlay = page.locator('#runicTransitionCanvas');
  await page.locator('.nav-link[data-tab="hub"]').click();
  await expect(page.locator('#tab-hub')).toBeVisible();
  await expect(page.locator('#tab-studio')).toBeHidden();
  await expect(overlay).toHaveCSS('display', 'none');
  await expect(page.locator('#sysStatus')).toHaveText('SYS // READY');
});

test('основные мобильные кнопки имеют удобную высоту для касания', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const buttons = page.locator('#tab-studio .btn, #projectTypeTabs .tab-btn, .nav-links .nav-link');
  const count = await buttons.count();

  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (await button.isVisible()) {
      const box = await button.boundingBox();
      expect(box.height, `Кнопка ${i} ниже 40px`).toBeGreaterThanOrEqual(40);
    }
  }
});


test('мобильная навигация остаётся внутри шапки и не перекрывает контент', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.locator('.nav-links');
  const header = page.locator('.navbar');
  const navBox = await nav.boundingBox();
  const headerBox = await header.boundingBox();
  const position = await nav.evaluate(el => getComputedStyle(el).position);
  expect(position).toBe('static');
  expect(navBox.y).toBeGreaterThanOrEqual(headerBox.y);
  expect(navBox.y + navBox.height).toBeLessThanOrEqual(headerBox.y + headerBox.height + 1);
  expect(navBox.width).toBeLessThanOrEqual(390);
});

test('мобильное переключение вкладок работает последовательно', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();
  await expect(page.locator('#tab-ailab')).toBeVisible();
  await expect(page.locator('#tab-studio')).toBeHidden();
  await expect(page.locator('#sysStatus')).toHaveText('SYS // READY');
  await page.locator('.nav-link[data-tab="hub"]').click();
  await expect(page.locator('#tab-hub')).toBeVisible();
  await expect(page.locator('#tab-ailab')).toBeHidden();
  await expect(page.locator('#sysStatus')).toHaveText('SYS // READY');
  await page.locator('.nav-link[data-tab="studio"]').click();
  await expect(page.locator('#sysStatus')).toContainText('READY', { timeout: 15000 });
  await expect(page.locator('#tab-studio')).toBeVisible();
  await expect(page.locator('#sysStatus')).toHaveText('SYS // READY');
});


test('добавление и удаление мода синхронизирует состав сборки и экспорт', async ({ page }) => {
  await page.goto('/');
  // Sodium targets Fabric; the default profile uses NeoForge, where Sodium is not a valid search result.
  await page.locator('#loaderSelect').selectOption('fabric');
  await page.locator('#searchInput').fill('Sodium');

  const sodiumCard = page.locator('#modsList .mod-card').filter({ hasText: 'Sodium' }).first();
  await expect(sodiumCard).toBeVisible({ timeout: 15000 });
  await sodiumCard.locator('button[data-toggle-id]').click();

  await expect(page.locator('#selectedChips .mod-chip')).toHaveCount(1);
  const selectedName = (await page.locator('#selectedChips .mod-chip').innerText()).replace('×', '').trim();

  await page.locator('.nav-link[data-tab="hub"]').click();
  await expect(page.locator('#tab-hub')).toBeVisible();
  await expect(page.locator('#sysStatus')).toContainText('READY', { timeout: 15000 });
  await page.locator('#tab-hub button').filter({ hasText: 'Modrinth JSON' }).click();

  const preview = page.locator('#exportPreviewBox');
  await expect(preview).toHaveAttribute('data-format', 'mrpack');
  await expect.poll(async () => {
    try {
      const value = await preview.inputValue();
      const parsed = JSON.parse(value);
      return parsed.formatVersion === 1 && Array.isArray(parsed.files) && parsed.files.length >= 1;
    } catch {
      return false;
    }
  }, { timeout: 10000 }).toBe(true);

  const parsed = JSON.parse(await preview.inputValue());
  expect(parsed.formatVersion).toBe(1);
  expect(parsed.game).toBe('minecraft');
  expect(parsed.files.length).toBeGreaterThanOrEqual(1);
  expect(parsed.files[0].path).toContain('/');

  await page.locator('.nav-link[data-tab="studio"]').click();
  await expect(page.locator('#tab-studio')).toBeVisible();
  const removeButton = page.locator('#selectedChips button[data-remove-id]');
  await expect(removeButton).toHaveCount(1);
  await removeButton.evaluate(button => button.click());

  await expect(page.locator('#selectedChips .mod-chip')).toHaveCount(0);
  await expect(page.locator('#countMetric')).toHaveText('0');
  expect(selectedName.length).toBeGreaterThan(0);
});

test('ИИ-лаборатория использует свободный запрос и не показывает сценарные пресеты', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();
  await expect(page.locator('#tab-ailab')).toBeVisible();
  await expect(page.locator('#aiPromptInput')).toBeVisible();
  await expect(page.locator('#aiCloudUrlInput')).toHaveValue('https://rynic-sys-prew.sin-marsaop.workers.dev');
  await expect(page.locator('#tab-ailab button[onclick*="RunicAI?.ask(document.getElementById(\\'aiPromptInput\\').value)"]')).toHaveCount(1);
  await expect(page.locator('#aiLabOutput')).toContainText('свободный запрос');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
});


import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { availableColors, colors, presets, roleLabels, roleNames } from '../src/themes';

const appUrl = pathToFileURL(resolve('dist', 'index.html')).href;
test.beforeEach(async ({ page }) => {
  await page.goto(appUrl);
});

test('writes both rich HTML and readable text to the browser clipboard', async ({ page, context }) => {
  const origin = 'https://newsletter.test';
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await page.route(`${origin}/`, route => route.fulfill({ path: resolve('dist', 'index.html'), contentType: 'text/html' }));
  await page.goto(origin);
  await page.getByLabel('Email subject').fill('Enter this separately');
  await page.getByRole('button', { name: /A note to our community/ }).click();
  await page.getByLabel('Story text', { exact: true }).fill('**Real clipboard** and [read more](https://example.com/news)');
  await page.getByRole('button', { name: 'Copy message', exact: true }).click();
  await expect(page.getByText(/Message copied/)).toBeVisible();
  const clipboard = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return {
      types: item.types,
      html: await (await item.getType('text/html')).text(),
      text: await (await item.getType('text/plain')).text(),
    };
  });
  expect(clipboard.types).toEqual(expect.arrayContaining(['text/html', 'text/plain']));
  expect(clipboard.html).toContain('<strong>Real clipboard</strong>');
  expect(clipboard.html).toContain('href="https://example.com/news"');
  expect(clipboard.html).not.toContain('Content editor');
  expect(clipboard.text).toContain('Real clipboard and read more (https://example.com/news)');
  expect(clipboard.text).not.toContain('Enter this separately');
});

test('selects only the rendered message for manual Gmail copying when clipboard access fails', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  });
  await page.getByRole('button', { name: /A note to our community/ }).click();
  await page.getByLabel('Story text', { exact: true }).fill('**Gmail copy check** and [our link](https://example.com/news)');
  await page.getByRole('button', { name: 'Copy message', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy message manually' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Copy failed.');
  const frame = page.frameLocator('iframe[title="Message for manual copying"]');
  await expect(frame.getByText('Gmail copy check', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Select message', exact: true }).click();
  const selected = await frame.locator('body').evaluate(body => ({
    text: body.ownerDocument.getSelection()?.toString(),
    focused: body.ownerDocument.hasFocus(),
  }));
  expect(selected.text).toContain('Gmail copy check');
  expect(selected.text).toContain('Your team at Microsoft');
  expect(selected.text).not.toMatch(/Copy message|Newsletter Studio|Content editor/);
  expect(selected.focused).toBe(true);
  await dialog.getByText('Plain-text alternative', { exact: true }).click();
  const text = dialog.getByLabel('Plain-text message');
  await text.focus();
  expect(await text.evaluate(el => el instanceof HTMLTextAreaElement && el.selectionEnd === el.value.length && el.selectionStart === 0)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByLabel('Story text', { exact: true })).toHaveValue('**Gmail copy check** and [our link](https://example.com/news)');
});

test('runs offline from one file, previews edits, and persists the current draft', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const external: string[] = [];
  page.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url()); });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Newsletter Studio' })).toBeVisible();
  await page.getByRole('button', { name: /Dimensional Calm/ }).click();
  await page.getByLabel('Email subject', { exact: true }).fill('Community update 🌍');
  await page.getByRole('button', { name: /Header The opening/ }).click();
  await page.getByLabel('Newsletter title').fill('Together, a little further.');
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Together, a little further.' })).toBeVisible();
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Email subject')).toHaveValue('Community update 🌍');
  await expect(page.getByRole('button', { name: /Dimensional Calm/ })).toHaveAttribute('aria-pressed', 'true');
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'test-results/newsletter-desktop.png', fullPage: true });
});

test('scrolls side-by-side panels independently and keeps the full preview width accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: '+ Story', exact: true }).click();
  await page.getByRole('button', { name: /Theme & settings/ }).click();
  await page.getByText('Fine-tune newsletter colors', { exact: true }).click();
  const outline = page.getByRole('complementary', { name: 'Newsletter structure' });
  const editor = page.getByRole('region', { name: 'Content editor' });
  const stage = page.locator('.preview-stage');
  const frame = page.getByTitle('Newsletter email preview');
  await expect(page.locator('.preview-footer, .preview-caveat')).toHaveCount(0);
  await expect(page.frameLocator('iframe').locator('#email-footer')).toHaveCount(1);
  expect(await page.evaluate(() => ({
    vertical: document.documentElement.scrollHeight > innerHeight,
    horizontal: document.documentElement.scrollWidth > innerWidth,
  }))).toEqual({ vertical: false, horizontal: false });
  expect(await outline.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  expect(await editor.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await outline.evaluate(el => { el.scrollTop = 0; });
  await editor.evaluate(el => { el.scrollTop = 0; });
  await outline.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await outline.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await editor.evaluate(el => el.scrollTop)).toBe(0);
  await editor.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await editor.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await stage.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await frame.evaluate(el => Math.round(el.getBoundingClientRect().width))).toBe(686);
  await stage.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  expect(await stage.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  expect(await stage.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  const editorScroll = await editor.evaluate(el => el.scrollTop);
  await frame.evaluate(el => { (el as HTMLIFrameElement).contentWindow!.scrollTo(0, 1000); });
  expect(await frame.evaluate(el => (el as HTMLIFrameElement).contentWindow!.scrollY)).toBeGreaterThan(0);
  expect(await editor.evaluate(el => el.scrollTop)).toBe(editorScroll);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.screenshot({ path: 'test-results\\newsletter-independent-scrolling.png' });
  await page.setViewportSize({ width: 1800, height: 1000 });
  expect(await stage.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const stageBox = await stage.boundingBox(), emailBox = await page.locator('.email-frame').boundingBox();
  if (!stageBox || !emailBox) throw new Error('Missing preview geometry');
  expect(Math.abs(emailBox.x + emailBox.width / 2 - stageBox.x - stageBox.width / 2)).toBeLessThan(1);
});

test('downloads portable JSON, matching HTML, and a multipart Outlook email', async ({ page }) => {
  await page.getByLabel('Email subject').fill('Export example');
  const jsonDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save JSON', exact: true }).click();
  const json = await jsonDownload;
  expect(json.suggestedFilename()).toBe('Export example.json');
  const jsonPath = await json.path();
  if (!jsonPath) throw new Error('No JSON download file');
  const doc = JSON.parse(await readFile(jsonPath, 'utf8'));
  expect(doc.version).toBe(1);
  expect(doc.sections).toHaveLength(4);
  const htmlDownload = page.waitForEvent('download');
  await page.getByText('About Outlook export', { exact: true }).click();
  await page.getByRole('button', { name: 'Download email HTML', exact: true }).click();
  const htmlPath = await (await htmlDownload).path();
  if (!htmlPath) throw new Error('No HTML download file');
  const html = await readFile(htmlPath, 'utf8');
  expect(html).toBe(await page.getByTitle('Newsletter email preview').getAttribute('srcdoc'));
  const emlDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export to Outlook/ }).click();
  const eml = await emlDownload;
  expect(eml.suggestedFilename()).toBe('Export example.eml');
  const emlPath = await eml.path();
  if (!emlPath) throw new Error('No EML download file');
  const mime = await readFile(emlPath, 'utf8');
  expect(mime).toContain('X-Unsent: 1\r\n');
  expect(mime).toContain('multipart/alternative;');
  const encoded = mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/)?.[1];
  if (!encoded) throw new Error('No HTML MIME part');
  expect(Buffer.from(encoded, 'base64').toString('utf8').replace(/\r\n/g, '\n')).toBe(html);
});

test('rejects invalid imports, confirms replacements, and safely renders HTML-like text', async ({ page }) => {
  const original = await page.getByLabel('Email subject').inputValue();
  await page.getByLabel('Import newsletter JSON').setInputFiles({
    name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":99}'),
  });
  await expect(page.getByRole('alert')).toContainText('Import failed');
  await expect(page.getByLabel('Email subject')).toHaveValue(original);
  const downloadWait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save JSON', exact: true }).click();
  const path = await (await downloadWait).path();
  if (!path) throw new Error('No sample JSON');
  const doc = JSON.parse(await readFile(path, 'utf8'));
  doc.subject = 'Imported newsletter';
  doc.header.title = '<img src=x onerror=alert(1)>';
  doc.sections[0].id = 'header';
  await page.getByLabel('Import newsletter JSON').setInputFiles({
    name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByLabel('Email subject')).toHaveValue(original);
  await page.getByLabel('Import newsletter JSON').setInputFiles({
    name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByRole('button', { name: 'Replace with import' }).click();
  await expect(page.getByLabel('Email subject')).toHaveValue('Imported newsletter');
  await expect(page.frameLocator('iframe').getByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  await expect(page.frameLocator('iframe').locator('img,script')).toHaveCount(0);
  await page.getByRole('button', { name: /A note to our community/ }).click();
  await expect(page.getByLabel('Story text', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Newsletter title')).toHaveCount(0);
});

test('supports maximum grids, destructive resize cancellation, and narrow-screen editing', async ({ page }) => {
  await page.getByRole('button', { name: /The month in numbers/ }).click();
  await page.getByLabel('Rows', { exact: true }).selectOption('8');
  await page.getByLabel('Columns', { exact: true }).selectOption('4');
  await page.getByRole('group', { name: 'Metric 1', exact: true }).getByLabel('Label', { exact: true }).fill('LongUnbrokenText'.repeat(12));
  await expect(page.getByRole('group', { name: 'Metric 32', exact: true })).toBeVisible();
  const preview = page.frameLocator('iframe');
  await expect(preview.locator('td.stack-cell')).toHaveCount(34);
  expect(await preview.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByLabel('Columns', { exact: true }).selectOption('1');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Rows', { exact: true }).selectOption('1');
  await expect(page.getByRole('dialog')).toContainText('2 populated card(s)');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('8');
  await page.getByLabel('Rows', { exact: true }).selectOption('1');
  await page.getByRole('button', { name: 'Resize and delete' }).click();
  await expect(page.getByRole('group', { name: 'Metric 1', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Metric 2', exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Preview email', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Preview email', exact: true }).click();
  await expect(page.getByTitle('Newsletter email preview')).toBeVisible();
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  const metrics = preview.locator('td.stack-cell').first();
  expect(await metrics.evaluate(el => getComputedStyle(el).display)).toBe('block');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/newsletter-mobile.png', fullPage: true });
});

test('sizes every metric to the tallest card across rows and updates after editing', async ({ page }) => {
  await page.getByRole('button', { name: /The month in numbers/ }).click();
  await page.getByLabel('Rows', { exact: true }).selectOption('2');
  await page.getByLabel('Columns', { exact: true }).selectOption('2');
  const last = page.getByRole('group', { name: 'Metric 4', exact: true });
  const detail = last.getByRole('textbox', { name: 'Supporting text', exact: true });
  await last.getByLabel('Value', { exact: true }).fill('128');
  await last.getByLabel('Label', { exact: true }).fill('A metric with more context');
  await detail.fill('Extra supporting context that wraps onto several lines. '.repeat(5));
  const preview = page.frameLocator('iframe');
  const cards = preview.getByRole('heading', { name: 'The month in numbers', exact: true })
    .locator('..').locator('.stack-cell > table');
  async function equalHeight() {
    const heights = await cards.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().height));
    expect(heights).toHaveLength(4);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
    return heights[0];
  }
  const tallHeight = await equalHeight();
  await detail.fill('Short supporting text.');
  await expect.poll(equalHeight).toBeLessThan(tallHeight);

  const htmlWait = page.waitForEvent('download');
  await page.getByRole('button', { name: /Theme & settings/ }).click();
  await page.getByText('About Outlook export', { exact: true }).click();
  await page.getByRole('button', { name: 'Download email HTML', exact: true }).click();
  const htmlPath = await (await htmlWait).path();
  if (!htmlPath) throw new Error('No exported newsletter HTML');
  const html = await readFile(htmlPath, 'utf8');
  expect(html).toBe(await page.getByTitle('Newsletter email preview').getAttribute('srcdoc'));
  const heights = [...html.matchAll(/class="metric-card[^"]*" height="(\d+)"/g)].map(match => Number(match[1]));
  expect(heights).toHaveLength(4);
  expect(new Set(heights).size).toBe(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Preview email', exact: true }).click();
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await equalHeight();
  await page.screenshot({ path: 'test-results/newsletter-equal-metrics.png', fullPage: true });
});

for (const columns of [1, 2, 3, 4]) {
  test(`equalizes ${columns}-column metrics without clipping wrapped or formatted content`, async ({ page }) => {
    await page.getByRole('button', { name: '+ Metrics', exact: true }).click();
    await page.getByLabel('Section title').fill('Equal-height metrics');
    await page.getByLabel('Rows', { exact: true }).selectOption('2');
    await page.getByLabel('Columns', { exact: true }).selectOption(String(columns));
    const first = page.getByRole('group', { name: 'Metric 1', exact: true });
    await first.getByLabel('Value', { exact: true }).fill('24');
    const last = page.getByRole('group', { name: `Metric ${columns * 2}`, exact: true });
    await last.getByLabel('Value', { exact: true }).fill('12345678901234567890');
    await last.getByLabel('Label', { exact: true }).fill('An intentionally longer metric label');
    await last.getByRole('textbox', { name: 'Supporting text', exact: true }).fill(
      '**More context** for the last metric.\n\n- A longer bullet that wraps across multiple lines in a narrow card.\n- [Read more](https://example.com)'
    );
    const cards = page.frameLocator('iframe').getByRole('heading', { name: 'Equal-height metrics', exact: true })
      .locator('..').locator('.metric-card');
    async function sizes() {
      return cards.evaluateAll(elements => elements.map(el => {
        const height = el.getBoundingClientRect().height;
        const clone = el.cloneNode(true) as HTMLTableElement;
        clone.removeAttribute('height');
        clone.style.setProperty('height', 'auto', 'important');
        el.parentElement!.append(clone);
        const naturalHeight = clone.getBoundingClientRect().height;
        clone.remove();
        return { height, naturalHeight };
      }));
    }
    async function assertEqualAndUnclipped() {
      const measurements = await sizes();
      expect(measurements).toHaveLength(columns * 2);
      expect(Math.max(...measurements.map(card => card.height)) - Math.min(...measurements.map(card => card.height))).toBeLessThan(1);
      for (const card of measurements) expect(card.height + 1).toBeGreaterThanOrEqual(card.naturalHeight);
      return measurements;
    }
    const desktop = await assertEqualAndUnclipped();
    expect(Math.abs(desktop[0].height - Math.max(...desktop.map(card => card.naturalHeight)))).toBeLessThan(1);
    await page.locator('.email-frame').evaluate((el: HTMLElement) => { el.style.width = '580px'; });
    await assertEqualAndUnclipped();
    await page.locator('.email-frame').evaluate((el: HTMLElement) => { el.style.width = ''; });
    await page.getByRole('button', { name: 'Mobile', exact: true }).click();
    await assertEqualAndUnclipped();
  });
}

test('keeps interface dark mode separate from newsletter palettes and respects explicit light mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(appUrl);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: /Human Warm/ })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/newsletter-dark.png', fullPage: true });
  await page.goto(`${appUrl}?scoutTheme=light`);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('uploads local header/footer images, preserves full-height/flush-right layout, and exports portable assets', async ({ page, context }) => {
  await context.setOffline(true);
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600; canvas.height = 1000;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#225B62'; ctx.fillRect(0, 0, 600, 1000);
    ctx.fillStyle = '#B9DCD2'; ctx.fillRect(0, 450, 600, 100);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const upload = { name: 'desktop-photo.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') };
  await page.getByRole('button', { name: /Header The opening/ }).click();
  await page.getByLabel('Header image file', { exact: true }).setInputFiles(upload);
  await expect(page.getByLabel('Header image alt text')).toBeVisible();
  await page.getByLabel('Header image alt text').fill('Community landscape');
  const preview = page.frameLocator('iframe');
  await expect(preview.locator('.header-image')).toHaveAttribute('aria-label', 'Community landscape');
  const fullHeight = async () => {
    const geometry = await preview.locator('#email-header').evaluate(el => {
      const image = el.querySelector('.header-image')!.getBoundingClientRect();
      const photo = el.querySelector('.header-image img')!.getBoundingClientRect();
      const header = el.getBoundingClientRect();
      const text = el.querySelector('.header-text')!.getBoundingClientRect();
      return { headerHeight: header.height, imageHeight: image.height, imageWidth: image.width, photoHeight: photo.height, photoWidth: photo.width, top: image.top - header.top, left: image.left - header.left, imageRight: image.right, textLeft: text.left };
    });
    expect(geometry.imageHeight).toBeCloseTo(geometry.headerHeight, 0);
    expect(geometry.photoHeight).toBeCloseTo(geometry.imageHeight, 0);
    expect(geometry.photoWidth).toBeCloseTo(geometry.imageWidth, 0);
    expect(geometry.top).toBeCloseTo(0, 0);
    expect(geometry.left).toBeCloseTo(0, 0);
    expect(geometry.imageRight).toBeCloseTo(geometry.textLeft, 0);
    if (page.viewportSize()!.width > 980) {
      expect(geometry.imageWidth).toBeCloseTo(160, 0);
      const source = await page.getByTitle('Newsletter email preview').getAttribute('srcdoc');
      const vmlHeight = Number(source?.match(/<v:rect[^>]*height:(\d+)px/)?.[1]);
      expect(Math.abs(vmlHeight - geometry.headerHeight)).toBeLessThan(2);
    }
    return geometry.headerHeight;
  };
  const initialHeight = await fullHeight();
  await page.getByLabel('Subtitle', { exact: true }).fill('A longer header with meaningful text that wraps naturally onto several lines. '.repeat(8));
  await expect.poll(fullHeight).toBeGreaterThan(initialHeight);
  await page.screenshot({ path: 'test-results/newsletter-header-image.png', fullPage: true });

  await page.getByRole('button', { name: /Footer A thoughtful/ }).click();
  await page.getByLabel('Footer image file', { exact: true }).setInputFiles(upload);
  await page.getByLabel('Footer image alt text').fill('Team mark');
  const flushRight = async () => {
    const geometry = await preview.locator('#email-footer').evaluate(el => {
      const footer = el.getBoundingClientRect();
      const image = el.querySelector('img')!.getBoundingClientRect();
      const text = el.querySelector('.footer-text')!.getBoundingClientRect();
      const table = el.closest('table.email-container')!.getBoundingClientRect();
      return { right: image.right, footerRight: footer.right, bodyRight: table.right, imageLeft: image.left, textRight: text.right, ratio: image.height / image.width };
    });
    expect(geometry.right).toBeCloseTo(geometry.footerRight, 0);
    expect(geometry.right).toBeCloseTo(geometry.bodyRight, 0);
    expect(geometry.textRight).toBeLessThanOrEqual(geometry.imageLeft + 1);
    expect(geometry.ratio).toBeCloseTo(1000 / 600, 1);
  };
  await expect(preview.getByRole('img', { name: 'Team mark' })).toBeVisible();
  await flushRight();
  await page.screenshot({ path: 'test-results/newsletter-footer-image.png', fullPage: true });

  const jsonWait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save JSON', exact: true }).click();
  const jsonPath = await (await jsonWait).path();
  if (!jsonPath) throw new Error('No JSON with images');
  const saved = JSON.parse(await readFile(jsonPath, 'utf8'));
  expect(saved.header.image.dataUrl).toMatch(/^data:image\/png;base64,/);
  expect(saved.footer.image.alt).toBe('Team mark');
  const emlWait = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export to Outlook/ }).click();
  const emlPath = await (await emlWait).path();
  if (!emlPath) throw new Error('No EML with images');
  const mime = await readFile(emlPath, 'utf8');
  expect(mime).toContain('Content-Type: multipart/related;');
  for (const slot of ['header', 'footer']) expect(mime).toContain(`Content-ID: <${slot}@newsletter.studio>`);
  const htmlPart = mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/)?.[1];
  if (!htmlPart) throw new Error('No HTML in image-bearing email');
  const emailHtml = Buffer.from(htmlPart, 'base64').toString('utf8');
  expect(emailHtml).toContain('cid:header@newsletter.studio');
  expect(emailHtml).not.toContain('data:image/');
  const attachments = new Map([...mime.matchAll(/Content-Type: (image\/(?:png|jpeg))\r\nContent-Transfer-Encoding: base64\r\nContent-ID: <([^>]+)>\r\nContent-Disposition:[^\r\n]+\r\n\r\n([\s\S]*?)\r\n--/g)]
    .map(match => [match[2], `data:${match[1]};base64,${match[3].replace(/\r\n/g, '')}`]));
  const exported = await context.newPage();
  await exported.setContent(emailHtml.replace(/cid:([^"'()\s<>]+)/g, (_, cid: string) => {
    const dataUrl = attachments.get(cid);
    if (!dataUrl) throw new Error(`Missing embedded image ${cid}`);
    return dataUrl;
  }));
  await exported.locator('.header-image').evaluate((el: HTMLElement) => {
    el.removeAttribute('background');
    el.style.backgroundImage = 'none';
  });
  const exportedHeader = exported.locator('.header-image img');
  await expect(exportedHeader).toBeVisible();
  await expect(exportedHeader).toHaveAttribute('alt', 'Community landscape');
  expect(await exportedHeader.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  await exported.screenshot({ path: 'test-results\\newsletter-eml-header-no-background.png', fullPage: true });
  await exported.close();

  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.frameLocator('iframe').locator('.header-image')).toHaveAttribute('aria-label', 'Community landscape');
  await page.getByRole('button', { name: /Footer A thoughtful/ }).click();
  await expect(page.getByLabel('Footer image alt text')).toHaveValue('Team mark');
  await page.getByLabel('Footer image file', { exact: true }).setInputFiles({
    name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image'),
  });
  await expect(page.getByRole('alert')).toContainText('existing image has not changed');
  await expect(preview.getByRole('img', { name: 'Team mark' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Preview email', exact: true }).click();
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await fullHeight();
  await flushRight();
  expect(await preview.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Edit newsletter', exact: true }).click();
  await page.getByRole('button', { name: 'Remove footer image' }).click();
  await page.getByRole('button', { name: 'Header', exact: true }).click();
  await page.getByRole('button', { name: 'Remove header image' }).click();
  await expect(preview.locator('.header-image,.footer-image')).toHaveCount(0);
  await page.getByLabel('Import newsletter JSON').setInputFiles(jsonPath);
  await page.getByRole('button', { name: 'Replace with import' }).click();
  await page.getByRole('button', { name: 'Preview email', exact: true }).click();
  await expect(preview.locator('.header-image')).toHaveAttribute('aria-label', 'Community landscape');
  await expect(preview.getByRole('img', { name: 'Team mark' })).toBeVisible();
});

test('resizes WebP locally, replaces it with JPEG, and preserves alt text', async ({ page }) => {
  const uploads = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2000; canvas.height = 1000;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#D4EC8E'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    return {
      webp: canvas.toDataURL('image/webp').split(',')[1],
      jpeg: canvas.toDataURL('image/jpeg').split(',')[1],
    };
  });
  await page.getByRole('button', { name: /Footer A thoughtful/ }).click();
  await page.getByLabel('Footer image file', { exact: true }).setInputFiles({
    name: 'logo.webp', mimeType: 'image/webp', buffer: Buffer.from(uploads.webp, 'base64'),
  });
  await page.getByLabel('Footer image alt text').fill('Our community');
  const thumbnail = page.locator('.image-thumbnail');
  await expect(thumbnail).toHaveAttribute('src', /^data:image\/png;base64,/);
  expect(await thumbnail.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1600, 800]);
  await page.getByLabel('Footer image file', { exact: true }).setInputFiles({
    name: 'logo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(uploads.jpeg, 'base64'),
  });
  await expect(thumbnail).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect(page.getByLabel('Footer image alt text')).toHaveValue('Our community');
  expect(await thumbnail.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1600, 800]);
  expect(await thumbnail.evaluate((el: HTMLImageElement) => atob(el.src.split(',')[1]).length)).toBeLessThanOrEqual(512 * 1024);
});

test('edits video thumbnails in all positions and preserves linked assets through JSON, autosave, and EML', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByRole('button', { name: '+ Video/Image', exact: true }).click();
  await page.getByLabel('Section title').fill('Our team on video');
  await page.getByLabel('Redirection URL', { exact: true }).fill('https://example.com/watch?v=team&edition=1');
  await page.getByLabel('Link text', { exact: true }).fill('Watch the highlights');
  await page.getByLabel('Description', { exact: true }).fill('**People making a difference.**\n\nWatch a few highlights from our team and hear what comes next.');
  await expect(page.getByLabel('Rows', { exact: true })).toHaveCount(0);
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600; canvas.height = 900;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#225B62'; ctx.fillRect(0, 0, 1600, 900);
    ctx.fillStyle = '#B9DCD2';
    ctx.beginPath(); ctx.moveTo(720, 300); ctx.lineTo(720, 600); ctx.lineTo(1000, 450); ctx.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Video thumbnail/Image file', { exact: true }).setInputFiles({
    name: 'video-thumbnail.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64'),
  });
  await page.getByLabel('Video thumbnail/Image alt text').fill('Play our team highlights');
  const preview = page.frameLocator('iframe');
  const video = preview.locator('.video-layout');
  await expect(video.getByRole('img', { name: 'Play our team highlights' })).toBeVisible();
  await expect(video.getByRole('link', { name: 'Watch the highlights', exact: true }))
    .toHaveAttribute('href', 'https://example.com/watch?v=team&edition=1');
  await expect(video.getByRole('link', { name: 'Play our team highlights', exact: true }))
    .toHaveAttribute('href', 'https://example.com/watch?v=team&edition=1');
  await context.route('https://example.com/watch?*', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><title>Video destination</title><p>Video destination</p>',
  }));
  for (const name of ['Play our team highlights', 'Watch the highlights']) {
    const popupWait = page.waitForEvent('popup');
    await video.getByRole('link', { name, exact: true }).click();
    const popup = await popupWait;
    await expect(popup).toHaveURL('https://example.com/watch?v=team&edition=1');
    await expect(popup).toHaveTitle('Video destination');
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await popup.close();
    await expect(page).toHaveURL(appUrl);
    await expect(page.getByLabel('Redirection URL', { exact: true })).toHaveValue('https://example.com/watch?v=team&edition=1');
  }

  for (const position of ['left', 'right', 'above']) {
    await page.getByLabel('Video/Image position').selectOption(position);
    await expect(video).toHaveClass(`video-layout video-${position}`);
    const thumbnail = await video.locator('img').boundingBox();
    const copy = await video.locator('.video-copy').boundingBox();
    if (!thumbnail || !copy) throw new Error('Missing video layout geometry');
    if (position === 'left') expect(thumbnail.x + thumbnail.width).toBeLessThanOrEqual(copy.x);
    if (position === 'right') expect(copy.x + copy.width).toBeLessThanOrEqual(thumbnail.x);
    if (position === 'above') expect(thumbnail.y + thumbnail.height).toBeLessThanOrEqual(copy.y);
    expect(thumbnail.width / thumbnail.height).toBeCloseTo(16 / 9, 1);
    await video.screenshot({ path: `test-results\\newsletter-video-${position}.png` });
  }

  const htmlWait = page.waitForEvent('download');
  await page.getByRole('button', { name: /Theme & settings/ }).click();
  await page.getByText('About Outlook export', { exact: true }).click();
  await page.getByRole('button', { name: 'Download email HTML', exact: true }).click();
  const htmlPath = await (await htmlWait).path();
  if (!htmlPath) throw new Error('No video HTML export');
  const html = await readFile(htmlPath, 'utf8');
  expect(html).toBe(await page.getByTitle('Newsletter email preview').getAttribute('srcdoc'));
  expect(html).not.toMatch(/<video|<iframe|<script/);

  const jsonWait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save JSON', exact: true }).click();
  const jsonPath = await (await jsonWait).path();
  if (!jsonPath) throw new Error('No JSON with video');
  const saved = JSON.parse(await readFile(jsonPath, 'utf8'));
  const savedVideo = saved.sections.find((section: { type: string }) => section.type === 'video');
  expect(savedVideo.position).toBe('above');
  expect(savedVideo.thumbnail.alt).toBe('Play our team highlights');
  expect(savedVideo.thumbnail.dataUrl).toMatch(/^data:image\/png;base64,/);

  await page.getByRole('button', { name: /Our team on video.*Video/ }).click();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.getByRole('button', { name: 'Move section up', exact: true }).click();
  await expect(preview.locator('.video-layout')).toHaveCount(2);
  const emlWait = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export to Outlook/ }).click();
  const emlPath = await (await emlWait).path();
  if (!emlPath) throw new Error('No EML with video');
  const mime = await readFile(emlPath, 'utf8');
  const ids = [...mime.matchAll(/Content-ID: <([^>]+)>/g)].map(match => match[1]);
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
  const htmlPart = mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/)?.[1];
  if (!htmlPart) throw new Error('Missing email HTML');
  const emailHtml = Buffer.from(htmlPart, 'base64').toString('utf8');
  for (const cid of ids) expect(emailHtml).toContain(`cid:${cid}`);
  expect(emailHtml).not.toContain('data:image/');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete section', exact: true }).click();

  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Our team on video.*Video/ }).click();
  await expect(page.getByLabel('Video/Image position')).toHaveValue('above');
  await expect(page.getByLabel('Video thumbnail/Image alt text')).toHaveValue('Play our team highlights');
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  for (const position of ['left', 'right', 'above']) {
    await page.getByLabel('Video/Image position').selectOption(position);
    await expect(video).toHaveClass(`video-layout video-${position}`);
    const thumbnail = await video.locator('img').boundingBox();
    const copy = await video.locator('.video-copy').boundingBox();
    if (!thumbnail || !copy) throw new Error('Missing mobile video geometry');
    expect(thumbnail.width).toBeGreaterThan(200);
    if (position === 'right') expect(copy.y + copy.height).toBeLessThanOrEqual(thumbnail.y);
    else expect(thumbnail.y + thumbnail.height).toBeLessThanOrEqual(copy.y);
    expect(await preview.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await video.screenshot({ path: 'test-results\\newsletter-video-mobile.png' });
  await page.getByRole('button', { name: 'Remove video thumbnail/Image', exact: true }).click();
  await expect(video.locator('img')).toHaveCount(0);
  await expect(video.getByRole('link', { name: 'Watch the highlights', exact: true })).toBeVisible();
  await page.getByLabel('Import newsletter JSON').setInputFiles(jsonPath);
  await page.getByRole('button', { name: 'Replace with import', exact: true }).click();
  await expect(video.getByRole('img', { name: 'Play our team highlights' })).toBeVisible();
  await expect(video).toHaveClass('video-layout video-above');
});

test('explains current-theme colors on a second page and returns to the exact control without changing content', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByLabel('Email subject').fill('Color guide draft');
  await page.getByRole('button', { name: /Dimensional Calm/ }).click();
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  const original = await page.evaluate(() => JSON.parse(localStorage.getItem('newsletter-studio.draft.v1')!));
  await page.getByRole('link', { name: 'Color guide', exact: true }).click();
  await expect(page).toHaveURL(`${appUrl}#color-guide`);
  const reference = page.getByRole('region', { name: 'Which setting should I change?' });
  await expect(reference.getByRole('article')).toHaveCount(12);
  for (const role of roleNames) {
    await expect(reference.getByRole('article', { name: roleLabels[role], exact: true }))
      .toContainText(colors[presets.Dimensional.roles[role]].hex);
  }
  await expect(page.locator('.guide-sample-header')).toHaveCSS('background-color', 'rgb(70, 54, 104)');
  await page.screenshot({ path: 'test-results\\newsletter-color-guide-desktop.png', fullPage: true });

  await page.getByRole('button', { name: 'Change Accent text', exact: true }).click();
  await expect(page).toHaveURL(`${appUrl}#editor`);
  const control = page.getByLabel('Accent text', { exact: true });
  await expect(control).toBeFocused();
  await expect(page.locator('.color-details')).toHaveAttribute('open', '');
  const nextColor = availableColors(presets.Dimensional, 'accentText').find(color => color !== presets.Dimensional.roles.accentText);
  if (!nextColor) throw new Error('No alternative accent text color');
  await control.selectOption(nextColor);
  await page.getByRole('link', { name: 'Color guide', exact: true }).click();
  await expect(reference.getByRole('article', { name: 'Accent text', exact: true })).toContainText(colors[nextColor].hex);
  const hex = colors[nextColor].hex;
  await expect(page.locator('.guide-accent-text')).toHaveCSS('color',
    `rgb(${[1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16)).join(', ')})`);
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();

  await page.goBack();
  await expect(page.getByLabel('Email subject')).toHaveValue('Color guide draft');
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Your newsletter, color by color.' })).toBeVisible();
  await page.reload();
  await expect(reference.getByRole('article', { name: 'Accent text', exact: true })).toContainText(colors[nextColor].hex);

  const jsonWait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save JSON', exact: true }).click();
  const jsonPath = await (await jsonWait).path();
  if (!jsonPath) throw new Error('No JSON from color guide');
  const saved = JSON.parse(await readFile(jsonPath, 'utf8'));
  expect(saved.subject).toBe('Color guide draft');
  expect(saved.sections).toEqual(original.sections);
  expect(saved.header).toEqual(original.header);
  expect(saved.footer).toEqual(original.footer);
  expect(saved.theme.roles.accentText).toBe(nextColor);

  const emlWait = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export to Outlook/ }).click();
  const emlPath = await (await emlWait).path();
  if (!emlPath) throw new Error('No EML from color guide');
  const mime = await readFile(emlPath, 'utf8');
  const part = mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/)?.[1];
  if (!part) throw new Error('Missing newsletter HTML');
  const html = Buffer.from(part, 'base64').toString('utf8');
  expect(html).not.toContain('guide-role');
  expect(html).not.toContain('Your newsletter, color by color.');
  expect(html).toContain(original.header.title);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(reference.getByRole('button', { name: 'Change Outer background', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results\\newsletter-color-guide-mobile.png', fullPage: true });
  await reference.getByRole('button', { name: 'Change Outer background', exact: true }).click();
  await expect(page.getByLabel('Outer background', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Email subject')).toHaveValue('Color guide draft');
});

test('downloads bundled schema and example JSON offline from both pages without exporting the current draft', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByLabel('Email subject').fill('My private draft, not a reference document');
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  const original = await page.evaluate(() => localStorage.getItem('newsletter-studio.draft.v1'));
  const references = [
    { button: 'JSON Schema', filename: 'newsletter.schema.json', path: 'newsletter.schema.json' },
    { button: 'Example JSON', filename: 'newsletter.example.json', path: 'examples\\newsletter.example.json' },
  ];
  for (const guide of [false, true]) {
    if (guide) await page.getByRole('link', { name: 'Color guide', exact: true }).click();
    const url = page.url();
    for (const reference of references) {
      const downloadWait = page.waitForEvent('download');
      await page.getByRole('group', { name: 'Generation reference downloads' })
        .getByRole('button', { name: reference.button, exact: true }).click();
      const download = await downloadWait;
      expect(download.suggestedFilename()).toBe(reference.filename);
      const path = await download.path();
      if (!path) throw new Error(`Missing ${reference.filename} download`);
      const content = await readFile(path, 'utf8');
      expect(JSON.parse(content)).toEqual(JSON.parse(await readFile(resolve(reference.path), 'utf8')));
      expect(content).not.toContain('My private draft, not a reference document');
      await expect(page).toHaveURL(url);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  }
  for (const width of [600, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const nav = page.getByRole('navigation', { name: 'App pages' });
    await expect(nav.getByRole('link', { name: 'Color guide', exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'JSON Schema', exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Example JSON', exact: true })).toBeVisible();
  }
  const mobileWait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Example JSON', exact: true }).click();
  expect((await mobileWait).suggestedFilename()).toBe('newsletter.example.json');
  expect(await page.evaluate(() => localStorage.getItem('newsletter-studio.draft.v1'))).toBe(original);
  await page.screenshot({ path: 'test-results\\newsletter-reference-downloads-mobile.png' });
});

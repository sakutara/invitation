import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const fixture = () => JSON.parse(readFileSync(join(process.cwd(), '.tmp/e2e/fixture.json'), 'utf8')) as { shortId: string; slug: string; webhook: string };

// Keep runs hermetic: block every non-local request (Google Fonts, Maps); the RSVP webhook is mocked per test.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
});

async function noHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth, `scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

test.describe('Fluid layout & Navy-Burgundy theme', () => {
  for (const path of ['index.html', 'dang-ky/', `thiep-moi/?khach=${fixture().slug}`]) {
    test(`${path.split('?')[0]} has no horizontal overflow at 360/390/768/1920 and uses palette tokens`, async ({ page }) => {
      for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1920, 1080]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(path);
        await noHorizontalOverflow(page);
      }
      const tokens = await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return ['--color-navy', '--color-burgundy', '--color-sky-blue', '--color-lotus-pink', '--color-ivory', '--color-black'].map((t) => s.getPropertyValue(t).trim());
      });
      expect(tokens).toEqual(['#0F2042', '#7A1C24', '#38BDF8', '#EC4899', '#FDFBF7', '#111827']);
    });
  }
});

test.describe('Announcement page (index.html)', () => {
  test('shows the dynamic gallery and navigates to RSVP via the Burgundy CTA', async ({ page }) => {
    await page.goto('index.html');
    await expect(page.locator('#gallery .gallery__item')).toHaveCount(7);
    // Gallery photos are lazy and sit below the envelope scene.
    await page.locator('#gallery .gallery__item[data-index="0"] img').scrollIntoViewIfNeeded();
    await expect(page.locator('#gallery .gallery__item[data-index="0"] img')).toHaveJSProperty('complete', true);
    // Back up: on desktop the later sheets are stacked over the hero once you have scrolled past it.
    await page.evaluate(() => window.scrollTo(0, 0));
    const cta = page.locator('a[data-cta="rsvp-bottom"]');
    await expect(cta).toHaveCSS('background-color', 'rgb(122, 28, 36)');
    await cta.click();
    await expect(page).toHaveURL(/\/dang-ky\/$/);
  });

  test('parallax layers translate with scroll via translate3d', async ({ page }) => {
    await page.goto('index.html');
    // The story background layer (speed 0.25) lives in #story, below the tall envelope scene.
    const layer = page.locator('#story .story-section__bg');
    const top = await page.locator('#story').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate((y) => window.scrollTo(0, y), top);
    await page.waitForTimeout(150);
    const before = await layer.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--parallax-y'));
    await page.evaluate((y) => window.scrollTo(0, y), top + 300);
    await page.waitForTimeout(150);
    const after = await layer.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--parallax-y'));
    expect(before).toMatch(/px$/);
    expect(after).not.toBe(before);
    const transform = await layer.evaluate((el) => getComputedStyle(el).transform);
    expect(transform).toMatch(/^matrix/);
  });

  test('disables parallax motion under prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('index.html');
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(150);
    const values = await page.$$eval('[data-parallax-speed]', (els) => els.map((e) => (e as HTMLElement).style.getPropertyValue('--parallax-y')).filter(Boolean));
    expect(values.every((v) => v === '0px')).toBe(true);
    const transforms = await page.$$eval('[data-parallax-speed]', (els) => els.map((e) => getComputedStyle(e).transform));
    expect(transforms.every((t) => t === 'none')).toBe(true);
  });
});

/* Album carousel (openspec gallery-3d-slideshow, ui.md W1/W1a). The fixture has 7 gallery photos, captions "Gallery k". */
const SLIDES = '#gallery .gallery__item';

async function openGallery(page: Page) {
  await page.goto('index.html');
  const gallery = page.locator('#gallery .gallery');
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery).toHaveAttribute('data-entered', '');
  return gallery;
}

/** Focus inside the carousel pauses autoplay. Unlike hover, a mobile tap does not briefly clear it. */
async function pauseAutoplay(page: Page) {
  await page.locator('#gallery .gallery__open[tabindex="0"]').focus();
}

/** Index of the centre slide (the one with --o 0), as written by the page script. */
async function currentIndex(page: Page): Promise<number> {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#gallery .gallery__item')].findIndex((el) => el.style.getPropertyValue('--o') === '0'));
}

/** Index of the slide that holds keyboard focus (-1 when focus is elsewhere). */
async function focusedIndex(page: Page): Promise<number> {
  return page.evaluate(() => {
    const active = document.activeElement;
    return [...document.querySelectorAll<HTMLElement>('#gallery .gallery__item')].findIndex((el) => el.contains(active));
  });
}

/** Parses a computed matrix3d() into its 16 numbers (column-major); undefined for `none`. */
function parseMatrix3d(transform: string): number[] | undefined {
  const m = transform.match(/matrix3d\(([^)]+)\)/);
  return m ? m[1].split(',').map(Number) : undefined;
}

/** Real touch drag on the page (CDP touch input), so pointer events and native scrolling both run. */
async function touchDrag(page: Page, x0: number, y0: number, dx: number, dy: number) {
  const cdp = await page.context().newCDPSession(page);
  const steps = 8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / steps, y: y0 + (dy * i) / steps }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('Album carousel (index.html #gallery)', () => {
  test('gallery.layout.render — N photos become one carousel', async ({ page }) => {
    const gallery = await openGallery(page);
    await expect(gallery).toHaveAttribute('aria-roledescription', 'carousel');
    const slides = page.locator(SLIDES);
    await expect(slides).toHaveCount(7);
    for (let k = 1; k <= 7; k++) {
      await expect(slides.nth(k - 1)).toHaveAttribute('aria-roledescription', 'slide');
      await expect(slides.nth(k - 1)).toHaveAttribute('aria-label', `Ảnh ${k} / 7`);
    }
    const ratios = await page.$$eval('#gallery .gallery__print', (els) => els.map((e) => (e as HTMLElement).style.aspectRatio));
    expect(ratios).toHaveLength(7);
    expect(ratios.every((r) => /^\d+ \/ \d+$/.test(r)), `aspect ratios ${ratios}`).toBe(true);
    const hrefs = await page.$$eval('#gallery .gallery__open', (els) => els.map((e) => e.getAttribute('href') ?? ''));
    expect(hrefs.every((h) => /\.jpg$/.test(h)), `hrefs ${hrefs}`).toBe(true);
    await expect(page.locator('#gallery [data-scroll-progress]')).toHaveCount(0);
    await noHorizontalOverflow(page);
  });

  test('gallery.layout.coverflow — centre and tilted neighbours', async ({ page, isMobile }) => {
    await openGallery(page);
    await pauseAutoplay(page);
    const cur = await currentIndex(page);
    const visible = isMobile ? 1 : 2;
    const slides = page.locator(SLIDES);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const offset = ((i - cur + n + 3) % n) - 3; // signed shortest distance, as the page script computes it
      const a = Math.abs(offset);
      await expect(slides.nth(i), `slide ${i} offset ${offset}`).toHaveAttribute('data-shown', String(a <= visible));
      if (a > visible) await expect(slides.nth(i), `slide ${i} hidden`).toHaveCSS('opacity', '0');
    }
    // Tilt and depth settle after the 600 ms move: poll until the transform is final.
    const tilt = async (i: number) => slides.nth(i).evaluate((e) => getComputedStyle(e).transform);
    await expect.poll(async () => Math.abs(parseMatrix3d(await tilt(cur))?.[8] ?? 0)).toBeLessThan(1e-6);
    const next = (cur + 1) % n;
    await expect.poll(async () => Math.abs(parseMatrix3d(await tilt(next)) ?.[8] ?? 0)).toBeGreaterThan(0.01);
    const m = parseMatrix3d(await tilt(next));
    expect(m![14], 'neighbour translateZ').toBeLessThan(0);
    await expect(page.locator('#gallery [class*="dot"], #gallery [role="tablist"]')).toHaveCount(0);
    await noHorizontalOverflow(page);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('gallery.layout.nojs — strip without JavaScript', async ({ page }) => {
      await page.goto('index.html');
      const stage = page.locator('#gallery .gallery__stage');
      await expect(stage).toBeAttached();
      const css = await stage.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { display: cs.display, overflowX: cs.overflowX, snap: cs.scrollSnapType, scrollable: el.scrollWidth > el.clientWidth };
      });
      expect(css.display).toBe('flex');
      expect(css.overflowX).toBe('auto');
      expect(css.snap).toContain('x mandatory');
      expect(css.scrollable, 'strip scrolls horizontally').toBe(true);
      await expect(page.locator('#gallery .gallery__controls')).toBeHidden();
      await expect(page.locator(SLIDES)).toHaveCount(7);
      const hrefs = await page.$$eval('#gallery .gallery__open', (els) => els.map((e) => e.getAttribute('href') ?? ''));
      expect(hrefs.every((h) => /\.jpg$/.test(h))).toBe(true);
      await noHorizontalOverflow(page);
    });
  });

  test('gallery.nav.buttons — ◀ ▶ move one photo', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop only: narrow screens hide the arrows (gallery.nav.narrow-buttons)');
    await openGallery(page);
    await pauseAutoplay(page);
    const prev = page.locator('#gallery [data-gallery-prev]');
    const next = page.locator('#gallery [data-gallery-next]');
    await expect(next).toBeVisible();
    const box = await next.boundingBox();
    expect(box && box.width >= 44 && box.height >= 44, `next box ${JSON.stringify(box)}`).toBe(true);
    const start = await currentIndex(page);
    await prev.click();
    expect(await currentIndex(page)).toBe((start + 6) % 7);
    await next.click();
    expect(await currentIndex(page)).toBe(start);
    await next.click();
    expect(await currentIndex(page)).toBe((start + 1) % 7);
    await expect(page.locator('#gallery .gallery__status')).toHaveText(`Ảnh ${((start + 1) % 7) + 1} / 7: Gallery ${((start + 1) % 7) + 1}`);
  });

  test('gallery.nav.keys — arrow, Home and End keys', async ({ page }) => {
    await openGallery(page);
    await page.locator('#gallery .gallery__open[tabindex="0"]').focus(); // focus pauses autoplay
    await page.keyboard.press('Home');
    expect(await currentIndex(page)).toBe(0);
    await page.keyboard.press('ArrowRight');
    expect(await currentIndex(page)).toBe(1);
    expect(await focusedIndex(page)).toBe(1);
    await page.keyboard.press('End');
    expect(await currentIndex(page)).toBe(6);
    expect(await focusedIndex(page)).toBe(6);
    await page.keyboard.press('Home');
    expect(await currentIndex(page)).toBe(0);
    expect(await focusedIndex(page)).toBe(0);
  });

  test('gallery.nav.swipe — horizontal swipe changes photo, vertical scroll still works', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only: swipe is a touch gesture');
    await openGallery(page);
    await pauseAutoplay(page);
    const start = await currentIndex(page);
    const box = await page.locator('#gallery .gallery__stage').boundingBox();
    expect(box).not.toBeNull();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;
    await touchDrag(page, x, y, -120, 0);
    expect(await currentIndex(page)).toBe((start + 1) % 7);
    await expect(page.locator('#gallery dialog.gallery__lightbox')).not.toHaveAttribute('open', '');
    const before = await page.evaluate(() => window.scrollY);
    await touchDrag(page, x, y, 0, -200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    expect(await currentIndex(page)).toBe((start + 1) % 7);
  });

  test('gallery.nav.tap-neighbour — tapping a neighbour centres it', async ({ page }) => {
    await openGallery(page);
    await pauseAutoplay(page);
    const next = ((await currentIndex(page)) + 1) % 7;
    // A visible part of the neighbour: the centre print overlaps its middle, so take a point the neighbour itself receives.
    // The 600 ms slide move settles first; poll until the neighbour is on screen and receives a point of its own.
    const findPoint = () => page.evaluate((idx) => {
      const print = document.querySelector<HTMLElement>(`#gallery .gallery__item[data-index="${idx}"] .gallery__print`);
      if (!print) return null;
      const r = print.getBoundingClientRect();
      for (const fx of [0.9, 0.8, 0.7, 0.6, 0.4, 0.3, 0.2, 0.1]) {
        for (const fy of [0.5, 0.3, 0.7]) {
          const x = r.x + r.width * fx;
          const y = r.y + r.height * fy;
          if (document.elementFromPoint(x, y)?.closest('.gallery__item')?.getAttribute('data-index') === String(idx)) return { x, y };
        }
      }
      return null;
    }, next);
    let point: { x: number; y: number } | null = null;
    await expect.poll(async () => (point = await findPoint())).not.toBeNull();
    // A plain press and release (a tap), without Playwright's actionability wait.
    await page.mouse.move(point!.x, point!.y);
    await page.mouse.down();
    await page.mouse.up();
    expect(await currentIndex(page)).toBe(next);
    await expect(page.locator('#gallery dialog.gallery__lightbox')).not.toHaveAttribute('open', '');
  });

  test('gallery.nav.narrow-buttons — ◀ ▶ hidden on narrow screens but focusable', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only: 390x844 hides the arrows visually');
    await openGallery(page);
    for (const sel of ['[data-gallery-prev]', '[data-gallery-next]']) {
      const btn = page.locator(`#gallery ${sel}`);
      await expect(btn).toBeAttached();
      const hidden = await btn.boundingBox();
      expect(hidden && hidden.width <= 1 && hidden.height <= 1, `visually hidden ${JSON.stringify(hidden)}`).toBe(true);
      await btn.focus();
      const shown = await btn.boundingBox();
      expect(shown && shown.width >= 44 && shown.height >= 44, `focused ${JSON.stringify(shown)}`).toBe(true);
    }
  });

  test('gallery.a11y.roving — one tab stop for the photos', async ({ page }) => {
    await openGallery(page);
    await pauseAutoplay(page);
    const check = async () => {
      const cur = await currentIndex(page);
      await expect(page.locator('#gallery .gallery__open[tabindex="0"]')).toHaveCount(1);
      await expect(page.locator('#gallery .gallery__open[tabindex="-1"]')).toHaveCount(6);
      await expect(page.locator(`#gallery .gallery__item[data-index="${cur}"] .gallery__open[tabindex="0"]`)).toHaveCount(1);
      await expect(page.locator('#gallery .gallery__item[aria-hidden="true"]')).toHaveCount(6);
      await expect(page.locator(`#gallery .gallery__item[data-index="${cur}"]`)).not.toHaveAttribute('aria-hidden', 'true');
    };
    await check();
    await page.locator('#gallery .gallery__open[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await check();
  });

  test('gallery.a11y.live — current photo is announced', async ({ page }) => {
    await openGallery(page);
    const status = page.locator('#gallery .gallery__status');
    // Autoplay runs while the pointer is away and focus is outside the carousel: the live region is silent.
    await page.mouse.move(1, 1);
    await expect(status).toHaveAttribute('aria-live', 'off');
    await page.locator('#gallery .gallery__open[tabindex="0"]').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(status).toHaveText('Ảnh 3 / 7: Gallery 3');
    await expect(status).toHaveAttribute('aria-live', 'polite');
  });

  test('gallery.a11y.targets — controls are large and visibly focused', async ({ page }) => {
    await openGallery(page);
    await pauseAutoplay(page);
    for (const sel of ['[data-gallery-prev]', '[data-gallery-next]']) {
      const btn = page.locator(`#gallery ${sel}`);
      await btn.focus();
      const box = await btn.boundingBox();
      expect(box && box.width >= 44 && box.height >= 44, `${sel} box ${JSON.stringify(box)}`).toBe(true);
      const outline = await btn.evaluate((el) => getComputedStyle(el).outlineWidth);
      expect(outline, `${sel} outline on focus`).toBe('3px');
    }
    // Lightbox: open with Enter on the centre link, which focuses the close button.
    await page.locator('#gallery .gallery__open[tabindex="0"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#gallery dialog.gallery__lightbox')).toHaveAttribute('open', '');
    for (const sel of ['.gallery__lb-close', '.gallery__lb-prev', '.gallery__lb-next']) {
      const btn = page.locator(`#gallery dialog.gallery__lightbox ${sel}`);
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box && box.width >= 44 && box.height >= 44, `${sel} box ${JSON.stringify(box)}`).toBe(true);
    }
    await btnOutlineIs(page, '.gallery__lb-close');
  });
});

async function btnOutlineIs(page: Page, sel: string) {
  const btn = page.locator(`#gallery dialog.gallery__lightbox ${sel}`);
  await btn.focus();
  expect(await btn.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('3px');
}

test.describe('RSVP page (dang-ky/)', () => {
  test('fits one viewport, upserts by phone, thanks the guest and returns to the home page', async ({ page }) => {
    const { webhook } = fixture();
    const requests: { body: any; contentType: string | undefined }[] = [];
    await page.route(webhook, async (route) => {
      requests.push({ body: JSON.parse(route.request().postData() ?? '{}'), contentType: route.request().headers()['content-type'] });
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, operation: 'INSERTED' }) });
    });
    await page.goto('dang-ky/');
    const dims = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight }));
    expect(dims.sh).toBeLessThanOrEqual(dims.ih);
    await expect(page.locator('form.rsvp__form button[type="submit"]')).toBeInViewport();

    await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
    await page.getByLabel('Số điện thoại').fill('+84 905 123 456');
    await page.getByLabel('Bạn là').selectOption('groom_friends');
    await page.getByLabel('Số người tham dự').fill('2');
    await page.getByRole('button', { name: 'Gửi xác nhận' }).click();

    await expect(page.locator('.rsvp__thanks')).toBeVisible();
    await expect(page.locator('.rsvp__thanks')).toContainText('Nguyễn Văn An');
    expect(requests).toHaveLength(1);
    expect(requests[0].contentType).toContain('text/plain');
    expect(requests[0].body).toEqual({ fullName: 'Nguyễn Văn An', phone: '0905123456', relationship: 'bạn bè chú rể', attendees: 2 });
    const after = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight }));
    expect(after.sh).toBeLessThanOrEqual(after.ih);
    await page.waitForURL((u) => u.pathname === '/', { timeout: 10_000 });
  });

  test('keeps the envelope flap hinged on the envelope while the reply card is sent', async ({ page }) => {
    await page.route(fixture().webhook, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true }) }));
    await page.goto('dang-ky/');
    await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
    await page.getByLabel('Số điện thoại').fill('0905123456');
    await page.getByLabel('Bạn là').selectOption('groom_friends');
    // the envelope keeps its resting size for the whole animation (never stretched)
    const size = () => page.locator('.rsvp-env__back').evaluate((el) => { const r = el.getBoundingClientRect(); return [r.width, r.height]; });
    const resting = await size();
    expect(resting[1] / resting[0]).toBeCloseTo(0.62, 2);
    await page.getByRole('button', { name: 'Gửi xác nhận' }).click();
    // sample every frame of phases 1-2: the open flap's lower edge must sit on the envelope's top edge
    const gaps = await page.evaluate(async ([w0, h0]) => {
      const stage = document.querySelector('.rsvp__stage')!;
      while (!stage.classList.contains('is-sending')) await new Promise(requestAnimationFrame);
      const out: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 1100) {
        await new Promise(requestAnimationFrame);
        const flap = stage.querySelector('.rsvp-env__flap')!.getBoundingClientRect();
        const back = stage.querySelector('.rsvp-env__back')!.getBoundingClientRect();
        const pocket = stage.querySelector('.rsvp-env__pocket')!.getBoundingClientRect();
        out.push(Math.abs(flap.bottom - back.top), Math.abs(flap.width - back.width), Math.abs(back.width - w0), Math.abs(back.height - h0), Math.abs(pocket.height - h0));
      }
      return out;
    }, resting);
    expect(gaps.length).toBeGreaterThan(10);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(2);
    await expect(page.locator('.rsvp__thanks')).toBeVisible();
    await expect(page.locator('.rsvp-env__pocket')).toBeHidden();
  });

  test('blocks invalid input client-side', async ({ page }) => {
    let called = false;
    await page.route(fixture().webhook, (r) => { called = true; return r.abort(); });
    await page.goto('dang-ky/');
    await page.getByLabel('Số điện thoại').fill('12345');
    await page.getByRole('button', { name: 'Gửi xác nhận' }).click();
    await expect(page.locator('#phone')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#fullName')).toHaveAttribute('aria-invalid', 'true');
    expect(called).toBe(false);
  });
});

test.describe('Personalized invitation (thiep-moi/)', () => {
  async function expectGolden(page: Page) {
    await expect(page.locator('body')).toHaveAttribute('data-invite-ready', 'true');
    await expect(page.locator('.paper-card--main [data-role="guest-name"]')).toHaveText('vợ chồng chú Chín');
    await expect(page.locator('[data-role="presence"]')).toContainText('Sự hiện diện của chú thím');
    await expect(page.locator('.seating__map [data-zone="ZONE_B1"]')).toHaveAttribute('data-highlight', 'true');
    await expect(page.locator('.seating__map [data-highlight="true"]')).toHaveCount(1);
    await expect(page.locator('[data-role="seat-count"]')).toHaveText('2');
  }

  test('resolves ?khach=<slug> through guests-map.json', async ({ page }) => {
    await page.goto(`thiep-moi/?khach=${fixture().slug}`);
    await expectGolden(page);
  });

  test('shows the default invitation and a plain map for an unknown or missing link', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const path of ['thiep-moi/?khach=khong-ton-tai', 'thiep-moi/']) {
      await page.goto(path);
      await expect(page.locator('.paper-card--main [data-role="guest-name"]')).toHaveText('Quý khách');
      await expect(page.locator('.seating__map svg')).toBeVisible();
      await expect(page.locator('.seating__map [data-highlight="true"]')).toHaveCount(0);
      await expect(page.locator('.seating__info')).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  test('Save JPG downloads a 1080x1620 JPEG card', async ({ page }) => {
    await page.goto(`thiep-moi/?khach=${fixture().slug}`);
    await expect(page.locator('body')).toHaveAttribute('data-invite-ready', 'true');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-jpg').click()]);
    expect(download.suggestedFilename()).toBe('Thiep-Moi-vo-chong-chu-chin.jpg');
    const buf = readFileSync((await download.path())!);
    expect([...buf.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const meta = await sharp(buf).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1620]);
    // the printed-card look survives rasterization: dusty-blue folder around an ivory card, wine script
    const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    const near = (a: number[], b: number[], tol = 24) => a.every((v, i) => Math.abs(v - b[i]) < tol);
    expect(near(px(540, 20), [0x3f, 0x5f, 0x7b])).toBe(true);
    expect(near(px(160, 700), [0xf4, 0xf4, 0xee])).toBe(true);
    let wine = 0;
    for (let i = 0; i < data.length; i += info.channels) if (near([data[i], data[i + 1], data[i + 2]], [0x6b, 0x1a, 0x34], 30)) wine++;
    expect(wine).toBeGreaterThan(2000);
  });

  test('Share passes a JPEG file to navigator.share when supported', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__shared = null;
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d: any) => !!d?.files?.length });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (d: any) => {
          const f: File = d.files[0];
          const bmp = await createImageBitmap(f);
          (window as any).__shared = { name: f.name, type: f.type, size: f.size, width: bmp.width, height: bmp.height, title: d.title };
        },
      });
    });
    await page.goto(`thiep-moi/?khach=${fixture().slug}`);
    await expect(page.locator('body')).toHaveAttribute('data-invite-ready', 'true');
    await page.locator('#share-jpg').click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared)).not.toBeNull();
    const shared = await page.evaluate(() => (window as any).__shared);
    expect(shared).toMatchObject({ name: 'Thiep-Moi-vo-chong-chu-chin.jpg', type: 'image/jpeg', width: 1080, height: 1620 });
    expect(shared.size).toBeGreaterThan(50_000);
    await expect(page.locator('.save-card__status')).toHaveText('Đã chia sẻ thiệp.');
  });
});

test.describe('Friendly URLs', () => {
  test('old page addresses redirect and keep the guest in the link', async ({ page }) => {
    await page.goto(`invite.html?khach=${fixture().slug}`);
    await page.waitForURL((u) => u.pathname === '/thiep-moi/' && u.search === `?khach=${fixture().slug}`);
    await expect(page.locator('.paper-card--main [data-role="guest-name"]')).toHaveText('vợ chồng chú Chín');
    await page.goto('rsvp.html');
    await page.waitForURL((u) => u.pathname === '/dang-ky/');
  });

  test('a folder URL without its slash is completed, and every local asset of each page loads', async ({ page }) => {
    const broken: string[] = [];
    page.on('response', (r) => { if (r.url().startsWith('http://127.0.0.1') && r.status() >= 400) broken.push(r.url()); });
    await page.goto(`thiep-moi?khach=${fixture().slug}`);
    await expect(page).toHaveURL(/\/thiep-moi\/\?khach=/);
    for (const path of ['index.html', 'thiep-moi/', 'dang-ky']) {
      await page.goto(path);
      for (const img of await page.locator('img[src]').all()) {
        await img.evaluate((el: HTMLImageElement) => { el.loading = 'eager'; });
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { message: `${path}: ${await img.getAttribute('src')}` }).toBe(true);
      }
    }
    expect(broken).toEqual([]);
  });
});

// Scroll-linked scene regression (change fix-scroll-jank, task 3.1).
// Every test installs the same init script: it wraps Element.prototype.getBoundingClientRect and counts only calls
// whose target IS a scroll element ([data-scroll-scene] / [data-scroll-progress]), the elements scroll-scene.ts
// measures. Stack traces cannot isolate the scene here: the minified index bundle also holds parallax.ts, which
// reads [data-parallax-speed] layers; those calls are not counted (by design). Test-side geometry reads go through
// the saved original, so they never count.
async function installSceneHelpers(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    const original = Element.prototype.getBoundingClientRect;
    w.__gbcrOriginal = original;
    w.__gbcrCount = 0;
    w.__gbcrStacks = [];
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.matches('[data-scroll-scene],[data-scroll-progress]')) {
        w.__gbcrCount++;
        w.__gbcrStacks.push(String(new Error().stack).split('\n').slice(2, 5).join(' | '));
      }
      return original.call(this);
    };
    // Page-side geometry: the scene's page top/height, travel, and the spec formula for progress at a scrollY.
    w.__sceneMath = () => {
      const scene = document.querySelector<HTMLElement>('[data-scroll-scene]')!;
      const r = original.call(scene) as DOMRect;
      const pageTop = r.top + window.scrollY;
      const travel = r.height - window.innerHeight;
      const progressAt = (y: number) => {
        const top = pageTop - y;
        if (travel <= 0) return top <= 0 ? 1 : 0;
        return Math.min(1, Math.max(0, -top / travel));
      };
      return { pageTop, height: r.height, travel, progressAt };
    };
  });
}

test.describe('Scroll-linked scene regression (fix-scroll-jank)', () => {
  test('scroll.noforcedlayout: the scene and tracked frames read no layout while scrolling through the envelope', async ({ page }) => {
    await installSceneHelpers(page);
    await page.goto('index.html');
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await page.evaluate(() => { (window as any).__gbcrCount = 0; (window as any).__gbcrStacks = []; });
    const steps = await page.evaluate(async () => {
      const m = (window as any).__sceneMath();
      const n = 10;
      for (let i = 1; i <= n; i++) {
        window.scrollTo({ top: Math.round(m.pageTop + (m.travel * i) / n), behavior: 'instant' });
        await new Promise(requestAnimationFrame);
      }
      return n;
    });
    const { count, stacks } = await page.evaluate(() => ({ count: (window as any).__gbcrCount as number, stacks: (window as any).__gbcrStacks as string[] }));
    expect(steps).toBe(10);
    expect(count, `layout reads from scroll frames: ${stacks.join('\n')}`).toBe(0);
  });

  test('scroll.noforcedlayout: no horizontal overflow after the scroll steps', async ({ page }) => {
    await installSceneHelpers(page);
    await page.goto('index.html');
    await page.evaluate(async () => {
      const m = (window as any).__sceneMath();
      for (let i = 1; i <= 10; i++) {
        window.scrollTo({ top: Math.round(m.pageTop + (m.travel * i) / 10), behavior: 'instant' });
        await new Promise(requestAnimationFrame);
      }
    });
    await noHorizontalOverflow(page);
  });

  test('scroll.lag.zero: --scene equals the progress of scrollY one frame after scrollTo and does not move for 400 ms', async ({ page }) => {
    await installSceneHelpers(page);
    await page.goto('index.html');
    const result = await page.evaluate(async () => {
      const w = window as any;
      const m = w.__sceneMath();
      window.scrollTo({ top: Math.round(m.pageTop + m.travel * 0.37), behavior: 'instant' });
      // The scene frame is scheduled by the scroll event, so it runs after this frame's rAF callbacks; the next frame
      // is the first one painted at the new scroll position.
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const y = window.scrollY;
      const read = () => parseFloat(getComputedStyle(document.querySelector('[data-scroll-scene] .scene')!).getPropertyValue('--scene'));
      const expected = w.__sceneMath().progressAt(y);
      const first = read();
      const samples: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 400) {
        await new Promise(requestAnimationFrame);
        samples.push(read());
      }
      return { y, expected, first, samples };
    });
    expect(Math.abs(result.first - result.expected), `--scene ${result.first} vs progress ${result.expected} at scrollY ${result.y}`).toBeLessThanOrEqual(0.002);
    expect(result.samples.length).toBeGreaterThan(5);
    for (const s of result.samples) expect(Math.abs(s - result.expected)).toBeLessThanOrEqual(0.002);
  });

  test('scroll.reduced: reduced motion pins --scene and a tracked --sp to 1', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installSceneHelpers(page);
    await page.goto('index.html');
    const result = await page.evaluate(async () => {
      const w = window as any;
      const m = w.__sceneMath();
      // mid-scene: an unpinned run would read 0.5 here
      window.scrollTo({ top: Math.round(m.pageTop + m.travel * 0.5), behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      const scene = parseFloat(getComputedStyle(document.querySelector('[data-scroll-scene] .scene')!).getPropertyValue('--scene'));
      // a tracked element (#story) in view
      const story = document.querySelector<HTMLElement>('#story')!;
      const storyTop = original(story).top + window.scrollY;
      window.scrollTo({ top: Math.round(storyTop - window.innerHeight * 0.5), behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      const sp = parseFloat(getComputedStyle(story).getPropertyValue('--sp'));
      function original(el: Element) { return w.__gbcrOriginal.call(el) as DOMRect; }
      return { scene, sp };
    });
    expect(result.scene).toBe(1);
    expect(result.sp).toBe(1);
  });
});

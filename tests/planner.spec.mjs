import { test, expect } from '@playwright/test';
import { open, fourTasks, task, today, ymd, baseState } from './fixtures.mjs';

const VIEWS = ['day', 'week', 'month', 'pomo', 'recall', 'analysis', 'settings'];
const nextFriday = () => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7)); return ymd(d); };

/* ---------------- layout ---------------- */

test('L1 — four tasks a day is the ceiling', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  await page.click('#add');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText('الحد الأقصى');
});

test('L2 — Friday reads as a holiday', async ({ page }) => {
  await open(page, { cursor: nextFriday() });
  await expect(page.locator('.frinote')).toBeVisible();
  await expect(page.locator('.frinote')).toContainText('إجازة');
});

test('L3 — two tasks at the same time never cover each other', async ({ page }) => {
  const d = today();
  await open(page, { tasks: [task('a', d, '16:00', '18:00', 's-hist', '', 'درس التاريخ'), task('b', d, '17:00', '18:00', 's-math', '', 'Math')] });
  const boxes = await page.locator('.tlblk').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
  expect(boxes.length).toBe(2);
  const [x, y] = boxes;
  const overlap = Math.min(x.r, y.r) - Math.max(x.l, y.l);
  expect(overlap).toBeLessThanOrEqual(1);
});

test('L4 — never more than three columns, the rest fold into +N', async ({ page }) => {
  const d = today();
  const many = [1, 2, 3, 4, 5].map((i) => task('m' + i, d, '10:00', '11:00', 's-ar', '', 'مهمة رقم ' + i));
  await open(page, { tasks: many });
  const cols = await page.locator('.tlblk').count();
  expect(cols).toBeLessThanOrEqual(3);
  await expect(page.locator('.tlblk.more')).toHaveCount(1);
});

test('L5 — the +N chip opens a sheet with the rest', async ({ page }) => {
  const d = today();
  const many = [1, 2, 3, 4, 5].map((i) => task('m' + i, d, '10:00', '11:00', 's-ar', '', 'مهمة رقم ' + i));
  await open(page, { tasks: many });
  await page.locator('.tlblk.more').click();
  await expect(page.locator('.sheet')).toBeVisible();
  await expect(page.locator('.sheet')).toContainText('مهمة رقم');
});

test('L6 — the time range reads start to end in RTL', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const txt = await page.locator('.tlblk .tl-h').first().innerText();
  expect(txt).toContain('\u2066');
  expect(txt.indexOf('10:00')).toBeGreaterThanOrEqual(0);
  expect(txt.indexOf('10:00')).toBeLessThan(txt.indexOf('11:00'));
});

test('L7 — the tick sits inside the card and marks the task done', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const blk = page.locator('.tlblk').first();
  const inside = await blk.evaluate((b) => { const m = b.querySelector('.tmark').getBoundingClientRect(); const r = b.getBoundingClientRect(); return m.left >= r.left - 1 && m.right <= r.right + 1 && m.top >= r.top - 1 && m.bottom <= r.bottom + 1; });
  expect(inside).toBe(true);
  await blk.locator('.tmark').click();
  await expect(page.locator('.tlblk .tmark')).toHaveClass(/on-done/);
});

test('L8 — a missed task reads as an error, not a subject colour', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const mark = page.locator('.tlblk .tmark').first();
  await mark.click();
  await mark.click();
  await expect(page.locator('.tlblk')).toHaveClass(/st-missed/);
  await expect(page.locator('.tlblk .tmark')).toHaveClass(/on-missed/);
});

test('L9 — a long title is clipped, the card keeps its size', async ({ page }) => {
  const long = 'مراجعة شاملة جدا جدا لمادة التاريخ على كل الوحدات اللي خدناها من أول السنة';
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-hist', '', long)] });
  const t = page.locator('.tlblk .tl-t').first();
  const s = await t.evaluate((e) => { const cs = getComputedStyle(e); return { ell: cs.textOverflow, sw: e.scrollWidth, cw: e.clientWidth, h: e.getBoundingClientRect().height }; });
  expect(s.ell).toBe('ellipsis');
  expect(s.sw).toBeGreaterThan(s.cw);
  expect(s.h).toBeLessThan(60);
});

test('L10 — the day arrows move a day at a time', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const before = await page.locator('#period').innerText();
  await page.click('#next');
  await expect(page.locator('#period')).not.toHaveText(before);
  await page.click('#prev');
  await expect(page.locator('#period')).toHaveText(before);
});

test('L11 — the now badge sits on the axis today', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  await expect(page.locator('#tlnw')).toBeVisible();
});

test('L12 — the top bar is there on every page', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await page.click(`#tabbar button[data-view="${v}"]`);
    await page.waitForTimeout(120);
    await expect(page.locator('#seg')).toBeVisible();
  }
});

test('L13 — the content fades under the header instead of showing through', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const h = page.locator('header, .top').first();
  const pos = await h.evaluate((e) => getComputedStyle(e).position);
  expect(['sticky', 'fixed']).toContain(pos);
  const z = await h.evaluate((e) => Number(getComputedStyle(e).zIndex) || 0);
  expect(z).toBeGreaterThan(0);
});

test('L14 — the background is the theme colour to the last pixel', async ({ page }) => {
  for (const [theme, rgb] of [['light', 'rgb(247, 247, 245)'], ['dark', 'rgb(15, 21, 24)'], ['navy', 'rgb(11, 18, 32)']]) {
    await open(page, { tasks: fourTasks(), settings: { stage: 'ثانية بكالوريا', theme, accent: '#dc2626' } });
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(rgb);
    const root = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect([bg, root]).toContain(rgb);
  }
});

test('L15 — the week runs Saturday to Friday', async ({ page }) => {
  await open(page, { view: 'week' });
  await page.click('#modeseg button[data-mode="days"]').catch(() => {});
  await page.waitForTimeout(200);
  const txt = await page.locator('#view').innerText();
  expect(txt.indexOf('السبت')).toBeGreaterThanOrEqual(0);
});

test('L16 — month goals stay on the month page, week goals on the week page', async ({ page }) => {
  await open(page, { view: 'month' });
  await expect(page.locator('.pgoalgrid')).toHaveCount(1);
  await page.click('#tabbar button[data-view="week"]');
  await page.waitForTimeout(200);
  await expect(page.locator('.pgoalgrid')).toHaveCount(0);
});

test('L17 — the day prints on one A4 page', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  expect(pages).toBe(1);
});

/* ---------------- pomodoro ---------------- */

const pomo = async (page, extra = {}) => open(page, { view: 'pomo', ...extra });

test('P1 — portrait: the two cards stack', async ({ page, viewport }) => {
  test.skip(viewport.width > viewport.height, 'portrait only');
  await pomo(page);
  const r = await page.locator('.fcard').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  expect(r.length).toBe(2);
  expect(Math.abs(r[0].left - r[1].left)).toBeLessThan(2);
  expect(r[1].top).toBeGreaterThan(r[0].bottom - 1);
});

test('P2 — landscape: the two cards sit side by side', async ({ page, viewport }) => {
  test.skip(viewport.width < viewport.height, 'landscape only');
  await pomo(page);
  const r = await page.locator('.fcard').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  expect(r.length).toBe(2);
  expect(Math.abs(r[0].top - r[1].top)).toBeLessThan(2);
  expect(Math.min(r[0].right, r[1].right) - Math.max(r[0].left, r[1].left)).toBeLessThanOrEqual(2);
});

test('P3 — the digits fill at least three quarters of the card', async ({ page }) => {
  await pomo(page);
  const ratio = await page.locator('.fcard').first().evaluate((c) => {
    const span = c.querySelector('.fh-top span');
    const fs = parseFloat(getComputedStyle(span).fontSize);
    const h = c.getBoundingClientRect().height;
    return (fs * 0.72) / h;
  });
  expect(ratio).toBeGreaterThanOrEqual(0.72);
});

test('P4 — three round buttons, no text buttons', async ({ page }) => {
  await pomo(page);
  await expect(page.locator('.pcirc')).toHaveCount(3);
  await expect(page.locator('.pbtn')).toHaveCount(0);
  const radius = await page.locator('.pcirc').first().evaluate((e) => getComputedStyle(e).borderRadius);
  expect(radius).toContain('50%');
});

test('P5 — reset returns the full time and stops', async ({ page }) => {
  await pomo(page);
  const before = await page.locator('.fcard').first().innerText();
  await page.locator('[data-pomo="reset"]').click();
  await page.waitForTimeout(300);
  const after = await page.locator('.fcard').first().innerText();
  expect(after).toContain('25');
  expect(await page.locator('[data-pomo="start"]').count()).toBe(1);
  expect(before.length).toBeGreaterThan(0);
});

test('P6 — start really counts down and becomes pause', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomo="start"]').click();
  await expect(page.locator('[data-pomo="pause"]')).toHaveCount(1);
  const a = await page.locator('.fcard').first().innerText();
  await page.waitForTimeout(2200);
  const b = await page.locator('.fcard').first().innerText();
  expect(a).not.toBe(b);
});

test('P7 — skip moves to the other phase without counting a session', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 2, bg: 'g2' } });
  await page.locator('[data-pomo="skip"]').click();
  await page.waitForTimeout(300);
  await expect(page.locator('.pchip')).toContainText('راحة');
  await expect(page.locator('.pmeta')).toContainText('2');
});

test('P8 — the phase chip carries the accent dot', async ({ page }) => {
  await pomo(page);
  await expect(page.locator('.pchip')).toBeVisible();
  const c = await page.locator('.pchip i').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(c).toBe('rgb(220, 38, 38)');
});

test('P9 — the session number and the meta line match the data', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 3, bg: 'g2' } });
  await expect(page.locator('.fcorner')).toHaveText('3');
  await expect(page.locator('.pmeta')).toContainText('3');
  await expect(page.locator('.pmeta')).toContainText('25');
});

test('P10 — a finished focus session counts once', async ({ page }) => {
  await page.addInitScript(() => { window.__pomoTicks = 0; });
  await pomo(page, { pomo: { focus: 1, brk: 5, done: 0, bg: 'g2' } });
  await page.evaluate(() => { POMO_LEFT = 1; POMO_RUN = true; POMO_MODE = 'focus'; });
  await page.waitForTimeout(2600);
  const done = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}').done);
  expect(done).toBe(1);
});

test('P11 — rotating never resets the timer', async ({ page, viewport }) => {
  await pomo(page);
  await page.evaluate(() => { POMO_LEFT = 9 * 60 + 41; POMO_RUN = false; render(); });
  const before = await page.evaluate(() => POMO_LEFT);
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => POMO_LEFT);
  expect(after).toBe(before);
});

test('P12 — the tab labels are never clipped', async ({ page }) => {
  await pomo(page);
  const bad = await page.locator('#tabbar button span').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.getBoundingClientRect().bottom > window.innerHeight + 1).map((e) => e.textContent));
  expect(bad).toEqual([]);
});

test('P13 — the digits stay inside their card', async ({ page }) => {
  await pomo(page);
  const ok = await page.locator('.fcard').evaluateAll((els) => els.every((c) => {
    const r = c.getBoundingClientRect();
    return Array.from(c.querySelectorAll('.fh span')).every((s) => { const b = s.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; });
  }));
  expect(ok).toBe(true);
});

/* ---------------- shifting the day ---------------- */

const shift = async (page, dir = '60') => {
  const inBar = page.locator(`.bottombar [data-shift="${dir}"]`);
  if (await inBar.count() && await inBar.first().isVisible()) await inBar.first().click();
  else await page.locator(`.shiftrow [data-shift="${dir}"]`).first().click();
  await page.waitForTimeout(250);
};

test('H1 — the shift button moves every block exactly one hour', async ({ page }) => {
  const d = today();
  await open(page, { tasks: [task('a', d, '09:00', '10:00', 's-math'), task('b', d, '11:00', '12:00', 's-hist')] });
  await shift(page);
  const times = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.v1')).tasks.map((t) => [t.id, t.start, t.end]));
  expect(times).toEqual([['a', '10:00', '11:00'], ['b', '12:00', '13:00']]);
});

test('H2 — a finished task never moves', async ({ page }) => {
  const d = today();
  await open(page, { tasks: [task('a', d, '09:00', '10:00', 's-math'), task('b', d, '14:00', '15:00', 's-en', 'done')] });
  await shift(page);
  const times = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.v1')).tasks.map((t) => [t.id, t.start, t.end]));
  expect(times).toEqual([['a', '10:00', '11:00'], ['b', '14:00', '15:00']]);
});

test('H3 — a block near midnight is trimmed to 11:59 pm', async ({ page }) => {
  const d = today();
  await open(page, { tasks: [task('a', d, '23:00', '23:50', 's-ar')] });
  await shift(page);
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.v1')).tasks[0]);
  expect(t.end).toBe('23:59');
});

test('H4 — the buttons never sit on a block', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const clash = await page.evaluate(() => {
    const bar = document.querySelector('.bottombar');
    const barShown = bar && getComputedStyle(bar).display !== 'none' && bar.getBoundingClientRect().height > 0;
    const blocks = Array.from(document.querySelectorAll('.tlblk')).map((b) => b.getBoundingClientRect());
    const rects = [];
    if (barShown) rects.push(bar.getBoundingClientRect());
    const shift = document.querySelector('.shiftrow');
    if (shift && getComputedStyle(shift).display !== 'none') rects.push(shift.getBoundingClientRect());
    return rects.some((r) => blocks.some((b) => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1));
  });
  expect(clash).toBe(false);
});

/* ---------------- refresh ---------------- */

test('R1 — the HTML is fetched with no-store', async ({ page }) => {
  const headers = [];
  page.on('request', (r) => { if (r.resourceType() === 'document') headers.push(r.headers()); });
  await open(page, { tasks: fourTasks() });
  expect(headers.length).toBeGreaterThan(0);
  const h = headers[headers.length - 1];
  expect((h['cache-control'] || '') + (h['pragma'] || '')).toMatch(/no-cache|no-store/);
});

test('R2 — the update banner appears when a newer version is live', async ({ page }) => {
  await page.route('**/index.html?ts=*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/data-version="[^"]+"/, 'data-version="99.9.9"');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  await open(page, { tasks: fourTasks() });
  await expect(page.locator('#upd')).toBeVisible();
  await expect(page.locator('#updBtn')).toContainText('تحديث');
});

test('R3 — the banner button takes the new version and hides', async ({ page }) => {
  await page.route('**/index.html?ts=*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/data-version="[^"]+"/, 'data-version="99.9.9"');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  await open(page, { tasks: fourTasks() });
  await expect(page.locator('#upd')).toBeVisible();
  await page.unroute('**/index.html?ts=*');
  await Promise.all([page.waitForLoadState('load'), page.locator('#updBtn').click()]);
  await page.waitForTimeout(1500);
  await expect(page.locator('#upd')).toHaveCount(0);
});

test('R4 — the app still opens with no network', async ({ page, context }) => {
  await open(page, { tasks: fourTasks() });
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, null, { timeout: 15000 }).catch(() => {});
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(600);
  await expect(page.locator('#view')).not.toBeEmpty();
  const n = await page.evaluate(() => (JSON.parse(localStorage.getItem('planner.v1') || '{}').tasks || []).length);
  expect(n).toBe(4);
  await context.setOffline(false);
});

/* ---------------- general ---------------- */

test('G1 — no console errors anywhere', async ({ page }) => {
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e)));
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) { await page.click(`#tabbar button[data-view="${v}"]`); await page.waitForTimeout(150); }
  expect(errs).toEqual([]);
});

test('G2 — no failed requests on load', async ({ page }) => {
  const bad = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', (r) => bad.push('failed ' + r.url()));
  await open(page, { tasks: fourTasks() });
  expect(bad).toEqual([]);
});

test('G3 — nothing scrolls sideways', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await page.click(`#tabbar button[data-view="${v}"]`);
    await page.waitForTimeout(150);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, 'view ' + v).toBeLessThanOrEqual(1);
  }
});

test('G4 — no text is covered by the bars', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const bad = await page.evaluate(() => {
    const bars = ['#tabbar', '.bottombar', 'header'].map((s) => document.querySelector(s)).filter((e) => e && getComputedStyle(e).display !== 'none');
    const texts = Array.from(document.querySelectorAll('.tlblk .tl-t, .tlblk .tl-h'));
    return texts.filter((t) => {
      const r = t.getBoundingClientRect();
      if (r.width === 0) return false;
      return bars.some((b) => { const br = b.getBoundingClientRect(); return Math.min(r.right, br.right) - Math.max(r.left, br.left) > 1 && Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > 1; });
    }).map((t) => t.textContent);
  });
  expect(bad).toEqual([]);
});

test('G5 — the whole UI is Arabic and right to left', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('ar');
});

test('G6 — every page opens with content', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await page.click(`#tabbar button[data-view="${v}"]`);
    await page.waitForTimeout(150);
    await expect(page.locator('#view')).not.toBeEmpty();
  }
});

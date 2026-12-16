import { test, expect } from '@playwright/test';
import { open, fourTasks, task, today, ymd, baseState } from './fixtures.mjs';

const VIEWS = ['day', 'week', 'month', 'pomo', 'recall', 'analysis', 'settings'];
const goView = async (page, v) => {
  const sel = ['month', 'week', 'day'].includes(v) ? `#seg button[data-view="${v}"]` : `#tabbar button[data-view="${v}"]`;
  const btn = page.locator(sel).first();
  // the timer screens are full-bleed: the tab bar is hidden there, so step back first
  if (!(await btn.isVisible().catch(() => false))) {
    const back = page.locator('.badge, .pback').first();
    if (await back.count()) { await back.click({ force: true }); await page.waitForTimeout(140); }
  }
  if (await btn.isVisible().catch(() => false)) await btn.click({ force: true });
  else await page.evaluate((vv) => { state.view = vv; render(); }, v);
  await page.waitForTimeout(160);
};

const nextFriday = () => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7)); return ymd(d); };

/* ---------------- layout ---------------- */

test('L1 — four tasks a day is the ceiling', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const addBtn = page.locator('#add');
  if (await addBtn.isVisible()) await addBtn.click();
  else await page.locator('.daybar [data-add]').first().click({ force: true });
  await expect(page.locator('#sheet')).toHaveCount(0);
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
  const boxes = await page.locator('.tl-screen .tlblk').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
  expect(boxes.length).toBe(2);
  const [x, y] = boxes;
  const overlap = Math.min(x.r, y.r) - Math.max(x.l, y.l);
  expect(overlap).toBeLessThanOrEqual(1);
});

test('L4 — never more than three columns, the rest fold into +N', async ({ page }) => {
  const d = today();
  const many = [1, 2, 3, 4, 5].map((i) => task('m' + i, d, '10:00', '11:00', 's-ar', '', 'مهمة رقم ' + i));
  await open(page, { tasks: many });
  const cols = await page.locator('.tl-screen .tlblk:not(.more)').count();
  expect(cols).toBeLessThanOrEqual(3);
  await expect(page.locator('.tl-screen .tlblk.more')).toHaveCount(1);
});

test('L5 — the +N chip opens a sheet with the rest', async ({ page }) => {
  const d = today();
  const many = [1, 2, 3, 4, 5].map((i) => task('m' + i, d, '10:00', '11:00', 's-ar', '', 'مهمة رقم ' + i));
  await open(page, { tasks: many });
  await page.locator('.tl-screen .tlblk.more').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#sheet')).toContainText('مهمة رقم');
});

test('L6 — the time range reads start to end in RTL', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const txt = await page.locator('.tl-screen .tlblk .tl-h').first().innerText();
  expect(txt).toContain('\u2066');
  expect(txt.indexOf('10:00')).toBeGreaterThanOrEqual(0);
  expect(txt.indexOf('10:00')).toBeLessThan(txt.indexOf('11:00'));
});

test('L7 — the tick sits inside the card and marks the task done', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const blk = page.locator('.tl-screen .tlblk').first();
  const inside = await blk.evaluate((b) => { const m = b.querySelector('.tmark').getBoundingClientRect(); const r = b.getBoundingClientRect(); return m.left >= r.left - 1 && m.right <= r.right + 1 && m.top >= r.top - 1 && m.bottom <= r.bottom + 1; });
  expect(inside).toBe(true);
  await blk.locator('.tmark').click();
  await expect(page.locator('.tl-screen .tlblk .tmark')).toHaveClass(/on-done/);
});

test('L8 — a missed task reads as an error, not a subject colour', async ({ page }) => {
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-math')] });
  const mark = page.locator('.tl-screen .tlblk .tmark').first();
  await mark.click();
  await mark.click();
  await expect(page.locator('.tl-screen .tlblk')).toHaveClass(/st-missed/);
  await expect(page.locator('.tl-screen .tlblk .tmark')).toHaveClass(/on-missed/);
});

test('L9 — a long title is clipped, the card keeps its size', async ({ page }) => {
  const long = 'مراجعة شاملة جدا جدا لمادة التاريخ على كل الوحدات اللي خدناها من أول السنة';
  await open(page, { tasks: [task('t', today(), '10:00', '11:00', 's-hist', '', long)] });
  const t = page.locator('.tl-screen .tlblk .tl-t').first();
  const s = await t.evaluate((e) => { const cs = getComputedStyle(e); return { ell: cs.textOverflow, nowrap: cs.whiteSpace, sw: e.scrollWidth, cw: e.clientWidth, h: e.getBoundingClientRect().height }; });
  expect(s.ell).toBe('ellipsis');
  expect(s.nowrap).toBe('nowrap');
  expect(s.h).toBeLessThan(60);
  if (s.cw < 400) expect(s.sw).toBeGreaterThan(s.cw);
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
  await expect(page.locator('.tl-screen #tlnw').first()).toBeVisible();
});

test('L12 — the top bar is there on every page', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await goView(page, v);
    if (v === 'pomo') {
      // the timer runs full-bleed, so its own badge replaces the top bar
      await expect(page.locator('.badge')).toBeVisible();
      continue;
    }
    await expect(page.locator('.top')).toBeVisible();
    await expect(page.locator('#rf')).toBeVisible();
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
  await goView(page, 'week');
  await expect(page.locator('.pgoalgrid')).toHaveCount(0);
});

test('L17 — the day prints on one A4 page', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  expect(pages).toBe(1);
});

/* ---------------- pomodoro ---------------- */

const pomo = async (page, extra = {}) => {
  await open(page, { view: 'pomo', ...extra });
  /* the digit fonts land after first paint and move the cards a little */
  await page.evaluate(() => (document.fonts ? document.fonts.ready : null)).catch(() => {});
  await page.waitForTimeout(150);
};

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

test('P3 — each digit fills its own tile', async ({ page }) => {
  await pomo(page);
  const ratios = await page.locator('.fcard > .fdigits > .fnum').evaluateAll((els) => els.map((t) => {
    const sp = t.querySelector('span');
    const range = document.createRange();
    range.selectNodeContents(sp);
    return range.getBoundingClientRect().height / t.getBoundingClientRect().height;
  }));
  expect(ratios.length).toBe(4);
  ratios.forEach((r) => expect(r).toBeGreaterThan(0.72));
});

test('P4 — three small rounded-square buttons, no text buttons', async ({ page }) => {
  await pomo(page);
  await expect(page.locator('.pcirc')).toHaveCount(3);
  await expect(page.locator('.pbtn')).toHaveCount(0);
  const boxes = await page.locator('.pcirc').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), rad: Math.round(parseFloat(getComputedStyle(e).borderTopLeftRadius)) };
  }));
  boxes.forEach((b) => {
    expect(b.w).toBeGreaterThanOrEqual(44);
    expect(Math.abs(b.w - b.h)).toBeLessThan(2);
    expect(b.rad).toBeGreaterThanOrEqual(11);
    expect(b.rad).toBeLessThanOrEqual(14);
  });
});

test('P5 — reset returns the full time and stops', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomocfg-open]').first().click();
  await page.locator('[data-pomo="reset"]').click();
  await page.locator('.pback').click();
  await page.waitForTimeout(200);
  const after = await page.locator('.fclock').innerText();
  expect(after.replace(/\s/g, '')).toContain('25');
  expect(await page.locator('[data-pomo="start"]').count()).toBe(1);
});

test('P6 — start really counts down and becomes pause', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomo="start"]').click();
  await expect(page.locator('[data-pomo="pause"]')).toHaveCount(1);
  const a = await page.locator('.fclock').innerText();
  await page.waitForTimeout(2200);
  const b = await page.locator('.fclock').innerText();
  expect(a).not.toBe(b);
});

test('P7 — skip moves to the other phase without counting a session', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 2, bg: 'g2', skin: 'black', font: 'inter' } });
  await page.locator('[data-pomocfg-open]').first().click();
  await page.locator('[data-pomo="skip"]').click();
  await page.locator('.pback').click();
  await page.waitForTimeout(200);
  await expect(page.locator('.badge')).toContainText('راحة');
  await expect(page.locator('.fcorner')).toHaveText('02');
});

test('P8 — the phase badge carries the red dot', async ({ page }) => {
  await pomo(page);
  await expect(page.locator('.badge')).toBeVisible();
  const c = await page.locator('.badge i').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(c).toBe('rgb(255, 59, 48)');
});

test('P9 — the session number sits in the corner and no meta line is left', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 3, bg: 'g2', skin: 'black', font: 'inter' } });
  await expect(page.locator('.fcorner')).toHaveText('03');
  await expect(page.locator('.pmeta')).toHaveCount(0);
});

test('P10 — a finished focus session counts once', async ({ page }) => {
  await pomo(page, { pomo: { focus: 1, brk: 5, done: 0, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 60, run: false, endAt: 0 } });
  await page.evaluate(() => { POMO_MODE = 'focus'; POMO_RUN = true; POMO_END = Date.now() - 500; pomoTick(); pomoTick(); });
  await page.waitForTimeout(300);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}'));
  expect(st.done).toBe(1);
  expect(st.mode).toBe('brk');
});

test('P21 — a running timer resumes from the clock after a reload', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 0, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 1500, run: true, endAt: Date.now() + 300000 } });
  const before = await page.evaluate(() => POMO_LEFT);
  expect(before).toBeGreaterThan(250);
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => POMO_LEFT);
  expect(after).toBeLessThan(before);
  expect(await page.locator('[data-pomo="pause"]').count()).toBe(1);
});

test('P22 — the countdown is read off the wall clock, not a tick counter', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 0, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 1500, run: true, endAt: Date.now() + 120000 } });
  // pretend the tab was throttled for two minutes
  await page.evaluate(() => { POMO_END = Date.now() - 1000; pomoTick(); });
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}'));
  expect(st.done).toBe(1);
  expect(st.mode).toBe('brk');
  expect(st.run).toBe(false);
});

test('P23 — the session count survives a reload', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 4, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 1500, run: false, endAt: 0 } });
  await expect(page.locator('.fcorner')).toHaveText('04');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(400);
  await goView(page, 'pomo');
  await expect(page.locator('.fcorner')).toHaveText('04');
  const done = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}').done);
  expect(done).toBe(4);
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

test('P13 — the digits stay inside the card and never touch', async ({ page }) => {
  await pomo(page);
  const r = await page.locator('.fcard').first().evaluate((c) => {
    const cr = c.getBoundingClientRect();
    const spans = Array.from(c.querySelectorAll(':scope > .fdigits > .fnum > span'))
      .map((s) => s.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return {
      inside: spans.every((b) => b.left >= cr.left + 1 && b.right <= cr.right - 1 && b.top >= cr.top - 1 && b.bottom <= cr.bottom + 1),
      gap: spans.length === 2 ? spans[1].left - spans[0].right : -1,
    };
  });
  expect(r.inside).toBe(true);
  expect(r.gap).toBeGreaterThan(2);
});

test('P14 — the digits wear the theme colour, silver by default', async ({ page }) => {
  await pomo(page);
  const def = await page.locator('.fnum span').first().evaluate((e) => getComputedStyle(e).color);
  expect(def).toBe('rgb(201, 201, 201)');
  await page.locator('[data-pomocfg-open]').first().click();
  await page.locator('[data-psk="red"]').click();
  await page.locator('.pback').click();
  await page.waitForTimeout(200);
  const red = await page.locator('.fnum span').first().evaluate((e) => getComputedStyle(e).color);
  expect(red).toBe('rgb(255, 138, 138)');
});

test('P15 — the split line sits at 49% of the card', async ({ page }) => {
  await pomo(page);
  const r = await page.locator('.fcard').first().evaluate((c) => {
    const sp = c.querySelector('.fsplit').getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    return { top: (sp.top - cr.top) / cr.height, h: sp.height };
  });
  expect(r.top).toBeGreaterThan(0.47);
  expect(r.top).toBeLessThan(0.51);
  expect(r.h).toBeGreaterThanOrEqual(3);
});

test('P16 — six themes, and the pick survives a reload', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomocfg-open]').first().click();
  await expect(page.locator('[data-psk]')).toHaveCount(6);
  await page.locator('[data-psk="forest"]').click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}').skin);
  expect(stored).toBe('forest');
  await page.locator('.pback').click();
  await page.waitForTimeout(200);
  expect(await page.locator('.pomo.sk-forest').count()).toBe(1);
});

test('P17 — six or more digit fonts, the pick applies and persists', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomocfg-open]').first().click();
  await page.locator('[data-ptab="font"]').click();
  const n = await page.locator('[data-pfont]').count();
  expect(n).toBeGreaterThanOrEqual(6);
  await page.locator('[data-pfont="orbitron"]').click();
  await page.locator('.pback').click();
  await page.waitForTimeout(200);
  const fam = await page.locator('.fcard > .fdigits > .fnum > span').first().evaluate((e) => getComputedStyle(e).fontFamily);
  expect(fam.toLowerCase()).toContain('orbitron');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('planner.pomo') || '{}').font);
  expect(stored).toBe('orbitron');
});


test('P20 — the refresh button lives in the timer settings, not on the timer', async ({ page }) => {
  await pomo(page);
  await expect(page.locator('.pomo #rf')).toHaveCount(0);
  await page.locator('[data-pomocfg-open]').first().click();
  await expect(page.locator('.pset [data-refresh]')).toHaveCount(1);
  const box = await page.locator('.pset [data-refresh]').boundingBox();
  expect(box.width).toBeGreaterThan(60);
  expect(box.height).toBeGreaterThanOrEqual(44);
});


test('P24 — the digits always show the timer, never a stale value', async ({ page }) => {
  await pomo(page, { pomo: { focus: 25, brk: 5, done: 0, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 1500, run: true, endAt: Date.now() + 90000 } });
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const r = await page.evaluate(() => ({
      shown: Array.from(document.querySelectorAll('#fcmin > .fdigits .fnum span')).map((e) => e.textContent).join('') + ':' +
        Array.from(document.querySelectorAll('#fcsec > .fdigits .fnum span')).map((e) => e.textContent).join(''),
      model: pomoMMSS().join(':'),
      left: POMO_LEFT,
    }));
    if (!r.shown) continue;            /* a repaint was mid-flight */
    expect(r.shown, 'face must equal the timer').toBe(r.model);
    seen.push(r.left);
    await page.waitForTimeout(120);
  }
  for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
});

test('P25 — pause freezes the time and resume carries on from it', async ({ page }) => {
  await pomo(page);
  await page.locator('[data-pomo="start"]').click();
  await page.waitForTimeout(1400);
  await page.locator('[data-pomo="pause"]').click();
  const paused = await page.evaluate(() => POMO_LEFT);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => POMO_LEFT)).toBe(paused);
  const shown = await page.evaluate(() => Array.from(document.querySelectorAll('#fcmin > .fdigits .fnum span')).map((e) => e.textContent).join('') + ':' + Array.from(document.querySelectorAll('#fcsec > .fdigits .fnum span')).map((e) => e.textContent).join(''));
  expect(shown).toBe(await page.evaluate(() => pomoMMSS().join(':')));
  await page.locator('[data-pomo="start"]').click();
  await page.waitForTimeout(1600);
  expect(await page.evaluate(() => POMO_LEFT)).toBeLessThan(paused);
});


test('P26 — the digits read left to right and there is only one face', async ({ page }) => {
  await pomo(page);
  const r = await page.evaluate(() => {
    const card = document.getElementById('fcmin');
    const sp = card.querySelectorAll(':scope > .fdigits .fnum span');
    return {
      leaves: document.querySelectorAll('.fhalf').length,
      spans: card.querySelectorAll('.fnum span').length,
      order: sp.length === 2 ? sp[0].getBoundingClientRect().left < sp[1].getBoundingClientRect().left : null,
      text: Array.from(sp).map((e) => e.textContent).join(''),
      model: pomoMMSS()[0],
    };
  });
  expect(r.leaves).toBe(0);                       // no flip leaves to paint an old number
  expect(r.spans).toBe(2);                        // one face per card
  expect(r.order, 'digits must read 25, never 52').toBe(true);
  expect(r.text).toBe(r.model);
});


test('P27 — the study hours count focus minutes only, today/week/year/total', async ({ page }) => {
  const t = today();
  const d1 = new Date(); d1.setDate(d1.getDate() - 1);
  const d2 = new Date(); d2.setDate(d2.getDate() - 2);
  const pad2 = (n) => String(n).padStart(2, '0');
  const y1 = `${d1.getFullYear()}-${pad2(d1.getMonth() + 1)}-${pad2(d1.getDate())}`;
  const y2 = `${d2.getFullYear()}-${pad2(d2.getMonth() + 1)}-${pad2(d2.getDate())}`;
  await pomo(page, { pomo: { focus: 50, brk: 10, done: 2, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 3000, run: false, endAt: 0,
    log: [{ d: t, min: 100 }, { d: y1, min: 50 }, { d: y2, min: 150 }] } });
  const cells = await page.locator('.pst').evaluateAll((els) => els.map((e) => ({ v: e.querySelector('b').textContent, k: e.querySelector('span').textContent })));
  const by = {};
  cells.forEach((c) => { by[c.k] = c.v; });
  expect(by['النهارده']).toBe('1:40');
  expect(by['الأسبوع']).toBe('5:00');
  expect(by['السنة']).toBe('5:00');
  expect(by['الإجمالي']).toBe('5:00');
});

test('P28 — the round counter follows the finished sessions', async ({ page }) => {
  await pomo(page, { pomo: { focus: 50, brk: 10, done: 6, bg: 'g2', skin: 'black', font: 'inter', mode: 'focus', left: 3000, run: false, endAt: 0, log: [] } });
  await expect(page.locator('.pround')).toContainText('دي الدورة');
  await expect(page.locator('.pround')).toContainText('التانية');
  await expect(page.locator('.pround')).toContainText('3 من 4');
});

test('P29 — a study time is saved and the reminders carry the right words', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await open(page, { tasks: [] });
  await goView(page, 'settings');
  await page.evaluate(() => { SET.sessions = []; setSave(); render(); });
  await page.locator('#stime').fill('23:59');
  await page.locator('[data-stadd]').click();
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => (JSON.parse(localStorage.getItem('planner.settings') || '{}').sessions || []));
  expect(saved.length).toBe(1);
  expect(saved[0].time).toBe('23:59');
  // pretend the session starts in exactly 60 / 10 / 0 minutes
  const hit = await page.evaluate(() => {
    const out = [];
    [60, 10, 0].forEach((m) => {
      const d = new Date(Date.now() + m * 60000);
      SET.sessions = [{ id: 'x', time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }];
      localStorage.setItem('planner.notif.fired', '{}');
      studyTick();
      out.push(window.__lastNote ? window.__lastNote.body : '');
    });
    return out;
  });
  expect(hit[0]).toContain('فاضل ساعة');
  expect(hit[1]).toContain('عشرة دقايق');
  expect(hit[2]).toContain('المذاكرة بدأت');
});

test('P30 — missing a task speaks the gruff line', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  await goView(page, 'day');
  const id = await page.evaluate(() => state.tasks[0].id);
  await page.evaluate((tid) => cycleMark(tid), id);
  await page.evaluate((tid) => cycleMark(tid), id);
  const said = await page.evaluate(() => window.__lastSay || null);
  expect(said).not.toBeNull();
  expect(said.tone).toBe('gruff');
});

test('P18 — the badge bites into the top edge of the first card', async ({ page }) => {
  await pomo(page);
  const r = await page.evaluate(() => {
    const b = document.querySelector('.badge').getBoundingClientRect();
    const c = document.querySelector('.fcard').getBoundingClientRect();
    return { overlap: b.bottom - c.top, above: c.top - b.top };
  });
  expect(r.overlap).toBeGreaterThan(6);
  expect(r.above).toBeGreaterThan(6);
});

test('P19 — every card carries a darker layer behind it', async ({ page }) => {
  await pomo(page);
  const r = await page.evaluate(() => {
    const back = document.querySelector('.fback').getBoundingClientRect();
    const card = document.querySelector('.fcard').getBoundingClientRect();
    return { up: card.top - back.top, inset: back.left - card.left };
  });
  expect(r.up).toBeGreaterThanOrEqual(6);
  expect(r.up).toBeLessThanOrEqual(10);
  expect(r.inset).toBeGreaterThan(4);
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

test('H4 — the buttons never sit on a block in landscape', async ({ page, viewport }) => {
  test.skip(viewport.width < viewport.height, 'portrait keeps the floating bar by design');
  await open(page, { tasks: fourTasks() });
  const clash = await page.evaluate(() => {
    const bar = document.querySelector('.bottombar');
    const barShown = bar && getComputedStyle(bar).display !== 'none' && bar.getBoundingClientRect().height > 0;
    const blocks = Array.from(document.querySelectorAll('.tl-screen .tlblk')).map((b) => b.getBoundingClientRect());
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
  const h = headers[headers.length - 1] || {};
  const swUrl = (process.env.BASE_URL || '').replace(/\/+$/, '') + '/sw.js';
  const sw = await (await page.request.get(swUrl)).text();
  const headerOk = /no-cache|no-store/.test((h['cache-control'] || '') + (h['pragma'] || ''));
  expect(headerOk || /cache:\s*'no-store'/.test(sw)).toBe(true);
});

test.describe('banner (worker off so the route can answer)', () => {
test.use({ serviceWorkers: 'block' });

test('R2 — the update banner appears when a newer version is live', async ({ page }) => {
  await page.route(/index\.html\?ts=\d+/, async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/data-version="[^"]+"/, 'data-version="99.9.9"');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  await open(page, { tasks: fourTasks() });
  await expect(page.locator('#upd')).toBeVisible();
  await expect(page.locator('#updBtn')).toContainText('تحديث');
});

test('R3 — the banner button takes the new version and hides', async ({ page }) => {
  await page.route(/index\.html\?ts=\d+/, async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/data-version="[^"]+"/, 'data-version="99.9.9"');
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
  await open(page, { tasks: fourTasks() });
  await expect(page.locator('#upd')).toBeVisible();
  await page.unroute(/index\.html\?ts=\d+/);
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }).catch(() => {}), page.locator('#updBtn').click()]);
  await page.waitForTimeout(1500);
  await expect(page.locator('#upd')).not.toBeVisible();
});

});

test('R4 — the app keeps a full offline copy of itself', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 20000 });
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const shell = names.filter((n) => n.indexOf('planner-') === 0);
    if (!shell.length) return { names, shell: false, index: false, sound: false };
    const c = await caches.open(shell[0]);
    const keys = await c.keys();
    const urls = keys.map((k) => k.url);
    return {
      names,
      shell: true,
      index: urls.some((u) => u.indexOf('/index.html') >= 0),
      sound: urls.some((u) => u.indexOf('shatr.mp3') >= 0),
      manifest: urls.some((u) => u.indexOf('manifest.webmanifest') >= 0),
    };
  });
  expect(cached.shell).toBe(true);
  expect(cached.index).toBe(true);
  expect(cached.sound).toBe(true);
  expect(cached.manifest).toBe(true);
  const n = await page.evaluate(() => (JSON.parse(localStorage.getItem('planner.v1') || '{}').tasks || []).length);
  expect(n).toBe(4);
});

/* ---------------- general ---------------- */


test('R6 — with the network off the app still opens and the data is still there', async ({ page, context }) => {
  await open(page, { tasks: fourTasks() });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1400);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.evaluate(() => localStorage.setItem('offline-probe', 'kept-' + Date.now()));
  const probe = await page.evaluate(() => localStorage.getItem('offline-probe'));
  await context.setOffline(true);
  let opened = true;
  try { await page.reload({ waitUntil: 'load', timeout: 12000 }); } catch (e) { opened = false; }
  await page.waitForTimeout(500);
  expect(opened, 'the app must open with no network').toBe(true);
  const len = await page.evaluate(() => (document.getElementById('view') || {}).innerHTML?.length || 0);
  expect(len).toBeGreaterThan(200);
  expect(await page.evaluate(() => localStorage.getItem('offline-probe'))).toBe(probe);
  const tasks = await page.evaluate(() => (JSON.parse(localStorage.getItem('planner.v1') || '{}').tasks || []).length);
  expect(tasks).toBe(4);
  await context.setOffline(false);
});

test('G1 — no console errors anywhere', async ({ page }) => {
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e)));
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) { await goView(page, v); }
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
    await goView(page, v);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, 'view ' + v).toBeLessThanOrEqual(1);
  }
});

test('G4 — no text is covered by the header, and the tab bar has its room', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const pad = await page.evaluate(() => {
    const bar = document.querySelector('#tabbar');
    const pb = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    return { bar: bar ? bar.getBoundingClientRect().height : 0, pb };
  });
  expect(pad.pb).toBeGreaterThanOrEqual(pad.bar - 2);
  const opaque = await page.evaluate(() => {
    const h = document.querySelector('header');
    const cs = getComputedStyle(h);
    const bg = cs.backgroundColor;
    const alpha = bg.startsWith('rgba') ? parseFloat(bg.split(',')[3]) : 1;
    return { alpha, hasBlur: (cs.backdropFilter || cs.webkitBackdropFilter || 'none') !== 'none' };
  });
  expect(opaque.alpha === 1 || opaque.hasBlur).toBe(true);
});

test('G5 — the whole UI is Arabic and right to left', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  const meta = async () => page.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang })).catch(() => null);
  let m = await meta();
  if (!m) { await page.waitForLoadState('load').catch(() => {}); m = await meta(); }
  expect(m.dir).toBe('rtl');
  expect(m.lang).toBe('ar');
});

test('G6 — every page opens with content', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await goView(page, v);
    await expect(page.locator('#view')).not.toBeEmpty();
  }
});

test('H5 — the refresh button is on every page and reloads onto a new version', async ({ page }) => {
  await open(page, { tasks: fourTasks() });
  for (const v of VIEWS) {
    await goView(page, v);
    if (v === 'pomo') continue; // the timer runs full-bleed by design
    const box = await page.locator('#rf').boundingBox();
    expect(box, 'refresh button on ' + v).not.toBeNull();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual((await page.viewportSize()).height + 1);
  }
  const before = await page.evaluate(() => document.documentElement.getAttribute('data-version'));
  await Promise.all([page.waitForURL(/\?v=\d+/, { timeout: 8000 }).catch(() => {}), page.locator('#rf').click()]);
  await page.waitForTimeout(1800);
  expect(page.url()).toMatch(/\?v=\d+/);
  const after = await page.evaluate(() => document.documentElement.getAttribute('data-version'));
  expect(after).toBeTruthy();
  expect(typeof before).toBe('string');
  const kept = await page.evaluate(() => (JSON.parse(localStorage.getItem('planner.v1') || '{}').tasks || []).length);
  expect(kept).toBe(4);
});

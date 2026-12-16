import { chromium } from '@playwright/test';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
await p.goto('https://ma7ame9.github.io/planner/', { waitUntil: 'load', timeout: 30000 });
try { await p.evaluate(() => navigator.serviceWorker.ready); } catch (e) {}
await p.waitForTimeout(2200);
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1200);
await p.evaluate(() => { state.view = 'settings'; render(); });
await p.waitForTimeout(400);
const info = await p.evaluate(() => {
  const card = Array.from(document.querySelectorAll('.toolcard')).find(c => c.textContent.includes('الإصدار'));
  return {
    pageVersion: document.documentElement.getAttribute('data-version'),
    versionText: card ? card.querySelector('.aline').textContent.trim() : 'missing',
    refreshBtn: !!document.querySelector('[data-refresh]'),
    controlled: !!navigator.serviceWorker.controller,
  };
});
const caches = await p.evaluate(async () => { const ks = await caches.keys(); return ks; });
console.log(JSON.stringify({ ...info, caches }, null, 1));
await p.screenshot({ path: '/tmp/printtest/live-settings.png' });
await b.close();

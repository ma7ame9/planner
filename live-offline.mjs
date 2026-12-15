import { chromium } from '@playwright/test';
const URL = process.argv[2] || 'https://ma7ame9.github.io/planner/';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'load', timeout: 30000 });
try { await p.evaluate(() => navigator.serviceWorker.ready); } catch (e) {}
await p.waitForTimeout(2500);
const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
const cachesList = await p.evaluate(async () => { const ks = await caches.keys(); const o = {}; for (const k of ks){ const c = await caches.open(k); o[k] = (await c.keys()).length; } return o; });
await p.evaluate(() => localStorage.setItem('live-probe', 'kept-777'));
await ctx.setOffline(true);
let opened = true;
try { await p.reload({ waitUntil: 'load', timeout: 15000 }); } catch (e) { opened = false; }
await p.waitForTimeout(800);
const viewLen = await p.evaluate(() => (document.getElementById('view') || {}).innerHTML?.length || 0).catch(() => -1);
const probe = await p.evaluate(() => localStorage.getItem('live-probe')).catch(() => 'gone');
console.log(JSON.stringify({ controlled, cachesList, offlineReloadOpened: opened, viewLen, probe }, null, 1));
await ctx.setOffline(false);
await b.close();

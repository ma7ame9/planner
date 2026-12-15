import { chromium } from '@playwright/test';
const URL = 'https://ma7ame9.github.io/planner/?v=470';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'load', timeout: 30000 });
try { await p.evaluate(() => navigator.serviceWorker.ready); } catch (e) {}
await p.waitForTimeout(2500);
const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
const caches = await p.evaluate(async () => { const ks = await caches.keys(); const o = {}; for (const k of ks){ const c = await caches.open(k); o[k] = (await c.keys()).length; } return o; });
// write a real task through the app, like he would
await p.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('planner.v1') || '{}');
  st.tasks = st.tasks || [];
  st.tasks.push({ id: 'off1', title: 'مهمة اتكتبت قبل ما النت يقطع', date: new Date().toISOString().slice(0,10), start: '09:00', end: '10:00', dur: 60, subjectId: st.subjects && st.subjects[0] ? st.subjects[0].id : '', status: '', done: false, createdAt: 1 });
  st.view = 'day';
  localStorage.setItem('planner.v1', JSON.stringify(st));
});
await p.evaluate(() => location.reload());
await p.waitForTimeout(1500);
await ctx.setOffline(true);
let opened = true;
try { await p.reload({ waitUntil: 'load', timeout: 15000 }); } catch (e) { opened = false; }
await p.waitForTimeout(1200);
const res = await p.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('planner.v1') || '{}');
  return { viewLen: (document.getElementById('view') || {}).innerHTML.length,
    tasks: (st.tasks || []).length,
    hasTask: (st.tasks || []).some(t => t.id === 'off1'),
    online: navigator.onLine,
    version: document.documentElement.getAttribute('data-version') };
});
await p.screenshot({ path: '/tmp/printtest/offline-live.png' });
console.log(JSON.stringify({ controlled, caches, offlineReloadOpened: opened, ...res }, null, 1));
await ctx.setOffline(false);
await b.close();

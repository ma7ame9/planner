import { chromium } from '@playwright/test';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'load' });
await p.evaluate(() => navigator.serviceWorker.ready);
await p.waitForTimeout(1500);
console.log('A controlled:', await p.evaluate(() => !!navigator.serviceWorker.controller));
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(500);
console.log('B controlled after 2nd load:', await p.evaluate(() => !!navigator.serviceWorker.controller));
await p.evaluate(() => localStorage.setItem('probe', 'kept-123'));
await ctx.setOffline(true);
let ok = true;
try { await p.reload({ waitUntil: 'load', timeout: 8000 }); } catch (e) { ok = false; console.log('reload err', String(e).slice(0,80)); }
await p.waitForTimeout(600);
console.log('C offline reload ok:', ok, '| title:', await p.title().catch(()=>'-'), '| view len:', await p.evaluate(() => (document.getElementById('view')||{}).innerHTML?.length||0).catch(()=>-1), '| probe:', await p.evaluate(() => localStorage.getItem('probe')).catch(()=>'gone'));
await ctx.setOffline(false);
await b.close();

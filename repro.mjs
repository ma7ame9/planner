import { chromium } from '@playwright/test';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 360, height: 804 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36' });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('planner.pomo', JSON.stringify({focus:50,brk:10,done:0,bg:'g2',skin:'sand',font:'inter',mode:'focus',left:3000,run:false,endAt:0})));
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(400);
await p.evaluate(() => { state.view = 'pomo'; render(); });
await p.waitForTimeout(300);
// press start / pause like the recording
await p.locator('[data-pomo="start"]').click();
await p.waitForTimeout(900);
await p.locator('[data-pomo="pause"]').click();
await p.waitForTimeout(400);
await p.locator('[data-pomo="start"]').click();
const samples = [];
for (let i = 0; i < 60; i++) {
  samples.push(await p.evaluate(() => {
    const read = (sel) => Array.from(document.querySelectorAll(sel + ' .fnum span')).map(e => e.textContent).join('');
    const c = document.getElementById('fcsec');
    return {
      fl: c.classList.contains('fl'),
      main: read('#fcsec > .fdigits'),
      top: read('#fcsec > .fhalf.ftop > .fdigits'),
      bot: read('#fcsec > .fhalf.fbot > .fdigits'),
      min: read('#fcmin > .fdigits'),
      model: pomoMMSS().join(':'),
      face: read('#fcmin > .fdigits') + ':' + read('#fcsec > .fdigits'),
      spans: document.querySelectorAll('#fcsec .fnum span').length,
      order: (function(){ const sp = document.querySelectorAll('#fcmin .fnum span'); return sp.length===2 ? (sp[0].getBoundingClientRect().left < sp[1].getBoundingClientRect().left ? 'ltr' : 'rtl') : 'n/a'; })(),
      left: POMO_LEFT,
    };
  }));
  await p.waitForTimeout(100);
}
const bad = samples.filter(s => s.fl && s.top && s.main && s.top !== s.main);
console.log('samples', samples.length, 'flip-with-different-top', bad.length);
const mism = samples.filter(x => x.face !== x.model);
console.log('face != model:', mism.length, mism.slice(0,4).map(x=>x.face+' vs '+x.model));
console.log('spans per card:', samples[0].spans, '| digit order:', samples[0].order);
const seen = samples.map(x=>x.left);
console.log('monotonic:', seen.every((v,i)=> i===0 || v <= seen[i-1]), 'first', seen[0], 'last', seen[seen.length-1]);
console.log(bad.slice(0, 6));
console.log('visible pairs (main/top when flipping):', samples.filter(s=>s.fl).slice(0,8).map(s=>s.top+'|'+s.main));
await p.screenshot({ path: '/tmp/printtest/repro.png' });
await b.close();

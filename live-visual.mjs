import { chromium } from '@playwright/test';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = new Date(); const yest = new Date(); yest.setDate(yest.getDate()-1);

async function seed(p, {todayMin, yestMin, done, sessions}) {
  await p.addInitScript((d) => {
    localStorage.setItem('planner.pomo', JSON.stringify(d.pomo));
    localStorage.setItem('planner.settings', JSON.stringify(d.settings));
    localStorage.setItem('planner.v1', JSON.stringify({subjects:[{id:'s-math',name:'Math',color:'#2563eb'}],tasks:[],view:'pomo',cursor:d.t,cursor2:0,planStart:'2026-01-01',markHint:true,filter:[],mode:{month:'paper',week:'goals'},paper:{months:{},weeks:{}}}));
  }, {pomo:{focus:25,brk:5,done,sessions:undefined,log:[{d:ymd(today),min:todayMin},{d:ymd(yest),min:yestMin},{d:'2026-11-02',min:90}].filter(x=>x.min>0)}, settings:{stage:'ثانية بكالوريا',theme:'dark',accent:'#dc2626',sessions}, t: ymd(today)});
}

// scenario A: today more than yesterday -> warm
const pA = await ctx.newPage();
await seed(pA, {todayMin:120, yestMin:60, done:5, sessions:[{id:'a',time:'16:00'},{id:'b',time:'20:30'}]});
await pA.goto('https://ma7ame9.github.io/planner/index.html', {waitUntil:'load'});
await pA.waitForSelector('#view'); await pA.waitForTimeout(600);
const A = await pA.evaluate(() => ({
  version: document.documentElement.getAttribute('data-version'),
  stats: Array.from(document.querySelectorAll('.pstats .pst')).map(e=>e.querySelector('b').textContent+' '+e.querySelector('span').textContent),
  round: (document.querySelector('.pround')||{}).textContent,
  face: Array.from(document.querySelectorAll('.fcard')).map(e=>e.getAttribute('data-v')),
}));
// force a finished focus session to hear the note
await pA.evaluate(() => { window.__lastNote = null; POMO_MODE='focus'; POMO_RUN=true; POMO_END=Date.now()-500; pomoTick(); pomoTick(); });
await pA.waitForTimeout(300);
A.note = await pA.evaluate(() => window.__lastNote);
A.doneAfter = await pA.evaluate(() => POMO.done);
A.roundAfter = await pA.evaluate(() => (document.querySelector('.pround')||{}).textContent);
await pA.screenshot({ path: '/tmp/printtest/live-pomo-stats.png' });

// scenario B: today less than yesterday -> gruff
const pB = await ctx.newPage();
await seed(pB, {todayMin:40, yestMin:150, done:1, sessions:[{id:'a',time:'16:00'}]});
await pB.goto('https://ma7ame9.github.io/planner/index.html', {waitUntil:'load'});
await pB.waitForSelector('#view'); await pB.waitForTimeout(500);
await pB.evaluate(() => { window.__lastNote = null; POMO_MODE='focus'; POMO_RUN=true; POMO_END=Date.now()-500; pomoTick(); pomoTick(); });
await pB.waitForTimeout(300);
const B = await pB.evaluate(() => ({ note: window.__lastNote, stats: Array.from(document.querySelectorAll('.pstats .pst')).map(e=>e.querySelector('b').textContent+' '+e.querySelector('span').textContent) }));

// scenario C: settings card on live
const pC = await ctx.newPage();
await seed(pC, {todayMin:120, yestMin:60, done:5, sessions:[{id:'a',time:'16:00'},{id:'b',time:'20:30'}]});
await pC.goto('https://ma7ame9.github.io/planner/index.html', {waitUntil:'load'});
await pC.waitForSelector('#view'); await pC.waitForTimeout(500);
await pC.evaluate(() => { state.view='settings'; render(); });
await pC.waitForTimeout(400);
const C = await pC.evaluate(() => {
  const card = Array.from(document.querySelectorAll('.toolcard')).find(c=>c.textContent.includes('مواعيد المذاكرة'));
  return { hasCard: !!card, text: card ? card.innerText.replace(/\n+/g,' | ') : 'missing', versionCard: (Array.from(document.querySelectorAll('.toolcard')).find(c=>c.textContent.includes('الإصدار'))||{}).innerText };
});
await pC.screenshot({ path: '/tmp/printtest/live-settings-times.png' });
console.log(JSON.stringify({A,B,C}, null, 1));
await b.close();

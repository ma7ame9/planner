import { chromium } from '@playwright/test';
const b = await chromium.launch();
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = new Date();
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const out = {};
async function run(label, minsAhead) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const t = new Date(Date.now()+minsAhead*60000);
  await p.addInitScript((d) => {
    localStorage.setItem('planner.pomo', JSON.stringify({focus:25,brk:5,done:0,log:[]}));
    localStorage.setItem('planner.settings', JSON.stringify({stage:'ثانية بكالوريا',theme:'dark',accent:'#dc2626',sessions:[{id:'s1',time:d.tm}]}));
    localStorage.setItem('planner.v1', JSON.stringify({subjects:[],tasks:[],view:'pomo',cursor:d.t,planStart:'2026-01-01',markHint:true,filter:[],mode:{month:'paper',week:'goals'},paper:{months:{},weeks:{}}}));
  }, {tm: hm(t), t: ymd(today)});
  await p.goto('https://ma7ame9.github.io/planner/index.html', {waitUntil:'load'});
  await p.waitForSelector('#view'); await p.waitForTimeout(400);
  // pretend permission granted + spy on the SW notification call
  await p.evaluate(() => {
    try { Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true }); } catch(e) {}
    window.__swNotes = [];
    const reg = navigator.serviceWorker && navigator.serviceWorker.controller ? null : null;
    try {
      const proto = ServiceWorkerRegistration.prototype;
      proto.showNotification = function (title, opts) { window.__swNotes.push({ title, body: opts && opts.body, tag: opts && opts.tag, vibrate: opts && opts.vibrate, dir: opts && opts.dir }); return Promise.resolve(); };
    } catch(e) {}
    window.__lastNote = null; window.__lastSay = null; studyTick();
  });
  await p.waitForTimeout(700);
  out[label] = await p.evaluate(() => ({ note: window.__lastNote, say: window.__lastSay, sw: window.__swNotes }));
  await ctx.close();
}
await run('h1', 60);
await run('m10', 10);
await run('now', 0);
console.log(JSON.stringify(out, null, 1));
await b.close();

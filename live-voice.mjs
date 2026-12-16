import { chromium } from '@playwright/test';
const b = await chromium.launch();
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = new Date(); const yest = new Date(); yest.setDate(yest.getDate()-1);
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

async function page(seedPomo, sessions) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.grantPermissions(['notifications'], { origin: 'https://ma7ame9.github.io' });
  const p = await ctx.newPage();
  await p.addInitScript((d) => {
    localStorage.setItem('planner.pomo', JSON.stringify(d.pomo));
    localStorage.setItem('planner.settings', JSON.stringify(d.settings));
    localStorage.setItem('planner.v1', JSON.stringify({subjects:[],tasks:[],view:'pomo',cursor:d.t,planStart:'2026-01-01',markHint:true,filter:[],mode:{month:'paper',week:'goals'},paper:{months:{},weeks:{}}}));
  }, {pomo: seedPomo, settings:{stage:'ثانية بكالوريا',theme:'dark',accent:'#dc2626',sessions}, t: ymd(today)});
  await p.goto('https://ma7ame9.github.io/planner/index.html', {waitUntil:'load'});
  await p.waitForSelector('#view'); await p.waitForTimeout(500);
  return {p, ctx};
}

const out = {};
// A: today > yesterday -> warm
{
  const {p, ctx} = await page({focus:25,brk:5,done:5,log:[{d:ymd(today),min:120},{d:ymd(yest),min:60}]}, []);
  await p.evaluate(() => { window.__lastSay=null; POMO_MODE='focus'; POMO_RUN=true; POMO_END=Date.now()-500; pomoTick(); pomoTick(); });
  await p.waitForTimeout(300);
  out.warm = await p.evaluate(() => ({say: window.__lastSay, round: (document.querySelector('.pround')||{}).textContent}));
  await ctx.close();
}
// B: today < yesterday -> gruff
{
  const {p, ctx} = await page({focus:25,brk:5,done:1,log:[{d:ymd(today),min:40},{d:ymd(yest),min:150}]}, []);
  await p.evaluate(() => { window.__lastSay=null; POMO_MODE='focus'; POMO_RUN=true; POMO_END=Date.now()-500; pomoTick(); pomoTick(); });
  await p.waitForTimeout(300);
  out.gruff = await p.evaluate(() => window.__lastSay);
  await ctx.close();
}
// C: round complete (done=3 -> finish makes 4) -> round line
{
  const {p, ctx} = await page({focus:25,brk:5,done:3,log:[{d:ymd(today),min:60},{d:ymd(yest),min:30}]}, []);
  await p.evaluate(() => { window.__lastSay=null; POMO_MODE='focus'; POMO_RUN=true; POMO_END=Date.now()-500; pomoTick(); pomoTick(); });
  await p.waitForTimeout(300);
  out.roundLine = await p.evaluate(() => ({say: window.__lastSay, round: (document.querySelector('.pround')||{}).textContent}));
  await ctx.close();
}
// D: study reminders at h1 / m10 / now
{
  const d1 = new Date(Date.now()+60*60000), d2 = new Date(Date.now()+10*60000);
  const {p, ctx} = await page({focus:25,brk:5,done:0,log:[]}, [{id:'s1',time:hm(d1)},{id:'s2',time:hm(d2)},{id:'s3',time:hm(new Date())}]);
  const perm = await p.evaluate(() => Notification.permission);
  await p.evaluate(() => { window.__lastNote=null; window.__lastSay=null; studyTick(); });
  await p.waitForTimeout(600);
  out.remind = await p.evaluate(() => ({perm: Notification.permission, note: window.__lastNote, say: window.__lastSay, fired: JSON.parse(localStorage.getItem('planner.notif.fired')||'{}')}));
  out.remindPerm = perm;
  // dedupe: run again, nothing new
  await p.evaluate(() => { window.__lastNote=null; window.__lastSay=null; studyTick(); });
  await p.waitForTimeout(300);
  out.remindDedupe = await p.evaluate(() => ({note: window.__lastNote, say: window.__lastSay}));
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();

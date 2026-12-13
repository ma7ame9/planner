export const SUBJECTS = [
  { id: 's-ar', name: 'اللغة العربية', color: '#dc2626' },
  { id: 's-hist', name: 'التاريخ', color: '#b45309' },
  { id: 's-en', name: 'English', color: '#7c3aed' },
  { id: 's-math', name: 'Math', color: '#2563eb' },
];

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());

export function task(id, date, start, end, subjectId, status = '', title = '') {
  return {
    id, title: title || ('مهمة ' + id), date, start, end,
    dur: start && end ? (Number(end.slice(0, 2)) * 60 + Number(end.slice(3))) - (Number(start.slice(0, 2)) * 60 + Number(start.slice(3))) : 0,
    subjectId, status, done: status === 'done', createdAt: 1,
  };
}

export function baseState({ tasks = [], view = 'day', cursor = today() } = {}) {
  return {
    subjects: SUBJECTS, tasks, view, cursor, planStart: '2026-01-01',
    markHint: true, filter: [], mode: { month: 'paper', week: 'goals' }, paper: { months: {}, weeks: {} },
  };
}

export async function open(page, opts = {}) {
  const {
    tasks = [], view = 'day', cursor = today(),
    settings = { stage: 'ثانية بكالوريا', theme: 'dark', accent: '#dc2626' },
    pomo = { focus: 25, brk: 5, done: 3, bg: 'g2' },
  } = opts;
  const seed = {
    'planner.v1': baseState({ tasks, view, cursor }),
    'planner.settings': settings,
    'planner.pomo': pomo,
    'planner.recall': { items: [] },
    'planner.analysis': { exams: [] },
    'planner.sfx': '0',
  };
  await page.addInitScript((data) => {
    try { Object.keys(data).forEach((k) => localStorage.setItem(k, JSON.stringify(data[k]))); } catch (e) {}
  }, seed);
  const base = (process.env.BASE_URL || '').replace(/\/+$/, '');
  await page.goto(base ? base + '/index.html' : '/index.html', { waitUntil: 'load' });
  await page.waitForSelector('#view');
  await page.waitForTimeout(250);
}

export const fourTasks = (date = today()) => [
  task('t1', date, '09:00', '10:00', 's-math', '', 'Math — تمارين التفاضل'),
  task('t2', date, '11:00', '12:00', 's-hist', '', 'التاريخ — الوحدة التالتة'),
  task('t3', date, '14:00', '15:00', 's-en', 'done', 'English — vocabulary'),
  task('t4', date, '20:00', '21:30', 's-ar', '', 'اللغة العربية — قراءة'),
];

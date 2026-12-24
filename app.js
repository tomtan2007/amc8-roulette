'use strict';
const SITE = 'https://live.poshenloh.com';
const TOPICS = { a: 'Arithmetic and algebra', g: 'Geometry', c: 'Counting and probability', n: 'Number theory', s: 'Statistics and logic' };
const BANDS = [[1, 10], [11, 15], [16, 20], [21, 25]];
const LIMIT = 120; // seconds on one problem before it is time to move on
const KEY = 'amc8-roulette';

const $ = id => document.getElementById(id);
const problems = TESTS.flatMap(([y, ans, top, pages]) =>
  [...ans].map((a, i) => ({ id: `${y}-${i + 1}`, y, n: i + 1, a, t: top[i], page: pages[i] })));
const byId = new Map(problems.map(p => [p.id, p]));

const fresh = () => ({ log: {}, topics: Object.keys(TOPICS), bands: [2, 3], tests: '1999-2019', pool: 'new', cur: null, v: 2 });
let S = fresh();
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unreadable history: start fresh */ }
{ // Version 2 dropped the tests before 1999 and narrowed the starting filters. Keep the rest of the history.
  let old = {};
  try { old = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* handled above */ }
  if (old.v !== 2) S = { ...S, bands: fresh().bands, tests: fresh().tests, v: 2 };
  S.log = Object.fromEntries(Object.entries(S.log).filter(([id]) => byId.has(id)));
  if (S.cur && !byId.has(S.cur.id)) S.cur = null;
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage off: keep going */ } };

// S.cur = { id, start, end, tried: [letters], done }. S.log[id] = 1 right first try, 0 missed.
let spinning = false;
const cells = new Map();

function inFilter(p) {
  const [from, to] = S.tests.split('-').map(Number);
  return p.y >= from && p.y <= to && S.topics.includes(p.t) &&
    S.bands.some(b => p.n >= BANDS[b][0] && p.n <= BANDS[b][1]);
}
const eligible = () => problems.filter(p => inFilter(p) &&
  (S.pool === 'all' || (S.pool === 'missed' ? S.log[p.id] === 0 : !(p.id in S.log))));

const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const elapsed = c => c && c.start ? Math.floor(((c.end || Date.now()) - c.start) / 1000) : 0;

function tick() {
  const s = elapsed(S.cur);
  $('time').textContent = clock(s);
  const late = s >= LIMIT;
  $('clock').classList.toggle('late', late);
  $('pace').textContent = late && !S.cur.end ? 'Guess or skip' : '';
}

function render() {
  const pool = eligible(), c = S.cur, p = c && byId.get(c.id);
  for (const [id, el] of cells) {
    el.className = S.log[id] === 1 ? 'right' : S.log[id] === 0 ? 'miss' : '';
  }
  $('work').hidden = $('sheet').hidden = $('clock').hidden = !p || spinning;
  document.body.classList.toggle('on', !!p && !spinning);
  $('sub').hidden = !!p;
  $('spin').textContent = !p ? 'Spin' : c.done ? 'Spin again' : 'Skip';
  $('spin').className = !p || c.done ? 'btn main' : 'btn';
  if (!pool.length && !spinning) $('filters').open = true;
  $('spin').disabled = spinning || !pool.length;
  $('note').textContent = pool.length ? `${pool.length.toLocaleString('en-US')} in play`
    : S.pool === 'missed' ? 'No missed problems match. Choose Not tried yet or widen the topics.'
    : 'Nothing matches. Add a topic, a number range or more tests.';
  if (S.tests === '1999-2019') $('note').textContent += pool.length ? '. Tests from 2020 on are held back for full timed practice' : '';
  if (!spinning) {
    if (p) $('big').textContent = `${p.y} #${p.n}`; else {
      $('big').textContent = pool.length.toLocaleString('en-US');
      $('sub').textContent = pool.length === 1 ? 'problem in play' : 'problems in play';
    }
  }
  if (p) {
    $('open').href = `${SITE}/images/past-contests/pdf/amc8-${p.y}-exam.pdf#page=${p.page}`;
    $('solution').href = `${SITE}/past-contests/amc8/${p.y}/problem/${p.n}`;
    $('aops').href = `https://artofproblemsolving.com/wiki/index.php/${p.y}_AMC_8_Problems/Problem_${p.n}`;
    for (const b of $('choices').querySelectorAll('button')) {
      const l = b.textContent, hit = c.tried.includes(l);
      b.className = 'btn' + (hit ? (l === p.a ? ' yes' : ' no') : '');
      b.disabled = c.done || hit || c.wait;
    }
    const last = c.tried[c.tried.length - 1];
    $('msg').textContent = !last ? ''
      : c.done ? `${last} is right${c.tried.length > 1 ? `, on try ${c.tried.length}` : ''}. ${TOPICS[p.t]}${c.start ? `, ${clock(elapsed(c))}` : ''}`
      : c.wait ? `Not ${last}. Rework it before you look at the solution` : 'Pick another answer';
    $('after').hidden = !last;
    $('retry').hidden = c.done || !c.wait;
  }
  tick();
  stats();
}

function stats() {
  $('scores').replaceChildren(...Object.entries(TOPICS).map(([t, name]) => {
    const done = problems.filter(p => p.t === t && p.id in S.log), ok = done.filter(p => S.log[p.id]).length;
    const el = document.createElement('p'), big = document.createElement('strong');
    big.textContent = done.length ? `${ok}/${done.length}` : '0';
    el.append(big, name);
    return el;
  }));
  const n = Object.keys(S.log).length;
  $('reset').hidden = !n;
  $('grid').setAttribute('aria-label', `Map of all ${problems.length} problems. ${n} tried, ${Object.values(S.log).filter(Boolean).length} right on the first try.`);
}

function choose(p) {
  S.cur = { id: p.id, start: 0, end: 0, tried: [], done: false, wait: false };
  save(); render(); load();
}

const startClock = () => { const c = S.cur; if (c && !c.start) { c.start = Date.now(); save(); tick(); } };

async function load() {
  const c = S.cur, p = byId.get(c.id);
  $('paper').replaceChildren();
  $('wait').hidden = false; $('wait').textContent = 'Loading the problem';
  $('open').className = 'link quiet';
  try {
    const { draw } = await import('./viewer.js');
    const drawn = await draw($('paper'), `${SITE}/images/past-contests/pdf/amc8-${p.y}-exam.pdf`, p.n, p.page, `${p.y} problem ${p.n}`);
    if (!drawn || S.cur !== c) return;
    $('wait').hidden = true;
    startClock();
  } catch (e) {
    if (S.cur !== c) return;
    console.error(e);
    $('open').className = 'link';
    $('wait').textContent = `The problem did not load. Open the exam PDF and go to page ${p.page}`;
  }
}

function spin() {
  if (spinning) return;
  let pool = eligible();
  if (pool.length > 1 && S.cur) pool = pool.filter(p => p.id !== S.cur.id);
  if (!pool.length) return;
  const any = () => pool[Math.floor(Math.random() * pool.length)], pick = any();
  if (pool.length === 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return choose(pick);
  spinning = true; S.cur = null; render();
  $('sub').textContent = 'Spinning';
  let i = 0;
  (function hop() {
    if (i === 16) { spinning = false; return choose(pick); }
    const p = any();
    $('big').textContent = `${p.y} #${p.n}`;
    setTimeout(hop, 35 + 9 * Math.pow(i++ / 3, 2));
  })();
}

function answer(l) {
  const c = S.cur, p = c && byId.get(c.id);
  if (!p || spinning || c.done || c.wait || c.tried.includes(l)) return;
  c.tried.push(l);
  if (c.tried.length === 1) S.log[p.id] = l === p.a ? 1 : 0;
  if (l === p.a) { c.done = true; c.end = Date.now(); } else c.wait = true;
  save(); render();
}

function toggles(box, names, key, vals) {
  names.forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = name;
    b.setAttribute('aria-pressed', S[key].includes(vals[i]));
    b.onclick = () => {
      S[key] = S[key].includes(vals[i]) ? S[key].filter(v => v !== vals[i]) : [...S[key], vals[i]];
      b.setAttribute('aria-pressed', S[key].includes(vals[i])); save(); render();
    };
    box.append(b);
  });
}

toggles($('topics'), Object.values(TOPICS), 'topics', Object.keys(TOPICS));
toggles($('bands'), BANDS.map(b => b.join('–')), 'bands', [0, 1, 2, 3]);
for (const l of 'ABCDE') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn'; b.textContent = l; b.onclick = () => answer(l);
  $('choices').append(b);
}
for (const k of ['tests', 'pool']) { $(k).value = S[k]; $(k).onchange = e => { S[k] = e.target.value; save(); render(); }; }

const grid = $('grid'), label = (t, cls) => { const b = document.createElement('b'); b.textContent = t; b.className = cls; grid.append(b); };
label('', '');
for (let n = 1; n <= 25; n++) label(n === 1 || n % 5 === 0 ? n : '', 'n');
for (const [y] of TESTS) {
  label(y, '');
  for (let n = 1; n <= 25; n++) {
    const el = document.createElement('i'), id = `${y}-${n}`;
    el.title = `${y} #${n}`; el.dataset.id = id; cells.set(id, el); grid.append(el);
  }
}
if (matchMedia('(hover: hover)').matches) grid.onclick = e => { const id = e.target.dataset.id; if (id && !spinning) { choose(byId.get(id)); location.hash = 'practice'; } };

$('spin').onclick = spin;
$('open').onclick = startClock;
$('solution').onclick = $('aops').onclick = () => { const c = S.cur; if (!c.end) { c.end = Date.now(); save(); tick(); } };
$('retry').onclick = () => { S.cur.wait = false; save(); render(); $('choices').querySelector('button:not(:disabled)').focus(); };
$('reset').onclick = () => { if (confirm('Clear your whole practice history? This cannot be undone.')) { S.log = {}; S.cur = null; save(); render(); } };
function tab() {
  const now = location.hash === '#stats' ? 'stats' : 'practice';
  for (const t of ['practice', 'stats']) $(`tab-${t}`).hidden = t !== now;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${now}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}
addEventListener('hashchange', tab);
tab();
setInterval(() => { if (S.cur && S.cur.start && !S.cur.end) tick(); }, 500);
render();
if (S.cur) load();

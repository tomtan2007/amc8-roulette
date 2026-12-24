'use strict';
const SITE = 'https://live.poshenloh.com';
const TOPICS = { a: 'Arithmetic and algebra', g: 'Geometry', c: 'Counting and probability', n: 'Number theory', s: 'Statistics and logic' };
const BANDS = [[1, 10], [11, 15], [16, 20], [21, 25]];
const LIMIT = 120; // seconds on one problem before it is time to move on
const KEY = 'amc8-roulette';
const POINTS = [1, 2, 3, 5]; // points for solving a problem from each band
const STEP = 25; // points per level, one mark on the meter each

const $ = id => document.getElementById(id);
const make = (tag, cls = '', text = '') => { const el = document.createElement(tag); el.className = cls; el.textContent = text; return el; };
const problems = TESTS.flatMap(([y, ans, top, pages]) =>
  [...ans].map((a, i) => ({ id: `${y}-${i + 1}`, y, n: i + 1, a, t: top[i], page: pages[i] })));
const byId = new Map(problems.map(p => [p.id, p]));
const title = p => `${p.y} #${p.n}`;
const aops = p => `https://artofproblemsolving.com/wiki/index.php/${p.y}_AMC_8_Problems/Problem_${p.n}`;

// log[id] = 1 right on the first try, 0 missed. missed[id] = the plan session it was missed in. done[step key] = its result.
// earned[id] = 1 once solved, and it stays. combo = right first tries in a row.
// cur = the problem on screen. run = the guided set in progress, if any.
const fresh = () => ({ log: {}, missed: {}, done: {}, earned: null, combo: 0, best: 0, topics: Object.keys(TOPICS), bands: [2, 3], tests: '1999-2019', pool: 'new', cur: null, run: null, v: 2 });
let S = fresh();
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  S = { ...S, ...old };
  if (old.v !== 2) S = { ...S, bands: fresh().bands, tests: fresh().tests, v: 2 }; // version 2 dropped the tests before 1999
  S.log = Object.fromEntries(Object.entries(S.log).filter(([id]) => byId.has(id)));
  if (S.cur && !byId.has(S.cur.id)) S.cur = null;
  if (S.run?.at) S.run.at = Date.now(); // a timed set pauses while the page is closed
} catch { S = fresh(); }
S.earned ??= Object.fromEntries(Object.keys(S.log).filter(id => S.log[id]).map(id => [id, 1])); // history from before points
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage off: keep going */ } };

let spinning = false, reveal = false, shown = 0; // reveal = play the result once. shown = the session picked from the list, or 0 for the next unfinished one
const cells = new Map();
const finished = d => d.steps.every(s => S.done[s.key]);
const upNext = () => PLAN.find(d => !finished(d)) || PLAN[PLAN.length - 1];
const session = () => S.run ? S.run.session : upNext().n;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const elapsed = c => c && c.start ? Math.floor(((c.end || Date.now()) - c.start) / 1000) : 0;
const timed = () => S.run?.type === 'timed';

function inFilter(p) {
  const [from, to] = S.tests.split('-').map(Number);
  return p.y >= from && p.y <= to && S.topics.includes(p.t) &&
    S.bands.some(b => p.n >= BANDS[b][0] && p.n <= BANDS[b][1]);
}
const eligible = () => problems.filter(p => inFilter(p) &&
  (S.pool === 'all' || (S.pool === 'missed' ? S.log[p.id] === 0 : !(p.id in S.log))));

const worth = id => POINTS[BANDS.findIndex(([, to]) => byId.get(id).n <= to)];
const points = () => Object.keys(S.earned).reduce((t, id) => t + (byId.has(id) ? worth(id) : 0), 0);
const level = (pts = points()) => Math.floor(pts / STEP) + 1;
const plural = n => `+${n} ${n === 1 ? 'point' : 'points'}`;

// The level and its 25 marks, one per point.
function meter(box) {
  const pts = points() % STEP, head = make('p'), marks = make('div', 'marks');
  head.append(make('strong', '', `Level ${level()}`), make('span', 'soft num', `${plural(STEP - pts).slice(1)} to level ${level() + 1}`));
  marks.setAttribute('aria-hidden', 'true');
  marks.append(...Array.from({ length: STEP }, (_, i) => make('i', i < pts ? 'right' : '')));
  box.replaceChildren(head, marks);
}

// The best earlier result on a set of this size: 14 is a fast start, 11 a hard finish, 25 a full test.
const bestOf = (total, not) => Math.max(-1, ...Object.entries(S.done).filter(([k, d]) => k !== not && d.total === total).map(([, d]) => d.right));

function record(id, ok) {
  S.combo = ok ? S.combo + 1 : 0;
  S.best = Math.max(S.best, S.combo);
  if (!ok) { S.log[id] = 0; S.missed[id] = session(); }
  // Solving a miss again in the same session does not clear it: it should come back in a later one.
  else if (S.missed[id] !== session()) { S.log[id] = 1; S.earned[id] = 1; delete S.missed[id]; }
}

/* Guided sets */

function queue(step) {
  if (step.ids) return step.ids;
  if (step.type === 'redo') {
    return Object.keys(S.log).filter(id => S.log[id] === 0 && S.missed[id] !== step.session)
      .sort((a, b) => (S.missed[a] || 0) - (S.missed[b] || 0)).slice(0, 8);
  }
  if (step.type === 'slow') {
    // The latest timed set up to this session.
    const last = PLAN.flatMap(d => d.steps).filter(s => s.type === 'timed' && s.session <= step.session && S.done[s.key]).pop();
    return last ? S.done[last.key].slow : [];
  }
  if (step.type === 'weak') {
    const open = problems.filter(p => p.y >= 2010 && p.y <= 2019 && p.n >= 16 && !(p.id in S.log));
    const rate = t => { const l = problems.filter(p => p.t === t && p.id in S.log); return l.length < 3 ? 1 : l.filter(p => S.log[p.id]).length / l.length; };
    const [t] = Object.keys(TOPICS).filter(k => open.some(p => p.t === k)).sort((a, b) => rate(a) - rate(b));
    return open.filter(p => p.t === t).sort((a, b) => a.n - b.n).slice(0, 4).map(p => p.id);
  }
  return [];
}

function begin(step) {
  const ids = queue(step);
  if (!ids.length) return;
  S.run = { key: step.key, session: step.session, name: step.name, type: step.type === 'timed' ? 'timed' : 'learn', faster: step.type === 'slow',
    ids, i: 0, min: step.min, goal: step.goal, limit: step.limit, pace: step.pace, ans: {}, spent: {}, used: 0, at: 0, over: false, right: 0 };
  location.hash = 'practice';
  choose(byId.get(ids[0]));
}

const used = r => (r.used + (r.at ? Date.now() - r.at : 0)) / 1000;

// Credit the time since the last call to the problem on screen.
function bank() {
  const r = S.run;
  if (!r?.at || r.over) return;
  const d = Date.now() - r.at, id = r.ids[r.i];
  r.used += d; r.spent[id] = (r.spent[id] || 0) + d; r.at = Date.now();
}

function go(i) { bank(); S.run.i = i; choose(byId.get(S.run.ids[i])); }

const blanks = r => r.ids.filter(id => !r.ans[id]).length;

// After the last problem, go back to whatever was skipped.
function nextTimed() {
  const r = S.run, n = r.ids.length;
  if (r.i < n - 1 && blanks(r)) return go(r.i + 1);
  for (let k = 1; k <= n; k++) { const j = (r.i + k) % n; if (!r.ans[r.ids[j]] && j !== r.i) return go(j); }
  finish();
}

function finish(timeUp = false) {
  const r = S.run, b = blanks(r);
  if (!timeUp && b && !confirm(`${b} blank. A guess costs nothing. Finish anyway?`)) return;
  bank();
  r.over = true; r.at = 0; r.timeUp = timeUp;
  const right = r.ids.filter(id => r.ans[id] === byId.get(id).a);
  const before = points();
  for (const id of r.ids) record(id, right.includes(id));
  r.right = right.length;
  const best = bestOf(r.ids.length, r.key), gain = points() - before, short = r.goal - r.right;
  r.note = [r.right === r.ids.length ? 'Perfect set' : '', short > 0 ? `${short} from the goal of ${r.goal}` : `goal of ${r.goal} met`,
    best >= 0 && r.right > best ? `new best, up from ${best}` : '', gain ? plural(gain) : '',
    level() > level(before) ? `level ${level()} reached` : ''].filter(Boolean).join(', ').replace(/^g/, 'G');
  reveal = true;
  S.done[r.key] = { right: right.length, total: r.ids.length, sec: Math.round(r.used / 1000),
    slow: right.sort((a, c) => (r.spent[c] || 0) - (r.spent[a] || 0)).slice(0, 2) };
  S.cur = null;
  save(); render(); scrollTo(0, 0);
}

function nextLearn() {
  const r = S.run;
  if (S.cur.done && S.cur.tried.length === 1) r.right++;
  if (r.i < r.ids.length - 1) return go(r.i + 1);
  if (r.key) S.done[r.key] = { right: r.right, total: r.ids.length };
  leave();
}

function leave() { shown = S.run.session; S.run = null; S.cur = null; save(); render(); location.hash = 'plan'; }

/* Practice */

function tick() {
  const c = S.cur, r = S.run;
  if (timed()) {
    if (r.over) return;
    const s = used(r), left = r.min * 60 - s;
    if (left <= 0) return finish(true);
    $('time').textContent = clock(Math.ceil(left));
    $('pace').textContent = r.pace.find(([m]) => s < m * 60)?.[1] || '';
    $('clock').classList.toggle('late', left <= 60);
    return;
  }
  const s = elapsed(c), limit = r ? r.limit : LIMIT, late = limit > 0 && s >= limit;
  $('time').textContent = clock(s);
  $('clock').classList.toggle('late', late);
  $('pace').textContent = !c || c.end ? '' : late ? 'Guess or skip' : limit > LIMIT && s >= LIMIT ? 'No plan yet? Skip it' : '';
}

function render() {
  const pool = eligible(), c = S.cur, p = c && byId.get(c.id), r = S.run, over = !!r?.over, test = timed();
  for (const [id, el] of cells) el.className = S.log[id] === 1 ? 'right' : S.log[id] === 0 ? 'miss' : '';
  const busy = !!p && !spinning;
  document.body.classList.toggle('on', busy);
  $('choices').hidden = $('sheet').hidden = $('clock').hidden = !busy;
  $('result').hidden = !over;
  $('pick').hidden = $('dock').hidden = over;
  $('runbar').hidden = !r || over;
  $('strip').hidden = !test || over;
  $('filters').hidden = !!r;
  $('after').hidden = !p || test || !c.tried.length;
  $('topic').textContent = !p || !c.done ? '' : !c.gain ? TOPICS[p.t]
    : [c.gain.rematch ? 'Rematch won' : TOPICS[p.t], c.gain.pts ? plural(c.gain.pts) : '',
      c.gain.level ? `level ${c.gain.level} reached` : c.gain.combo > 1 ? `${c.gain.combo} in a row` : ''].filter(Boolean).join(', ');
  $('sub').hidden = !!p || !!r;
  $('note').textContent = pool.length ? ''
    : S.pool === 'missed' ? 'No missed problems match. Choose Not tried yet or widen the topics.'
    : 'Nothing matches. Add a topic, a number range or more tests.';
  if (!pool.length && !spinning) $('filters').open = true;

  if (r && !over) {
    $('runname').textContent = r.name;
    $('runpos').textContent = `${r.i + 1} of ${r.ids.length}`;
    $('finish').hidden = !test;
    if (test) strip(r);
  }
  if (over) result(r);

  const last = r && r.i === r.ids.length - 1;
  const main = !p || (test ? !!r.ans[p.id] : c.done);
  $('spin').className = main ? 'btn main' : 'btn';
  $('spin').disabled = spinning || (!r && !pool.length);
  $('spin').textContent = test ? (p && r.ans[p.id] ? (blanks(r) ? 'Next' : 'Finish') : 'Skip')
    : r ? (p && c.done ? (last ? 'Done' : 'Next') : 'Skip')
    : !p ? 'Spin' : c.done ? 'Spin again' : 'Skip';

  if (!spinning) {
    if (p) $('big').textContent = title(p); else {
      $('big').textContent = pool.length.toLocaleString('en-US');
      $('sub').textContent = pool.length === 1 ? 'problem in play' : 'problems in play';
    }
  }
  if (p) {
    $('open').href = `${SITE}/images/past-contests/pdf/amc8-${p.y}-exam.pdf#page=${p.page}`;
    $('aops').href = aops(p);
    for (const b of $('choices').querySelectorAll('button')) {
      const l = b.textContent, hit = c.tried.includes(l);
      if (test) {
        b.className = 'btn' + (r.ans[p.id] === l ? ' yes' : ''); b.disabled = false;
        b.setAttribute('aria-pressed', r.ans[p.id] === l);
      } else {
        b.className = 'btn' + (hit ? (l === p.a ? ' yes' : ' no') : ''); b.disabled = c.done || hit || c.wait;
        b.removeAttribute('aria-pressed');
      }
    }
    const l = c.tried[c.tried.length - 1];
    $('msg').textContent = !l ? '' : c.done ? `${l} is right` : c.wait ? `Not ${l}` : '';
    $('retry').hidden = c.done || !c.wait;
  }
  tick();
  stats();
  plan();
}

function strip(r) {
  $('strip').replaceChildren(...r.ids.map((id, i) => {
    const p = byId.get(id), b = make('button', r.ans[id] ? 'filled' : '', p.n);
    b.type = 'button';
    b.setAttribute('aria-label', `Problem ${p.n}, ${r.ans[id] ? `answered ${r.ans[id]}` : 'blank'}`);
    if (i === r.i) b.setAttribute('aria-current', 'true');
    b.onclick = () => go(i);
    return b;
  }));
}

function result(r) {
  const missed = r.ids.filter(id => r.ans[id] !== byId.get(id).a);
  $('score').textContent = `${r.right} of ${r.ids.length}`;
  $('scoresub').textContent = `${r.name}, ${r.timeUp ? 'time ran out at' : 'finished in'} ${clock(r.used / 1000)}`;
  $('goal').textContent = r.note || '';
  const marks = r.ids.map(id => make('i', missed.includes(id) ? 'miss' : 'right'));
  $('marks').replaceChildren(...marks);
  meter($('rmeter'));
  const play = reveal && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  reveal = false;
  $('goal').hidden = $('rmeter').hidden = $('rows').hidden = play;
  if (play) {
    const cls = marks.map(m => m.className);
    let i = 0, n = 0;
    for (const m of marks) m.className = '';
    $('score').textContent = `0 of ${marks.length}`;
    (function flip() {
      if (S.run !== r) return;
      if (i === marks.length) { $('goal').hidden = $('rmeter').hidden = $('rows').hidden = false; return; }
      if (cls[i] === 'right') $('score').textContent = `${++n} of ${marks.length}`;
      marks[i].className = cls[i++];
      setTimeout(flip, i === marks.length ? 400 : 80);
    })();
  }
  $('rows').replaceChildren(...r.ids.map(id => {
    const p = byId.get(id), ok = !missed.includes(id), li = make('li'), a = make('a', 'link', 'AoPS');
    a.href = aops(p); a.target = 'amc8-solution'; a.rel = 'noreferrer'; a.setAttribute('aria-label', `AoPS solutions for ${title(p)}`);
    li.append(make('span', '', title(p)), make('span', ok ? 'soft' : 'bad', ok ? 'Right' : r.ans[id] ? `Missed, you chose ${r.ans[id]}` : 'Blank'),
      make('span', 'soft num', clock((r.spent[id] || 0) / 1000)), a);
    return li;
  }));
  $('again').hidden = !missed.length;
  $('again').textContent = missed.length === 1 ? 'Redo the one you missed' : `Redo the ${missed.length} you missed`;
  $('again').onclick = () => begin({ key: '', session: r.session, name: 'Redo misses', type: 'learn', ids: missed, limit: 0 });
}

function stats() {
  const records = [['Fast start', 14], ['Hard finish', 11], ['Full test', 25]].map(([name, n]) => [name, bestOf(n) < 0 ? '–' : `${bestOf(n)}/${n}`]);
  $('records').replaceChildren(...[...records, ['Right in a row', S.best || '–']].map(([name, v]) => {
    const el = make('p'); el.append(make('strong', '', v), name); return el;
  }));
  $('scores').replaceChildren(...Object.entries(TOPICS).map(([t, name]) => {
    const done = problems.filter(p => p.t === t && p.id in S.log), ok = done.filter(p => S.log[p.id]).length;
    const el = make('p'); el.append(make('strong', '', done.length ? `${ok}/${done.length}` : '–'), name);
    return el;
  }));
  const n = Object.keys(S.log).length;
  $('reset').hidden = !n && !Object.keys(S.done).length;
  $('grid').setAttribute('aria-label', `Map of all ${problems.length} problems. ${n} tried, ${Object.values(S.log).filter(Boolean).length} right on the first try.`);
}

function choose(p) {
  S.cur = { id: p.id, start: 0, end: 0, tried: [], done: false, wait: false };
  save(); render(); load(); scrollTo(0, 0);
}

function startClock() {
  const c = S.cur;
  if (!c) return;
  if (timed()) { if (!S.run.at) S.run.at = Date.now(); } else if (!c.start) c.start = Date.now();
  save(); tick();
}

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
    if (i === 16) {
      spinning = false; choose(pick);
      // Spin was disabled while spinning, which drops keyboard focus, so hand it to the answers.
      if (document.activeElement === document.body) $('choices').querySelector('button').focus({ preventScroll: true });
      return;
    }
    $('big').textContent = title(any());
    setTimeout(hop, 35 + 9 * Math.pow(i++ / 3, 2));
  })();
}

function answer(l) {
  const c = S.cur, p = c && byId.get(c.id);
  if (!p || spinning) return;
  if (timed()) {
    if (S.run.ans[p.id] === l) delete S.run.ans[p.id]; else S.run.ans[p.id] = l;
    save(); render(); return;
  }
  if (c.done || c.wait || c.tried.includes(l)) return;
  c.tried.push(l);
  if (c.tried.length === 1) {
    const before = points(), rematch = S.log[p.id] === 0 && S.missed[p.id] !== session();
    record(p.id, l === p.a);
    if (l === p.a) c.gain = { pts: points() - before, combo: S.combo, rematch, level: level() > level(before) ? level() : 0 };
  }
  if (l === p.a) { c.done = true; c.end = Date.now(); } else c.wait = true;
  save(); render();
}

/* Plan */

// A rough length for a session. Review steps depend on what was missed, so they count as a typical amount.
const MINUTES = { slow: 5, redo: 15, weak: 12, check: 0 };
function length(d) {
  const m = d.steps.reduce((t, s) => t + (s.min || (s.ids ? s.ids.length * (s.limit ? 3 : 5) : MINUTES[s.type])), 0);
  return m ? `${Math.round(m / 5) * 5} min` : '';
}

// Drawing the tab replaces its buttons, so keyboard focus moves to the session title.
function show(n) { shown = n; render(); scrollTo(0, 0); $('dayname').focus({ preventScroll: true }); }

function plan() {
  const day = PLAN[(shown || session()) - 1], next = PLAN.find(d => d.n > day.n && !finished(d)) || PLAN.find(d => !finished(d));
  $('dayname').textContent = day.title;
  $('daypos').textContent = `Session ${day.n} of ${PLAN.length}${length(day) && !finished(day) ? `, about ${length(day)}` : ''}`;
  [$('why').textContent, $('how').textContent] = NOTES[day.title];
  meter($('meter'));
  let first = true;
  $('steps').replaceChildren(...day.steps.map(s => {
    const li = make('li'), text = make('div'), done = S.done[s.key], n = s.type === 'check' ? 1 : queue(s).length;
    const active = S.run && S.run.key === s.key;
    const waits = s.type === 'slow' && day.steps.some(t => t.type === 'timed' && !S.done[t.key]);
    const what = s.type === 'redo' && n ? `${n} ${n === 1 ? 'problem' : 'problems'} to win back. Start from a blank page` : s.text;
    text.append(make('strong', '', s.name), make('p', 'soft', waits ? 'Opens after your timed set' : done || n ? what : s.type === 'redo' ? 'Nothing to win back yet' : 'Nothing to redo'));
    li.append(text);
    if (done) {
      li.className = 'done';
      li.append(make('span', 'soft num', done.total ? `${done.right} of ${done.total}` : 'Done'));
    } else if (!waits) {
      const lead = first; first = false;
      const b = make('button', lead ? 'btn main' : 'link', active ? 'Resume' : s.type === 'check' || !n ? 'Mark done' : 'Start');
      b.type = 'button'; b.setAttribute('aria-label', `${b.textContent}: ${s.name}`);
      b.onclick = () => {
        if (active) location.hash = 'practice';
        else if (s.type === 'check' || !n) { S.done[s.key] = { right: 0, total: 0 }; save(); show(day.n); }
        else if (!S.run || S.run.over || confirm(`Leave ${S.run.name}? Its answers will be lost.`)) begin(s);
      };
      li.append(b);
    }
    return li;
  }));
  $('daydone').hidden = !finished(day);
  $('nextday').hidden = !next;
  $('donetext').textContent = next ? `Next is ${next.title}` : 'Plan complete. Good luck on the test';
  $('nextday').onclick = () => show(next.n);
  $('days').replaceChildren(...PHASES.flatMap(([name, from, to]) => {
    const ul = make('ul');
    ul.append(...PLAN.slice(from - 1, to).map(d => {
      const li = make('li'), b = make('button'), k = d.steps.filter(s => S.done[s.key]).length, all = finished(d);
      b.type = 'button';
      if (d === day) b.setAttribute('aria-current', 'true');
      const name = make('span', '', d.title);
      if (d.detail) name.append(make('span', 'soft', ` ${d.detail}`));
      b.append(make('i', all ? 'k right' : 'k'), make('span', 'soft num', d.n), name,
        make('span', 'soft num', all ? '' : k ? `${k} of ${d.steps.length} done` : length(d)));
      if (all) b.append(make('span', 'sr', 'Done'));
      b.onclick = () => show(d.n);
      li.append(b); return li;
    }));
    return [make('h2', '', name), ul];
  }));
}

/* Setup */

function toggles(box, names, key, vals) {
  names.forEach((name, i) => {
    const b = make('button', 'chip', name);
    b.type = 'button';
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
  const b = make('button', 'btn', l);
  b.type = 'button'; b.onclick = () => answer(l);
  $('choices').append(b);
}
for (const k of ['tests', 'pool']) { $(k).value = S[k]; $(k).onchange = e => { S[k] = e.target.value; save(); render(); }; }

const grid = $('grid');
grid.append(make('b'));
for (let n = 1; n <= 25; n++) grid.append(make('b', 'n', n === 1 || n % 5 === 0 ? n : ''));
for (const [y] of TESTS) {
  grid.append(make('b', '', y));
  for (let n = 1; n <= 25; n++) {
    const el = make('i'), id = `${y}-${n}`;
    el.title = `${y} #${n}`; el.dataset.id = id; cells.set(id, el); grid.append(el);
  }
}
if (matchMedia('(hover: hover)').matches) grid.onclick = e => {
  const id = e.target.dataset.id;
  if (!id || spinning) return;
  if (S.run && !S.run.over && !confirm(`Leave ${S.run.name}? Its answers will be lost.`)) return;
  S.run = null; choose(byId.get(id)); location.hash = 'practice';
};

$('spin').onclick = () => !S.run ? spin() : timed() ? nextTimed() : nextLearn();
$('finish').onclick = () => finish();
$('exit').onclick = () => { if (!timed() || confirm(`Leave ${S.run.name}? Its answers will be lost.`)) leave(); };
$('back').onclick = leave;
$('open').onclick = startClock;
$('aops').onclick = () => { const c = S.cur; if (!c.end) { c.end = Date.now(); save(); tick(); } };
$('retry').onclick = () => { S.cur.wait = false; save(); render(); $('choices').querySelector('button:not(:disabled)').focus(); };
$('reset').onclick = () => {
  if (confirm('Clear your whole practice history and plan progress? This cannot be undone.')) { Object.assign(S, { log: {}, missed: {}, done: {}, earned: {}, combo: 0, best: 0, cur: null, run: null }); shown = 0; save(); render(); }
};

function tab() {
  const now = ['#practice', '#stats'].includes(location.hash) ? location.hash.slice(1) : 'plan';
  for (const t of ['plan', 'practice', 'stats']) $(`tab-${t}`).hidden = t !== now;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${now}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  scrollTo(0, 0);
}
addEventListener('hashchange', tab);
let beat = 0;
setInterval(() => {
  if (timed() && S.run.at) { tick(); if (++beat % 10 === 0 && timed()) { bank(); save(); } } else if (S.cur?.start && !S.cur.end) tick();
}, 500);
render();
tab();
if (S.cur) load();

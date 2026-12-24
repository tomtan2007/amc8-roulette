'use strict';
// Groups of sessions on the Plan tab: [name, first session, last session].
const PHASES = [['Build speed', 1, 11], ['Test and fix', 12, 22], ['Finish', 23, 25]];

// Why each session is worth doing and how to approach it, by title: [why, strategy].
const NOTES = {
  'Hardest four': ['These show what you can solve when time is not the problem', 'Try small cases or a sketch before you reach for a formula'],
  'Hard finish': ['#15–25 decide whether you reach 20', 'At 2 minutes, stay only if you know every step left. Otherwise skip and come back'],
  'Area ratios': ['Many late geometry problems come down to comparing areas', 'Same height: compare the bases. Similar shapes: square the side ratio'],
  'Organized counting': ['Most counting mistakes are cases missed or counted twice', 'Choose an order, split into cases that never overlap, then add'],
  'Shapes and solids': ['One extra line often turns a hard figure into an easy one', 'Draw the radius or height that makes a right triangle. For solids, sketch one flat slice'],
  'Probability': ['Hard probability problems are two counting problems', 'Count all the outcomes, then the ones you want. If that is long, count the opposite'],
  'Number theory': ['Factors and remainders replace a lot of slow arithmetic', 'Write the prime factorization first. For remainders, look for the repeating pattern'],
  'Practice test': ['A full test is the only way to practice pacing all 25', 'Reach #15 by 14 minutes and #21 by 28. Then pick your best 3 and fill every blank'],
  'Learn from the test': ['Fixing misses is where a practice test pays off', 'Name what went wrong: the idea, the arithmetic or the clock. Then solve it from a blank page'],
  'Fast start': ['Quick, accurate early answers buy time for #15–25', 'Reread what the question asks for before you choose an answer'],
  'Weakest topic': ['Your lowest topic is the easiest place to gain points', 'Name the idea before you calculate anything'],
  'Dress rehearsal': ['Test day should feel like something you have already done', 'Use the same pacing: #15 by 14 minutes, #21 by 28, no blanks'],
  'Last tune-up': ['A short, easy set keeps you quick without tiring you out', 'Go for clean work, not a record time'],
  'Day before the test': ['Rest helps more than one more set', 'Remember the plan: skip early, come back, fill every blank'],
};

// The study plan. Each session is [title, steps], done in order at any pace. app.js runs the steps.
const PLAN = (() => {
  const range = (y, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${y}-${a + i}`);
  const fast = y => ({ type: 'timed', name: 'Fast start', ids: range(y, 1, 14), min: 14, goal: 13,
    text: '14 problems in 14 minutes, aim for 13. No plan in 45 seconds? Skip it', pace: [[13, ''], [14, 'Fill every blank']] });
  const hard = y => ({ type: 'timed', name: 'Hard finish', ids: range(y, 15, 25), min: 23, goal: 7,
    text: '#15–20 in 14 minutes, then your best 3 of #21–25 in 9. Aim for 7 right',
    pace: [[14, 'Now #15–20'], [21, 'Now your best 3 of #21–25'], [23, 'Fill every blank']] });
  const test = y => ({ type: 'timed', name: `${y} AMC 8`, ids: range(y, 1, 25), min: 40, goal: 20,
    text: 'Full test in 40 minutes, aim for 20. Leave no blanks',
    pace: [[14, 'Now #1–14'], [28, 'Now #15–20'], [37, 'Now your best 3 of #21–25'], [40, 'Fill every blank']] });
  const learn = (name, ids, text = 'Up to 4 minutes each', limit = 240) => ({ type: 'learn', name, ids: ids.split(' '), text, limit });
  const slow = { type: 'slow', name: 'Find a faster way', text: 'Redo your two slowest right answers. Try the choices, symmetry or a sketch', limit: 0 };
  const redo = { type: 'redo', name: 'Rematch', text: 'Problems that beat you before. Start from a blank page', limit: 240 };
  const weak = { type: 'weak', name: 'Weakest topic', text: '4 new problems from your lowest-scoring topic', limit: 240 };
  const check = (name, text) => ({ type: 'check', name, text });
  // Tells apart the sessions that share a title.
  const detail = (title, steps) => { const s = steps.find(s => s.type === 'timed'); return s && /finish|test|rehearsal/i.test(title) ? s.ids[0].slice(0, 4) : ''; };
  return [
    ['Hardest four', [
      check('Check your registration', 'Confirm your AMC 8 date, time and place'),
      learn('2024 #22–25', '2024-22 2024-23 2024-24 2024-25', 'No time limit. Work without help first', 0)]],
    ['Area ratios', [fast(2010), learn('Similar triangles and area', '2018-20 2017-16 2012-23 2016-22'), slow]],
    ['Hard finish', [hard(2009), slow, redo]],
    ['Organized counting', [fast(2011), learn('Organized counting', '2019-25 2011-19 2013-21 2010-25'), slow]],
    ['Hard finish', [hard(2008), slow, redo]],
    ['Shapes and solids', [fast(2012), learn('Right triangles, circles and solids', '2014-19 2013-18 2017-18 2016-25'), slow]],
    ['Hard finish', [hard(2007), slow, redo]],
    ['Probability', [fast(2013), learn('Probability', '2011-18 2016-21 2017-20 2018-23'), slow]],
    ['Hard finish', [hard(2006), slow, redo]],
    ['Number theory', [fast(2014), learn('Number theory', '2015-20 2016-20 2018-21 2015-24'), slow]],
    ['Hard finish', [hard(2005), slow, redo]],
    ['Practice test', [test(2020)]],
    ['Learn from the test', [redo, slow]],
    ['Hard finish', [hard(2004), slow, redo]],
    ['Fast start', [fast(2015), redo]],
    ['Practice test', [test(2022)]],
    ['Learn from the test', [redo, slow]],
    ['Hard finish', [hard(2003), slow, redo]],
    ['Weakest topic', [fast(2016), weak, slow]],
    ['Hard finish', [hard(2002), slow, redo]],
    ['Dress rehearsal', [
      check('Set up like the real thing', 'Same time of day, scratch paper, no calculator, phone away'), test(2025)]],
    ['Learn from the test', [redo, slow]],
    ['Weakest topic', [weak, redo]],
    ['Last tune-up', [fast(2017)]],
    ['Day before the test', [check('Pack and sleep', 'Pencils, eraser, scratch paper if allowed. No math')]],
  ].map(([title, steps], n) => ({ n: n + 1, title, detail: detail(title, steps), steps: steps.map((s, i) => ({ ...s, session: n + 1, key: `${n + 1}/${i}` })) }));
})();

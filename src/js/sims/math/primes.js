import { C, TAU, clamp, rgba, text, tag, backdrop, roundRect } from '../../core/util.js';

// Prime numbers, computed exactly.
// sieve: Eratosthenes on 1…N, crossing out p², p²+p, … for each prime p with p² ≤ N.
// count: π(x) (a sieve up to a million) against Gauss’s x / ln x and the logarithmic integral
//        Li(x) = ∫₂ˣ dt / ln t (Simpson’s rule in u = ln t), on axes that zoom out as x grows.
// gaps:  the gap from each prime below a million to the next; twin primes (gap 2), record gaps,
//        and ln p, the average gap the prime number theorem predicts.
// ulam:  the Ulam spiral, starting at 1 or at 41 (then Euler’s n² + n + 41 runs down a diagonal).

const LIM = 1_000_000;
let COMP = null, PI = null, PRIMES = null;
function sieveAll() {
  if (COMP) return;
  COMP = new Uint8Array(LIM + 1);
  COMP[0] = COMP[1] = 1;
  for (let i = 2; i * i <= LIM; i++) if (!COMP[i]) for (let j = i * i; j <= LIM; j += i) COMP[j] = 1;
  PI = new Uint32Array(LIM + 1);
  const list = [];
  let c = 0;
  for (let i = 0; i <= LIM; i++) {
    if (!COMP[i]) {
      c++;
      list.push(i);
    }
    PI[i] = c;
  }
  PRIMES = Int32Array.from(list);
}
const isPrime = (n) => n >= 2 && n <= LIM && !COMP[n];
function factorise(n) {
  const out = [];
  for (let p = 2; p * p <= n; p++) {
    let k = 0;
    while (n % p === 0) {
      n /= p;
      k++;
    }
    if (k) out.push(k > 1 ? `${p}${String(k).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')}` : String(p));
  }
  if (n > 1) out.push(String(n));
  return out.join(' × ');
}
function Li(x) {
  if (x <= 2) return 0;
  const a = Math.log(2), b = Math.log(x), n = 60, hh = (b - a) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const u = a + i * hh;
    s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * (Math.exp(u) / u);
  }
  return (s * hh) / 3;
}
const fmtN = (v) => Math.round(v).toLocaleString('en-US');
const SIEVE_COL = { 2: C.cyan, 3: C.violet, 5: C.amber, 7: C.lime, 11: C.orange, 13: C.pink, 17: C.blue, 19: C.teal };
const SUP = (k) => String(k).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
const S_ULAM = 201;

export default {
  id: 'primes',
  title: 'Prime Numbers: Sieves, Spirals and Gaps',
  category: 'math',
  tagline: 'The building blocks of every whole number: easy to define, endlessly surprising.',
  ages: ['11-14', '14-16', '16+'],
  topics: ['Number theory', 'Patterns', 'Sequences'],
  keywords: ['prime numbers', 'sieve of Eratosthenes', 'prime factorisation', 'fundamental theorem of arithmetic', 'Euclid infinitely many primes', 'prime number theorem', 'prime counting function', 'logarithmic integral', 'Gauss', 'twin primes', 'prime gaps', 'Ulam spiral', 'Euler polynomial', 'n² + n + 41', 'Mersenne prime', 'largest known prime', 'RSA'],
  blurb:
    'A prime is a whole number with exactly two divisors: 1 and itself. Every other number above 1 is built by multiplying primes together, in exactly one way, so primes are the atoms of arithmetic. Yet they are scattered in a pattern nobody fully understands. Sieve them out the way the ancient Greeks did, count how they thin out, hunt for twin primes and watch strange diagonal lines appear in Ulam’s spiral. Every number here is computed live.',
  ideas: [
    'Every whole number above 1 is a product of primes in <b>exactly one way</b> (12 = 2² × 3).',
    'The <b>sieve of Eratosthenes</b> crosses out multiples; you only need primes up to <b>√N</b>.',
    'There are <b>infinitely many</b> primes (Euclid, about 300 BC).',
    'Near x, about <b>1 number in ln x</b> is prime: π(x) ≈ x ÷ ln x (proved in 1896).',
    '<b>Twin primes</b> like 11 and 13 keep appearing; whether they go on forever is unsolved.',
    'Multiplying primes is easy but splitting a number back into them is hard: that is what keeps <b>RSA</b> secure.',
  ],
  hint: 'Point at any number to see its prime factors',
  renderScale: 1,
  thumbChapter: 5,
  thumbFrames: 420,
  params: [
    {
      key: 'scene', label: 'Show', type: 'select', value: 'sieve', instant: true,
      options: [{ value: 'sieve', label: 'Sieve of Eratosthenes' }, { value: 'count', label: 'Counting primes' }, { value: 'gaps', label: 'Gaps and twin primes' }, { value: 'ulam', label: 'Ulam spiral' }],
    },
    { key: 'upto', label: 'Sieve up to', type: 'select', value: '200', options: [{ value: '100', label: '100' }, { value: '200', label: '200' }, { value: '400', label: '400' }] },
    { key: 'euler', label: 'Start the spiral at 41', type: 'toggle', value: false },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.25, max: 4, step: 0.05, value: 1, unit: '×' },
    // the quick checks and the first chapter show the sieve already finished
    { key: 'prefill', type: 'toggle', value: false, hidden: true },
    { key: 'again', label: 'Run again', type: 'button', action: (s) => s.restart() },
  ],
  story: [
    {
      title: 'The atoms of arithmetic',
      text: 'A <b>prime</b> can only be divided evenly by 1 and itself: 2, 3, 5, 7, 11… Every other number above 1 is a product of primes in <b>exactly one way</b>: 84 = 2² × 3 × 7, and no other set of primes multiplies to 84. Point at any number to take it apart. (1 is not prime, otherwise that “one way” would fail: 84 = 1 × 2² × 3 × 7 too.)',
      params: { scene: 'sieve', upto: '100', prefill: true, speed: 1 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'The sieve of Eratosthenes',
      text: 'Over 2,200 years ago Eratosthenes, who also measured the size of the Earth, found primes like this: circle 2, cross out every second number after it; circle 3, cross out every third… Each colour is a prime’s multiples. Start crossing at p², because smaller multiples were already caught. Once p² passes the end, everything left is prime.',
      params: { scene: 'sieve', upto: '200', prefill: false, speed: 1.5 },
      check: {
        q: 'To find every prime up to 200, what is the largest prime whose multiples you need to cross out?',
        options: ['13', '97', '199'],
        answer: 0,
        setup: { scene: 'sieve', upto: '200', prefill: true },
        explain: 'Any composite number up to 200 has a prime factor no bigger than √200 ≈ 14.1, so crossing out the multiples of 2, 3, 5, 7, 11 and 13 catches them all. 17² = 289 is already past 200.',
      },
      enter: (s) => s.restart(),
      duration: 18,
    },
    {
      title: 'They never run out',
      text: 'Around 300 BC Euclid proved there is no largest prime: multiply all the primes on any list and add 1. That number leaves remainder 1 when divided by each of them, so its prime factors are missing from the list. But primes do thin out. The amber staircase counts them, π(x); as we zoom out to a million it hugs Gauss’s guess, <b>x ÷ ln x</b>, and even closer, the teal curve Li(x).',
      formula: 'π(x) ≈ x ÷ ln x',
      params: { scene: 'count', prefill: false, speed: 1 },
      enter: (s) => s.restart(),
      duration: 18,
    },
    {
      title: 'One in ln x',
      text: 'Gauss noticed this at about 15 by studying tables of primes; it was proved in 1896 as the <b>prime number theorem</b>. It means that near a number x, roughly one number in every <b>ln x</b> is prime. ln x grows very slowly, so primes thin out, but never stop.',
      check: {
        q: 'Near one million, roughly how often is a number prime? (ln 1,000,000 ≈ 13.8)',
        options: ['1 in 2', '1 in 14', '1 in 1,000'],
        answer: 1,
        setup: { scene: 'count', prefill: true },
        explain: 'The prime number theorem says the chance near x is about 1 ÷ ln x, and ln 1,000,000 ≈ 13.8. Indeed there are 78,498 primes below a million: one in 12.7 on average, and they get rarer towards the end.',
      },
      params: { scene: 'count', prefill: true, speed: 1 },
      duration: 15,
    },
    {
      title: 'Gaps and twins',
      text: 'Each dot is a prime below a million, placed by the gap to the next prime. The gaps grow, on average, like <b>ln p</b> (pink line), with rare record gaps (amber). Yet <b>twin primes</b>, just 2 apart like 1,000,037 and 1,000,039, keep appearing (teal). Are there infinitely many? Nobody knows. In 2013 Yitang Zhang proved some gap under 70 million repeats forever; it has since been cut to 246.',
      params: { scene: 'gaps', prefill: false, speed: 1 },
      enter: (s) => s.restart(),
      duration: 18,
    },
    {
      title: 'Ulam’s doodle',
      text: 'In 1963 the mathematician Stanisław Ulam, bored in a meeting, wrote the numbers in a square spiral and circled the primes. Zoom out to 40,000 numbers and the primes line up along <b>diagonals</b>. Each diagonal is the values of a formula like 4n² + bn + c, and some quadratics hit primes far more often than chance.',
      params: { scene: 'ulam', euler: false, speed: 1 },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Euler’s lucky formula',
      text: 'Start the spiral at 41 and a long diagonal of primes runs through the middle (teal). They are the values of <b>n² + n + 41</b>, which Euler noticed in 1772 is prime for every n from 0 to 39. No formula of this kind gives only primes.',
      formula: 'n² + n + 41',
      check: {
        q: 'n² + n + 41 is prime for n = 0, 1, 2, … 39. What about n = 40?',
        options: ['Prime again', '41 × 41', 'An even number'],
        answer: 1,
        setup: { scene: 'ulam', euler: true },
        explain: '40² + 40 + 41 = 1,600 + 40 + 41 = 1,681 = 41². A run of 40 primes is remarkable, but every non-constant polynomial eventually gives a composite number.',
      },
      params: { scene: 'ulam', euler: true, speed: 1 },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Primes guard your secrets',
      text: 'Multiplying two primes takes a computer no time; splitting the product back into them is so hard that <b>RSA encryption</b> depends on it (see the public-key encryption simulation). And the hunt goes on: in October 2024 a volunteer found 2¹³⁶²⁷⁹⁸⁴¹ − 1, a prime with over 41 million digits, the largest known at the time.',
      params: { scene: 'sieve', upto: '400', prefill: true, speed: 1 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Your turn',
      text: 'Run the sieve up to 400, then point at numbers to factor them. Try the spiral from 1 and from 41, and watch the gaps and counts grow.',
      params: { scene: 'sieve', upto: '400', prefill: false, speed: 2 },
      enter: (s) => s.restart(),
      duration: 20,
    },
  ],
  create(api) {
    const { ctx, params } = api;
    sieveAll();
    let N = 200, lastP = 1, crossed = null, events = [], ev = 0, evT = 0, done = false, cur = null, hover = null;
    let logx = 1, sweep = 0, count = 1, ulamXY = null, gapLayer = null, gapKey = '', records = [], ulamLayer = null, ulamKey = '';
    const EULER = new Set(Array.from({ length: 400 }, (_, n) => n * n + n + 41));

    // ulam spiral coordinates for k = 0 … S² − 1
    {
      const n = S_ULAM * S_ULAM;
      ulamXY = new Int16Array(n * 2);
      let x = 0, y = 0, k = 0, len = 1, dir = 0;
      const D = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      ulamXY[0] = 0;
      ulamXY[1] = 0;
      k = 1;
      while (k < n) {
        for (let rep = 0; rep < 2 && k < n; rep++) {
          for (let s = 0; s < len && k < n; s++) {
            x += D[dir][0];
            y += D[dir][1];
            ulamXY[2 * k] = x;
            ulamXY[2 * k + 1] = y;
            k++;
          }
          dir = (dir + 1) % 4;
        }
        len++;
      }
    }
    // spiral positions k whose number is prime, for the spiral from 1 and from 41
    const ULAM_PRIMES = {};
    for (const start of [1, 41]) {
      const ks = [];
      for (let k = 0; k < S_ULAM * S_ULAM; k++) if (isPrime(start + k)) ks.push(k);
      ULAM_PRIMES[start] = Int32Array.from(ks);
    }
    // record gaps below a million
    {
      let best = 0;
      for (let i = 0; i + 1 < PRIMES.length; i++) {
        const g = PRIMES[i + 1] - PRIMES[i];
        if (g > best) {
          best = g;
          records.push([PRIMES[i], g]);
        }
      }
    }

    function buildSieve() {
      N = +params.upto;
      crossed = new Int16Array(N + 1);
      events = [];
      const mark = new Uint8Array(N + 1);
      for (let p = 2; p * p <= N; p++) {
        if (mark[p]) continue;
        events.push({ t: 'prime', p });
        for (let m = p * p; m <= N; m += p) {
          events.push({ t: 'cross', m, p });
          mark[m] = 1;
        }
      }
      events.push({ t: 'done' });
      ev = 0;
      evT = 0;
      done = false;
      cur = null;
      lastP = 1;
      if (params.prefill) {
        for (const e of events) if (e.t === 'cross' && !crossed[e.m]) crossed[e.m] = e.p;
        ev = events.length;
        done = true;
      }
    }
    function restart() {
      buildSieve();
      logx = params.prefill ? 6 : 1;
      sweep = params.prefill ? LIM : 0;
      count = 1;
    }
    restart();

    // wide screens: the column right of the story card; tablets: the strip above it
    const area = () => {
      const { w, h } = api;
      if (w < 700) {
        // portrait phones put the story card under the stage, so the whole canvas is free
        const below = w <= 600 && h > w * 0.9;
        return { x: 12, y: 34, w: w - 24, h: below ? h - 44 : Math.max(200, h - 34 - 250), phone: true };
      }
      if (w >= 1000) return { x: 510, y: 88, w: w - 540, h: h - 88 - 24 };
      return { x: 30, y: 88, w: w - 60, h: Math.max(260, h - 88 - 320) };
    };

    // ---------------------------------------------------------------- sieve
    function sieveGeom() {
      const A = area();
      const cols = A.phone || N === 100 ? 10 : 20;
      const rows = Math.ceil(N / cols);
      const cell = Math.min((A.w - 0) / cols, (A.h - 30) / rows);
      const gw = cell * cols, gh = cell * rows;
      return { A, cols, rows, cell, x0: A.x + (A.w - gw) / 2, y0: A.y + 30 + Math.min(20, (A.h - 30 - gh) / 2) };
    }
    function drawSieve() {
      const g = sieveGeom();
      const pad = g.cell > 14 ? 2 : 1;
      const fs = clamp(g.cell * 0.4, 7, 15);
      const showNum = g.cell >= 15;
      // cells batched by colour, numbers by style: a few draw calls instead of hundreds
      const fills = new Map(), labels = new Map();
      const add = (map, key, item) => (map.get(key) ?? map.set(key, []).get(key)).push(item);
      const r = Math.min(5, g.cell * 0.18);
      let ring = null;
      for (let n = 1; n <= N; n++) {
        const i = n - 1, x = g.x0 + (i % g.cols) * g.cell, y = g.y0 + Math.floor(i / g.cols) * g.cell;
        const by = crossed[n];
        // not crossed out, and below the prime being sieved now (or the sieve has finished): prime
        const known = n > 1 && !by && (done || n <= lastP);
        const fill = by ? rgba(SIEVE_COL[by] || C.blue, 0.2) : known ? rgba(C.amber, done ? 0.85 : 0.75) : 'rgba(255,255,255,0.04)';
        add(fills, fill, [x + pad, y + pad]);
        if (cur && ((cur.t === 'cross' && cur.m === n) || (cur.t === 'prime' && cur.p === n))) ring = [x + pad, y + pad];
        if (showNum) add(labels, known ? 'p' : by ? 'x' : 'n', [String(n), x + g.cell / 2, y + g.cell / 2 + 0.5]);
      }
      const side = g.cell - 2 * pad;
      for (const [fill, cells] of fills) {
        const path = new Path2D();
        for (const [x, y] of cells) path.roundRect(x, y, side, side, r);
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      if (ring) {
        ctx.strokeStyle = SIEVE_COL[cur.p] || C.white;
        ctx.lineWidth = 2.5;
        roundRect(ctx, ring[0], ring[1], side, side, r);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const STYLE = { p: [800, '#1a1205'], x: [500, 'rgba(233,237,247,0.4)'], n: [500, C.ink] };
      for (const [k, items] of labels) {
        ctx.font = `${STYLE[k][0]} ${fs}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = STYLE[k][1];
        for (const [str, x, y] of items) ctx.fillText(str, x, y);
      }
      let msg;
      if (done) msg = `Left standing: ${PI[N]} primes up to ${N}`;
      else if (cur?.t === 'prime') msg = `${cur.p} is prime: cross out its multiples from ${cur.p}${SUP(2)} = ${cur.p * cur.p}`;
      else if (cur?.t === 'cross') msg = `crossing out multiples of ${cur.p}: ${cur.m}`;
      else msg = 'Circle 2, then cross out its multiples…';
      text(ctx, msg, g.A.x, g.A.y + 8, { size: g.A.phone ? 12 : 15, weight: 700, color: cur && !done ? SIEVE_COL[cur.p] || C.amber : C.amber });
      if (hover && hover.scene === 'sieve') {
        const n = hover.n;
        if (n >= 1 && n <= N) {
          const lab = n === 1 ? '1 is neither prime nor composite' : isPrime(n) ? `${n} is prime` : `${n} = ${factorise(n)}`;
          tag(ctx, lab, hover.x, hover.y - 22, isPrime(n) ? C.amber : C.ink, { align: 'center', size: 12 });
        }
      }
    }

    // ---------------------------------------------------------------- counting
    function drawCount() {
      const A = area();
      const x = Math.min(LIM, Math.pow(10, logx));
      const P = { x: A.x + (A.phone ? 36 : 56), y: A.y + 54, w: A.w - (A.phone ? 46 : 120), h: A.h - 54 - 28 };
      const ymax = Math.max(4, Li(x) * 1.08);
      const X = (v) => P.x + (v / x) * P.w, Y = (v) => P.y + P.h - (v / ymax) * P.h;
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(P.x, P.y + P.h);
      ctx.lineTo(P.x + P.w, P.y + P.h);
      ctx.stroke();
      text(ctx, fmtN(x), P.x + P.w, P.y + P.h + 14, { size: 10, align: 'right', color: C.dim, mono: true });
      text(ctx, '0', P.x, P.y + P.h + 14, { size: 10, align: 'center', color: C.dim, mono: true });
      text(ctx, fmtN(ymax), P.x - 6, P.y, { size: 10, align: 'right', color: C.dim, mono: true });
      const cols = Math.max(40, Math.floor(P.w));
      // x / ln x and Li(x)
      const curve = (f, col, dash) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        let first = true;
        for (let i = 0; i <= cols; i += 3) {
          const v = (x * i) / cols;
          if (v < 2.2) continue;
          ctx[first ? 'moveTo' : 'lineTo'](X(v), Y(f(v)));
          first = false;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      curve((v) => v / Math.log(v), C.violet);
      curve(Li, C.teal, [5, 4]);
      // the staircase π(x)
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (x <= 200) {
        let prev = 0;
        ctx.moveTo(X(0), Y(0));
        for (let v = 1; v <= x; v++) {
          if (PI[v] !== prev) {
            ctx.lineTo(X(v), Y(prev));
            ctx.lineTo(X(v), Y(PI[v]));
            prev = PI[v];
          }
        }
        ctx.lineTo(X(x), Y(prev));
      } else {
        for (let i = 0; i <= cols; i++) {
          const v = Math.floor((x * i) / cols);
          ctx[i ? 'lineTo' : 'moveTo'](X(v), Y(PI[v]));
        }
      }
      ctx.stroke();
      if (x <= 60) {
        for (let p = 2; p <= x; p++) if (isPrime(p)) text(ctx, String(p), X(p), Y(PI[p]) - 10, { size: 10, align: 'center', color: C.amber, mono: true });
      }
      const pi = PI[Math.floor(x)];
      const est = x / Math.log(x), li = Li(x);
      text(ctx, `π(${fmtN(x)}) = ${fmtN(pi)} primes`, A.x, A.y + 8, { size: A.phone ? 14 : 18, weight: 800, color: C.amber, mono: true });
      text(ctx, `x ÷ ln x ≈ ${fmtN(est)}`, A.x, A.y + 32, { size: A.phone ? 11 : 13, color: C.violet, mono: true, weight: 700 });
      text(ctx, `Li(x) ≈ ${fmtN(li)}`, A.x + (A.phone ? 150 : 230), A.y + 32, { size: A.phone ? 11 : 13, color: C.teal, mono: true, weight: 700 });
      if (!A.phone) text(ctx, `near x, 1 number in ${Math.log(x).toFixed(1)} is prime`, A.x + A.w, A.y + 8, { size: 12, align: 'right', color: C.dim });
    }

    // ---------------------------------------------------------------- gaps
    function gapGeom() {
      const A = area();
      return { A, P: { x: A.x + (A.phone ? 30 : 44), y: A.y + 50, w: A.w - (A.phone ? 40 : 60), h: A.h - 50 - 26 }, ymax: 120 };
    }
    function ensureGapLayer(g) {
      const key = `${Math.round(g.P.w)}x${Math.round(g.P.h)}`;
      if (gapLayer && gapKey === key) return;
      gapKey = key;
      gapLayer = document.createElement('canvas');
      const W = Math.max(1, Math.round(g.P.w)), H = Math.max(1, Math.round(g.P.h));
      gapLayer.width = W;
      gapLayer.height = H;
      const c = gapLayer.getContext('2d');
      c.fillStyle = 'rgba(120,150,230,0.35)';
      for (let i = 0; i + 1 < PRIMES.length; i++) {
        const gp = PRIMES[i + 1] - PRIMES[i];
        if (gp === 2) continue;
        c.fillRect((PRIMES[i] / LIM) * W, H - (gp / g.ymax) * H - 0.6, 1.2, 1.2);
      }
      c.fillStyle = 'rgba(46,230,166,0.55)';
      for (let i = 0; i + 1 < PRIMES.length; i++) if (PRIMES[i + 1] - PRIMES[i] === 2) c.fillRect((PRIMES[i] / LIM) * W, H - (2 / g.ymax) * H - 1, 1.3, 2);
    }
    function drawGaps() {
      const g = gapGeom();
      ensureGapLayer(g);
      const { P, A } = g;
      const cut = Math.max(0, Math.min(1, sweep / LIM));
      ctx.drawImage(gapLayer, 0, 0, cut * gapLayer.width, gapLayer.height, P.x, P.y, cut * P.w, P.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(P.x, P.y + P.h);
      ctx.lineTo(P.x + P.w, P.y + P.h);
      ctx.stroke();
      const X = (v) => P.x + (v / LIM) * P.w, Y = (v) => P.y + P.h - (v / g.ymax) * P.h;
      for (const gv of [20, 40, 60, 80, 100]) text(ctx, String(gv), P.x - 5, Y(gv), { size: 9, align: 'right', color: C.dim, mono: true });
      text(ctx, 'gap to the next prime', P.x + 4, P.y - 8, { size: 10, color: C.dim });
      text(ctx, '1,000,000', P.x + P.w, P.y + P.h + 13, { size: 10, align: 'right', color: C.dim, mono: true });
      // average gap ln p
      ctx.strokeStyle = rgba(C.pink, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 1; i <= 100; i++) {
        const v = (LIM * i * cut) / 100;
        if (v < 3) continue;
        ctx[i === 1 ? 'moveTo' : 'lineTo'](X(v), Y(Math.log(v)));
      }
      ctx.stroke();
      // records
      let rec = null;
      for (const [p, gp] of records) {
        if (p > sweep) break;
        rec = [p, gp];
        ctx.fillStyle = C.amber;
        ctx.beginPath();
        ctx.arc(X(p), Y(gp), 3.5, 0, TAU);
        ctx.fill();
      }
      if (rec && rec[1] >= 20) tag(ctx, `record: ${fmtN(rec[0])} → ${fmtN(rec[0] + rec[1])} (gap ${rec[1]})`, Math.min(X(rec[0]) + 8, P.x + P.w - 10), Y(rec[1]) - 2, C.amber, { size: 10, align: X(rec[0]) > P.x + P.w * 0.6 ? 'right' : 'left' });
      const upto = Math.floor(sweep);
      const twins = countTwins(upto);
      text(ctx, `primes below ${fmtN(Math.max(2, upto))}: ${fmtN(PI[Math.max(2, Math.min(LIM, upto))])}`, A.x, A.y + 8, { size: A.phone ? 13 : 16, weight: 800, color: C.ink, mono: true });
      text(ctx, `twin pairs: ${fmtN(twins)}`, A.x, A.y + 30, { size: A.phone ? 11 : 13, weight: 700, color: C.teal, mono: true });
      text(ctx, 'average gap ≈ ln p', A.x + (A.phone ? 140 : 200), A.y + 30, { size: A.phone ? 11 : 13, weight: 700, color: C.pink });
    }
    let twinCache = [0, 0];
    function countTwins(upto) {
      if (twinCache[0] === upto) return twinCache[1];
      let c = 0;
      for (let i = 0; i + 1 < PRIMES.length && PRIMES[i + 1] <= upto; i++) if (PRIMES[i + 1] - PRIMES[i] === 2) c++;
      twinCache = [upto, c];
      return c;
    }

    // ---------------------------------------------------------------- ulam spiral
    function ulamGeom() {
      const A = area();
      const side = Math.min(A.w, A.h - 26);
      const r = (Math.ceil(Math.sqrt(count)) + 1) / 2;
      const cell = Math.min(46, side / (2 * r + 1));
      return { A, side, cell, cx: A.x + A.w / 2, cy: A.y + 26 + (A.h - 26) / 2 };
    }
    function drawUlam() {
      const g = ulamGeom();
      const start = params.euler ? 41 : 1;
      const n = Math.floor(count);
      const c = g.cell;
      const big = c >= 22;
      const fs = clamp(c * 0.36, 8, 15);
      ctx.save();
      ctx.beginPath();
      ctx.rect(g.cx - g.side / 2, g.cy - g.side / 2, g.side, g.side);
      ctx.clip();
      if (big) {
        // the path of the spiral
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k < n; k++) ctx[k ? 'lineTo' : 'moveTo'](g.cx + ulamXY[2 * k] * c, g.cy + ulamXY[2 * k + 1] * c);
        ctx.stroke();
      }
      const sz = Math.max(1.3, c * (big ? 0.84 : 0.92));
      if (big) {
        // one path per colour, then the numbers (composites only while the squares are roomy)
        const paths = { p: new Path2D(), e: new Path2D(), c: new Path2D() };
        for (let k = 0; k < n; k++) {
          const v = start + k;
          const x = g.cx + ulamXY[2 * k] * c, y = g.cy + ulamXY[2 * k + 1] * c;
          const path = isPrime(v) ? (params.euler && EULER.has(v) ? paths.e : paths.p) : paths.c;
          path.roundRect(x - sz / 2, y - sz / 2, sz, sz, 4);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fill(paths.c);
        ctx.fillStyle = rgba(C.amber, 0.85);
        ctx.fill(paths.p);
        ctx.fillStyle = C.teal;
        ctx.fill(paths.e);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const prime of c >= 30 ? [false, true] : [true]) {
          ctx.font = `${prime ? 800 : 500} ${fs}px "JetBrains Mono", ui-monospace, monospace`;
          ctx.fillStyle = prime ? '#1a1205' : 'rgba(233,237,247,0.45)';
          for (let k = 0; k < n; k++) {
            const v = start + k;
            if (isPrime(v) === prime) ctx.fillText(String(v), g.cx + ulamXY[2 * k] * c, g.cy + ulamXY[2 * k + 1] * c + 0.5);
          }
        }
      } else {
        // the primes are added to a picture of the whole spiral as they appear; zoomed in a little,
        // they are drawn directly instead so the squares stay sharp
        const fullC = g.side / S_ULAM;
        const ks = ULAM_PRIMES[start];
        if (c > fullC * 1.6) {
          ctx.fillStyle = C.amber;
          for (let i = 0; i < ks.length && ks[i] < n; i++) {
            const k = ks[i];
            ctx.fillStyle = params.euler && EULER.has(start + k) ? C.teal : C.amber;
            ctx.fillRect(g.cx + ulamXY[2 * k] * c - sz / 2, g.cy + ulamXY[2 * k + 1] * c - sz / 2, sz, sz);
          }
        } else {
          const scale = api.dpr || 1;
          const key = `${start}:${params.euler}:${Math.round(g.side)}:${scale}`;
          if (!ulamLayer || ulamKey !== key || n < ulamLayer.n) {
            ulamLayer = document.createElement('canvas');
            ulamLayer.width = ulamLayer.height = Math.ceil(g.side * scale);
            ulamLayer.n = 0;
            ulamLayer.i = 0;
            ulamKey = key;
          }
          const lc = ulamLayer.getContext('2d');
          lc.setTransform(scale, 0, 0, scale, 0, 0);
          const L = g.side / 2, fs2 = Math.max(1.2, fullC * 0.92);
          for (; ulamLayer.i < ks.length && ks[ulamLayer.i] < n; ulamLayer.i++) {
            const k = ks[ulamLayer.i];
            lc.fillStyle = params.euler && EULER.has(start + k) ? C.teal : C.amber;
            lc.fillRect(L + ulamXY[2 * k] * fullC - fs2 / 2, L + ulamXY[2 * k + 1] * fullC - fs2 / 2, fs2, fs2);
          }
          ulamLayer.n = n;
          // show the part of the picture the current zoom covers
          const sw = (g.side * fullC) / c;
          const src = ((L - sw / 2) * ulamLayer.width) / g.side, srcW = (sw * ulamLayer.width) / g.side;
          ctx.drawImage(ulamLayer, src, src, srcW, srcW, g.cx - g.side / 2, g.cy - g.side / 2, g.side, g.side);
        }
      }
      ctx.restore();
      const last = start + n - 1;
      text(ctx, `${fmtN(n)} numbers, ${start} to ${fmtN(last)}: ${fmtN(PI[last] - PI[start - 1])} primes`, g.A.x, g.A.y + 8, { size: g.A.phone ? 12 : 15, weight: 700, color: C.amber });
      if (params.euler) text(ctx, 'teal: n² + n + 41', g.A.x + g.A.w, g.A.y + 8, { size: 12, align: 'right', weight: 700, color: C.teal });
      if (hover && hover.scene === 'ulam' && hover.v) {
        const v = hover.v;
        const lab = isPrime(v) ? `${fmtN(v)} is prime` : `${fmtN(v)} = ${factorise(v)}`;
        tag(ctx, lab, hover.x, hover.y - 22, isPrime(v) ? C.amber : C.ink, { align: 'center', size: 12 });
      }
    }

    function pickAt(p) {
      hover = null;
      if (params.scene === 'sieve') {
        const g = sieveGeom();
        const i = Math.floor((p.x - g.x0) / g.cell), j = Math.floor((p.y - g.y0) / g.cell);
        if (i < 0 || i >= g.cols || j < 0 || j >= g.rows) return;
        hover = { scene: 'sieve', n: j * g.cols + i + 1, x: g.x0 + (i + 0.5) * g.cell, y: g.y0 + j * g.cell };
      } else if (params.scene === 'ulam') {
        const g = ulamGeom();
        const gx = Math.round((p.x - g.cx) / g.cell), gy = Math.round((p.y - g.cy) / g.cell);
        // ring number and position along the ring give k
        const n = Math.floor(count);
        for (let k = 0; k < n; k++) {
          if (ulamXY[2 * k] === gx && ulamXY[2 * k + 1] === gy) {
            hover = { scene: 'ulam', v: (params.euler ? 41 : 1) + k, x: g.cx + gx * g.cell, y: g.cy + gy * g.cell - g.cell / 2 };
            return;
          }
        }
      }
    }

    return {
      restart,
      onParam(k, v) {
        if (k === 'upto' || (k === 'prefill' && v)) buildSieve();
        if (k === 'prefill' && v) {
          logx = 6;
          sweep = LIM;
          count = S_ULAM * S_ULAM;
        }
        if (k === 'scene' || k === 'euler') {
          hover = null;
          if (k === 'euler') {
            count = 1;
            ulamLayer = null;
          }
        }
      },
      pointerMove(p) {
        pickAt(p);
      },
      pointerDown(p) {
        pickAt(p);
      },
      update(dt) {
        const s = dt * params.speed;
        if (params.scene === 'sieve' && !done) {
          evT += s;
          for (;;) {
            const e = events[ev];
            if (!e) break;
            const dur = e.t === 'prime' ? 0.9 : e.t === 'done' ? 0 : 0.06 * (N > 200 ? 0.5 : 1);
            if (evT < dur) break;
            evT -= dur;
            cur = e;
            if (e.t === 'prime') lastP = e.p;
            if (e.t === 'cross' && !crossed[e.m]) crossed[e.m] = e.p;
            if (e.t === 'done') {
              done = true;
              cur = null;
            }
            ev++;
          }
        }
        if (params.scene === 'count') logx = Math.min(6, logx + s * 0.4);
        if (params.scene === 'gaps') sweep = Math.min(LIM, sweep + s * 75000);
        if (params.scene === 'ulam') count = Math.min(S_ULAM * S_ULAM, count + s * Math.max(2.5, count * 0.5));
      },
      draw() {
        const { w, h } = api;
        backdrop(ctx, w, h, { grid: false });
        if (params.scene === 'sieve') drawSieve();
        else if (params.scene === 'count') drawCount();
        else if (params.scene === 'gaps') drawGaps();
        else drawUlam();
      },
      stats() {
        if (params.scene === 'sieve') {
          const sieved = Object.keys(SIEVE_COL).map(Number).filter((p) => p * p <= N);
          return [
            { label: 'Numbers', value: `1 to ${N}` },
            { label: 'Primes up to N', value: done ? String(PI[N]) : '…', color: C.amber },
            { label: `Sieving primes (≤ √${N} ≈ ${Math.sqrt(N).toFixed(1)})`, value: sieved.join(', ') },
          ];
        }
        if (params.scene === 'count') {
          const x = Math.min(LIM, Math.pow(10, logx));
          const pi = PI[Math.floor(x)];
          return [
            { label: 'x', value: fmtN(x) },
            { label: 'π(x), primes up to x', value: fmtN(pi), color: C.amber },
            { label: 'x ÷ ln x is off by', value: `${(((x / Math.log(x)) / pi - 1) * 100).toFixed(1)} %`, color: C.violet },
            { label: 'Li(x) is off by', value: `${((Li(x) / pi - 1) * 100).toFixed(2)} %`, color: C.teal },
          ];
        }
        if (params.scene === 'gaps') {
          const upto = Math.floor(sweep);
          const rec = records.filter(([p]) => p <= upto).at(-1);
          return [
            { label: 'Primes so far', value: fmtN(PI[Math.max(2, Math.min(LIM, upto))]) },
            { label: 'Twin prime pairs', value: fmtN(countTwins(upto)), color: C.teal },
            { label: 'Biggest gap so far', value: rec ? `${rec[1]} (after ${fmtN(rec[0])})` : '—', color: C.amber },
          ];
        }
        const start = params.euler ? 41 : 1, n = Math.floor(count);
        return [
          { label: 'Numbers in the spiral', value: fmtN(n) },
          { label: 'Primes among them', value: fmtN(PI[start + n - 1] - PI[start - 1]), color: C.amber },
          { label: 'Centre', value: String(start) },
        ];
      },
    };
  },
};

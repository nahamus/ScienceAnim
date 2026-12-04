import { C, TAU, clamp, lerp, rgba, text, tag, backdrop, roundRect, arrow, easeInOut, seeded } from '../../core/util.js';

// Post-quantum encryption, three scenes.
// threat:  bits of security of today's methods, and what a large quantum computer would leave of them
//          (Shor breaks RSA and elliptic curves outright; Grover halves the bits of a shared key).
//          ML-KEM-768 numbers are the core-SVP estimates from the Kyber round-3 specification.
// lattice: the same 2-D lattice described by a short, nearly square basis (Alice's private map) and by
//          a long, skewed basis of the same lattice (B·U with U = [[5,4],[6,5]], det 1). Rounding a
//          target point in basis coordinates (Babai's rounding) finds the nearest point with the good
//          basis and lands far off with the bad one.
// lwe:     a real toy Regev cryptosystem: q = 97, secret s with 4 entries, public key A (8×4) and
//          b = A·s + e (mod q) with small noise e. A bit is sent by adding a random subset of the rows,
//          plus ⌊q/2⌋ for a 1. Alice computes v = b′ − a′·s = (sum of the noise) + bit·48 and reads
//          the bit from which half of the clock v lands in. Eve runs Gaussian elimination mod q.

const Q = 97, NS = 4, M = 8, HALF = Math.floor(Q / 2);
const md = (a) => ((a % Q) + Q) % Q;
const modPow = (a, k) => {
  let r = 1;
  a = md(a);
  while (k > 0) {
    if (k & 1) r = (r * a) % Q;
    a = (a * a) % Q;
    k >>= 1;
  }
  return r;
};
const modInv = (a) => modPow(a, Q - 2);
const dot = (a, s) => a.reduce((acc, v, j) => acc + v * s[j], 0);
const MESSAGE = 'HI';
const BITS = [...MESSAGE].flatMap((ch) => ch.charCodeAt(0).toString(2).padStart(8, '0').split('').map(Number));

const SCHEMES = [
  { name: 'RSA-2048', kind: 'public key (padlock)', now: 112, q: 0, note: 'broken by Shor' },
  { name: 'Elliptic curve P-256', kind: 'public key (padlock)', now: 128, q: 0, note: 'broken by Shor' },
  { name: 'AES-128', kind: 'shared secret key', now: 128, q: 64, note: 'halved by Grover' },
  { name: 'AES-256', kind: 'shared secret key', now: 256, q: 128, note: 'halved by Grover' },
  { name: 'ML-KEM-768', kind: 'public key, lattice-based', now: 182, q: 165, note: 'best known attacks' },
];

// lattice bases (columns), in units of the lattice spacing
const GOOD = [[1, 0.12], [0.3, 0.95]];
const comb = (a, b, B) => [a * B[0][0] + b * B[1][0], a * B[0][1] + b * B[1][1]];
const BAD = [comb(5, 6, GOOD), comb(4, 5, GOOD)];
function toCoords(B, x, y) {
  const [[a, c], [b, d]] = B; // columns (a,c) and (b,d)
  const det = a * d - b * c;
  return [(d * x - b * y) / det, (-c * x + a * y) / det];
}

function solveMod(A, b) {
  // Gaussian elimination mod Q, keeping one pivot row per unknown
  const R = A.map((r, i) => [...r, b[i]]);
  const used = new Array(R.length).fill(false), piv = [];
  for (let col = 0; col < NS; col++) {
    const i = R.findIndex((r, k) => !used[k] && r[col] !== 0);
    if (i < 0) return null;
    used[i] = true;
    piv.push(i);
    const inv = modInv(R[i][col]);
    R[i] = R[i].map((v) => (v * inv) % Q);
    for (let k = 0; k < R.length; k++) {
      if (k === i || R[k][col] === 0) continue;
      const f = R[k][col];
      R[k] = R[k].map((v, j) => md(v - f * R[i][j]));
    }
  }
  return { s: piv.map((i) => R[i][NS]), piv };
}

const PH = { pick: 0.9, sum: 0.8, dec: 1.0, show: 0.45 };

export default {
  id: 'post-quantum',
  title: 'Post-Quantum Encryption',
  category: 'cs',
  tagline: 'Quantum computers could break today’s padlocks. The replacement hides secrets in noise on a lattice.',
  ages: ['14-16', '16+'],
  topics: ['Cryptography', 'Quantum computing'],
  keywords: ['post-quantum cryptography', 'PQC', 'lattice', 'learning with errors', 'LWE', 'ML-KEM', 'Kyber', 'FIPS 203', 'Shor', 'Grover', 'harvest now decrypt later', 'quantum computer', 'RSA', 'elliptic curve', 'AES', 'Gaussian elimination', 'Regev'],
  blurb:
    'The padlock in your browser relies on maths problems, factoring and elliptic curves, that a large enough quantum computer could solve quickly with <b>Shor’s algorithm</b>. Nobody has built one yet, but messages recorded today could be read when someone does. So in 2024 the US standards body NIST published new methods built on problems that quantum computers don’t help with. The main one, <b>ML-KEM</b> (Kyber), hides a secret in equations with a little deliberate <b>noise</b>: with the noise, solving them becomes a hard search through a many-dimensional <b>lattice</b>. Here you can run a tiny real version.',
  ideas: [
    'Shor’s algorithm would break <b>RSA</b> and <b>elliptic curves</b>; Grover’s only halves the bits of a shared key like AES.',
    '<b>Harvest now, decrypt later</b>: secrets recorded today could be opened by a future quantum computer.',
    'A <b>lattice</b> is a grid of points. With a short, square map it is easy to find the nearest point; with a long, skewed map of the same grid it is hard.',
    '<b>Learning with errors</b>: b = A·s + e. Without the small noise e, school algebra finds s; with it, nobody knows a fast way, even with a quantum computer.',
    'A bit is hidden as “near 0” or “near half way round” on a clock. Too much noise and the bit can flip.',
    'NIST standardised <b>ML-KEM</b> in 2024 (FIPS 203); browsers and messaging apps already use it alongside the old methods.',
  ],
  hint: 'Drag the target point in the lattice; turn the noise up and down',
  renderScale: 1,
  thumbChapter: 5,
  thumbFrames: 260,
  params: [
    {
      key: 'scene', label: 'Show', type: 'select', value: 'threat', instant: true,
      options: [{ value: 'threat', label: 'What quantum computers break' }, { value: 'lattice', label: 'A lattice and two maps' }, { value: 'lwe', label: 'Learning with errors' }],
    },
    { key: 'quantum', label: 'A large quantum computer exists', type: 'toggle', value: false },
    { key: 'basis', label: 'Lattice map', type: 'select', value: 'good', options: [{ value: 'good', label: 'Short, square (private)' }, { value: 'bad', label: 'Long, skewed (public)' }] },
    { key: 'noise', label: 'Noise size', type: 'range', min: 0, max: 20, step: 1, value: 2, format: (v) => `± ${Math.round(v)}` },
    { key: 'eve', label: 'Eve tries algebra', type: 'toggle', value: false },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.3, max: 4, step: 0.05, value: 1, unit: '×' },
    { key: 'keys', label: 'New keys', type: 'button', action: (s) => s.newKeys() },
    { key: 'again', label: 'Send again', type: 'button', action: (s) => s.restart() },
  ],
  story: [
    {
      title: 'Harvest now, decrypt later',
      text: 'Every secure website uses two kinds of lock. A <b>public-key</b> padlock (RSA or elliptic curves) lets two strangers agree a secret key, and that key then scrambles the data with a <b>shared-key</b> cipher like AES. The bars show how hard each is to break: every extra bit doubles the work. Spies can record scrambled traffic today and keep it.',
      params: { scene: 'threat', quantum: false, speed: 1 },
      duration: 15,
    },
    {
      title: 'What a quantum computer breaks',
      text: 'In 1994 Peter Shor found a quantum algorithm that factors numbers and solves elliptic-curve problems quickly. A large quantum computer would break both padlocks completely, and open every recording. <b>Grover’s</b> search only halves the bits of AES, so longer keys fix that. The padlocks need new maths.',
      params: { scene: 'threat', quantum: true },
      check: {
        q: 'A large quantum computer is built. Which of these is still safe?',
        options: ['RSA-2048', 'Elliptic curve P-256', 'AES-256'],
        answer: 2,
        setup: { scene: 'threat', quantum: false },
        explain: 'Shor’s algorithm breaks RSA and elliptic curves outright. Against a shared-key cipher like AES the best quantum attack is Grover’s search, which only halves the bits: AES-256 still has about 128, far out of reach.',
      },
      duration: 16,
    },
    {
      title: 'A grid of points',
      text: 'The new maths uses <b>lattices</b>: points repeating in a regular pattern. Alice’s private map of this lattice is two short, nearly square arrows. To find the lattice point nearest the amber target she writes the target in arrow-steps and <b>rounds</b>. The shaded tile shows every target that rounds to the same point: a neat little square, so she is always close. Drag the target.',
      params: { scene: 'lattice', basis: 'good', quantum: false },
      enter: (s) => s.freeTarget(),
      duration: 16,
    },
    {
      title: 'Same grid, a bad map',
      text: 'These two long arrows describe <b>exactly the same points</b>: every point is still a whole number of steps along each. But rounding with them goes wrong, because their tile is a long thin sliver. The answer lands far from the true nearest point. Publishing a bad map is safe: turning it back into a good one is the hard part.',
      params: { scene: 'lattice', basis: 'bad' },
      check: {
        q: 'The long arrows describe exactly the same grid of points. Why does rounding with them miss the nearest point?',
        options: ['They describe a different lattice', 'Long, skewed arrows make rounding jump far away', 'The target is not on the grid'],
        answer: 1,
        setup: { scene: 'lattice', basis: 'bad' },
        explain: 'Rounding picks the point whose tile contains the target. With long, nearly parallel arrows the tile is a long sliver, so the chosen point can be many steps away. In 2 dimensions you could just check nearby points; in the 768 dimensions of real keys there are far too many to check.',
      },
      enter: (s) => s.freeTarget(),
      duration: 16,
    },
    {
      title: 'Learning with errors',
      text: 'Alice picks a secret list <b>s</b> of 4 numbers. Her public key is 8 equations: rows of random numbers <b>A</b>, and <b>b = A·s + e</b>, all on a clock of 97. Without the noise <b>e</b>, Eve could find s with school algebra in an instant. Here the noise is zero: watch her succeed.',
      formula: 'b = A·s + e   (mod 97)',
      params: { scene: 'lwe', noise: 0, eve: true, speed: 1.6 },
      enter: (s) => s.restart(),
      duration: 15,
    },
    {
      title: 'A little noise changes everything',
      text: 'Now each equation is off by a small random amount (the faint e column, which nobody keeps). Eve’s algebra still gives an answer, but it is wrong, and it fails the other equations. No fast method is known, even for a quantum computer: finding s turns into finding the nearest point in a huge lattice. This problem was found by Oded Regev in 2005.',
      params: { scene: 'lwe', noise: 2, eve: true, speed: 1.6 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Hiding a bit in the noise',
      text: 'To send a bit, Bob adds up a random handful of the public rows, and adds 48, half way round the clock, for a 1. Alice subtracts her secret: everything cancels except the small noise. A point <b>near the top</b> means 0, <b>near the bottom</b> means 1. Bob sends “HI”, 16 bits.',
      formula: 'v = b′ − a′·s = (sum of noise) + bit × 48',
      params: { scene: 'lwe', noise: 2, eve: false, speed: 2.4 },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Too much noise',
      text: 'More noise makes Eve’s search harder, but the noise from all the added rows piles up. Past a quarter of the way round, a 0 looks like a 1 and the letters come out wrong. Real schemes pick the noise so this happens less than once in 2¹³⁸ messages.',
      check: {
        q: 'Alice turns the noise up from ±2 to ±20. What happens?',
        options: ['Nothing changes', 'Eve’s job gets harder but some bits arrive flipped', 'Messages get longer'],
        answer: 1,
        setup: { scene: 'lwe', noise: 2, eve: false },
        explain: 'Bigger noise hides the secret better, but Alice reads each bit from which half of the clock the noise sum lands in. When the sum of many noisy rows reaches a quarter of the way round, the bit flips. Designers balance the two.',
      },
      params: { scene: 'lwe', noise: 18, eve: false, speed: 2.4 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Already in your browser',
      text: 'In August 2024 NIST published <b>ML-KEM</b> (FIPS 203), built on this idea with secrets of 768 numbers on a clock of 3,329. Chrome, Firefox, Signal and iMessage already mix it with the old padlock, so a connection stays safe if either one holds. New signature schemes (ML-DSA, and SLH-DSA built only from hashing) were standardised at the same time.',
      params: { scene: 'threat', quantum: true },
      duration: 17,
    },
    {
      title: 'Your turn',
      text: 'Drag the target in the lattice with each map. In learning with errors, find the biggest noise that still delivers “HI” intact, and switch Eve on at zero noise and above.',
      params: { scene: 'lwe', noise: 4, eve: true, speed: 1.5 },
      enter: (s) => s.restart(),
      duration: 20,
    },
  ],
  create(api) {
    const { ctx, params } = api;
    let seed = 7, K = null, bit = 0, phase = 'pick', pt = 0, sent = [], trail = [], eveRes = null;
    let qk = params.quantum ? 1 : 0, clock = 0, held = null, samples = [], sampleT = 0, lastHit = null;

    function makeKeys() {
      const r = seeded(seed);
      const s = Array.from({ length: NS }, () => 1 + Math.floor(r() * (Q - 1)));
      const A = Array.from({ length: M }, () => Array.from({ length: NS }, () => Math.floor(r() * Q)));
      const u = Array.from({ length: M }, () => r() * 2 - 1);
      K = { s, A, u };
      applyNoise();
    }
    function applyNoise() {
      const eta = Math.round(params.noise);
      K.eta = eta;
      K.e = K.u.map((v) => clamp(Math.round(v * (eta + 0.49)), -eta, eta));
      K.b = K.A.map((row, i) => md(dot(row, K.s) + K.e[i]));
      eveRes = solveMod(K.A, K.b);
      if (eveRes) {
        eveRes.ok = eveRes.s.every((v, j) => v === K.s[j]);
        eveRes.fails = K.A.reduce((n, row, i) => n + (eveRes.piv.includes(i) ? 0 : md(K.b[i] - dot(row, eveRes.s)) !== 0 ? 1 : 0), 0);
      }
    }
    function encrypt(b) {
      let rows = [];
      while (!rows.length) rows = Array.from({ length: M }, (_, i) => i).filter(() => Math.random() < 0.5);
      const a = Array.from({ length: NS }, (_, j) => md(rows.reduce((acc, i) => acc + K.A[i][j], 0)));
      const bb = md(rows.reduce((acc, i) => acc + K.b[i], 0) + b * HALF);
      const v = md(bb - dot(a, K.s));
      const noise = rows.reduce((acc, i) => acc + K.e[i], 0);
      const out = v > Q / 4 && v < (3 * Q) / 4 ? 1 : 0;
      return { rows, a, bb, v, noise, bit: b, out };
    }
    function restart() {
      if (!K) makeKeys();
      bit = 0;
      phase = 'pick';
      pt = 0;
      sent = [encrypt(BITS[0])];
      trail = [];
    }
    makeKeys();
    restart();

    // wide screens: the column right of the story card; tablets: the strip above it
    const area = () => {
      const { w, h } = api;
      if (w < 700) {
        // portrait phones put the story card under the stage, so the whole canvas is free
        const below = w <= 600 && h > w * 0.9;
        return { x: 12, y: 34, w: w - 24, h: below ? h - 44 : Math.max(200, h - 34 - 250), phone: true };
      }
      if (w >= 1000) return { x: 510, y: 92, w: w - 540, h: h - 92 - 24 };
      return { x: 30, y: 92, w: w - 60, h: Math.max(260, h - 92 - 320) };
    };

    // ---------------------------------------------------------------- lattice helpers
    function lat() {
      const A = area();
      const u = Math.min(A.w, A.h) / (A.phone ? 6 : 7.5);
      return { A, u, ox: A.x + A.w / 2, oy: A.y + A.h / 2 };
    }
    function targetUnits(L) {
      if (held) return held;
      const ax = L.A.w / (2 * L.u) - 0.5, ay = L.A.h / (2 * L.u) - 0.5;
      return [ax * (0.75 * Math.sin(clock * 0.23) + 0.2 * Math.sin(clock * 0.61 + 1)), ay * (0.7 * Math.sin(clock * 0.17 + 2) + 0.22 * Math.cos(clock * 0.47))];
    }
    function roundWith(B, t) {
      const c = toCoords(B, t[0], t[1]).map(Math.round);
      return { c, p: comb(c[0], c[1], B) };
    }
    function nearest(t) {
      const c0 = toCoords(GOOD, t[0], t[1]).map(Math.round);
      let best = null;
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          const p = comb(c0[0] + i, c0[1] + j, GOOD);
          const d = Math.hypot(p[0] - t[0], p[1] - t[1]);
          if (!best || d < best.d) best = { p, d };
        }
      return best;
    }

    return {
      restart,
      newKeys() {
        seed = (seed * 31 + 17) % 100003;
        makeKeys();
        restart();
      },
      freeTarget() {
        held = null;
        samples = [];
      },
      onParam(k) {
        if (k === 'noise' && K && Math.round(params.noise) !== K.eta) {
          applyNoise();
          restart();
        }
        if (k === 'basis') samples = [];
      },
      pointerDown(p) {
        if (params.scene !== 'lattice') return;
        const L = lat();
        if (p.x < L.A.x || p.x > L.A.x + L.A.w || p.y < L.A.y || p.y > L.A.y + L.A.h) return;
        held = [(p.x - L.ox) / L.u, (p.y - L.oy) / L.u];
      },
      pointerMove(p) {
        if (params.scene !== 'lattice' || !p.down || !held) return;
        const L = lat();
        held = [clamp((p.x - L.ox) / L.u, -L.A.w / 2 / L.u, L.A.w / 2 / L.u), clamp((p.y - L.oy) / L.u, -L.A.h / 2 / L.u, L.A.h / 2 / L.u)];
      },
      update(dt) {
        const s = params.speed;
        qk += ((params.quantum ? 1 : 0) - qk) * Math.min(1, dt * 2.2);
        clock += dt * s;
        if (params.scene === 'lattice') {
          sampleT += dt * s;
          if (sampleT > 0.12) {
            sampleT = 0;
            const L = lat();
            const t = targetUnits(L);
            const r = roundWith(params.basis === 'bad' ? BAD : GOOD, t);
            const nb = nearest(t);
            lastHit = Math.hypot(r.p[0] - nb.p[0], r.p[1] - nb.p[1]) < 1e-6;
            samples.push(lastHit);
            if (samples.length > 250) samples.shift();
          }
        }
        if (params.scene !== 'lwe') return;
        if (phase === 'hold') {
          pt += dt * s;
          if (pt > 2.5) restart();
          return;
        }
        pt += (dt * s) / PH[phase];
        if (pt < 1) return;
        pt = 0;
        if (phase === 'pick') phase = 'sum';
        else if (phase === 'sum') phase = 'dec';
        else if (phase === 'dec') {
          phase = 'show';
          trail.push(sent[bit]);
          if (trail.length > 16) trail.shift();
        } else {
          bit++;
          if (bit >= BITS.length) {
            phase = 'hold';
            bit = BITS.length - 1;
          } else {
            sent.push(encrypt(BITS[bit]));
            phase = 'pick';
          }
        }
      },
      draw() {
        const { w, h } = api;
        backdrop(ctx, w, h, { grid: false });
        if (params.scene === 'threat') this.drawThreat();
        else if (params.scene === 'lattice') this.drawLattice();
        else this.drawLWE();
      },
      drawThreat() {
        const A = area();
        const ph = A.phone;
        const rows = SCHEMES.length;
        const head = 40;
        const rowH = clamp((A.h - head - 30) / rows, 34, 72);
        const labelW = ph ? 112 : 160;
        const barX = A.x + labelW, barW = A.w - labelW - (ph ? 64 : 96);
        const X = (bits) => barX + (bits / 256) * barW;
        text(ctx, ph ? 'Bits of security' : 'Bits of security: each extra bit doubles the work', A.x, A.y + 6, { size: ph ? 11 : 14, weight: 700, color: C.ink });
        text(ctx, qk > 0.5 ? 'with a large quantum computer' : 'with today’s computers', A.x, A.y + 26, { size: ph ? 11 : 12, color: qk > 0.5 ? C.red : C.teal, weight: 600 });
        // reference line at 64 bits
        const y0 = A.y + head, y1 = y0 + rows * rowH;
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(X(64), y0 - 4);
        ctx.lineTo(X(64), y1);
        ctx.stroke();
        ctx.setLineDash([]);
        text(ctx, ph ? '2⁶⁴: doable' : '2⁶⁴: within reach of huge efforts', X(64), y1 + 12, { size: 10, align: 'center', color: C.dim });
        SCHEMES.forEach((sc, i) => {
          const yc = y0 + (i + 0.5) * rowH;
          const pq = i === SCHEMES.length - 1;
          text(ctx, sc.name, A.x, yc - (ph ? 7 : 8), { size: ph ? 11 : 14, weight: 700, color: pq ? C.teal : C.ink });
          text(ctx, sc.kind, A.x, yc + (ph ? 8 : 10), { size: ph ? 9 : 11, color: C.dim });
          const bh = Math.min(22, rowH * 0.45);
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          roundRect(ctx, barX, yc - bh / 2, barW, bh, 5);
          ctx.fill();
          const v = lerp(sc.now, sc.q, qk);
          // ghost of today's bar
          if (qk > 0.02) {
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.setLineDash([3, 3]);
            roundRect(ctx, barX, yc - bh / 2, X(sc.now) - barX, bh, 5);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          const broken = sc.q === 0;
          const col = pq ? C.teal : broken ? (qk > 0.5 ? C.red : C.cyan) : qk > 0.5 ? C.amber : C.cyan;
          const bw = X(v) - barX;
          if (bw > 1) {
            ctx.fillStyle = rgba(col, 0.75);
            roundRect(ctx, barX, yc - bh / 2, bw, bh, 5);
            ctx.fill();
          }
          const lab = broken && qk > 0.5 ? 'broken' : `${pq ? '≈ ' : ''}${Math.round(v)} bits`;
          text(ctx, lab, X(Math.max(v, 0)) + 8, yc - (qk > 0.5 && !ph ? 6 : 0), { size: ph ? 11 : 13, weight: 700, color: broken && qk > 0.5 ? C.red : C.ink, mono: true });
          if (qk > 0.5 && !ph) text(ctx, sc.note, X(Math.max(v, 0)) + 8, yc + 10, { size: 10, color: C.dim });
        });
      },
      drawLattice() {
        const L = lat();
        const { A, u, ox, oy } = L;
        const B = params.basis === 'bad' ? BAD : GOOD;
        const col = params.basis === 'bad' ? C.red : C.teal;
        const S = (p) => [ox + p[0] * u, oy + p[1] * u];
        ctx.save();
        ctx.beginPath();
        ctx.rect(A.x, A.y, A.w, A.h);
        ctx.clip();
        ctx.fillStyle = 'rgba(8,11,24,0.6)';
        ctx.fillRect(A.x, A.y, A.w, A.h);
        const t = targetUnits(L);
        const r = roundWith(B, t);
        const nb = nearest(t);
        // the tile of targets that round to r.p
        const cell = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([a, b]) => S(comb(r.c[0] + a, r.c[1] + b, B)));
        ctx.fillStyle = rgba(col, 0.13);
        ctx.strokeStyle = rgba(col, 0.6);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        cell.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // lattice points
        const R = Math.ceil(Math.max(A.w, A.h) / u) + 2;
        ctx.fillStyle = 'rgba(200,212,245,0.55)';
        ctx.beginPath();
        for (let i = -R; i <= R; i++)
          for (let j = -R; j <= R; j++) {
            const [x, y] = S(comb(i, j, GOOD));
            if (x < A.x - 4 || x > A.x + A.w + 4 || y < A.y - 4 || y > A.y + A.h + 4) continue;
            ctx.moveTo(x + 3, y);
            ctx.arc(x, y, 3, 0, TAU);
          }
        ctx.fill();
        // basis arrows from the origin
        const [o1, o2] = [S(B[0]), S(B[1])];
        arrow(ctx, ox, oy, o1[0], o1[1], col, 2.5, 11);
        arrow(ctx, ox, oy, o2[0], o2[1], rgba(col, 0.75), 2.5, 11);
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(ox, oy, 4, 0, TAU);
        ctx.fill();
        // answers
        const [tx, ty] = S(t), [rx, ry] = S(r.p), [nx, ny] = S(nb.p);
        const hit = Math.hypot(r.p[0] - nb.p[0], r.p[1] - nb.p[1]) < 1e-6;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = rgba(C.teal, 0.8);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = C.teal;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, ny, 9, 0, TAU);
        ctx.stroke();
        if (!hit) {
          ctx.strokeStyle = rgba(C.pink, 0.9);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(rx, ry);
          ctx.stroke();
        }
        ctx.fillStyle = hit ? C.teal : C.pink;
        ctx.beginPath();
        ctx.arc(rx, ry, 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = C.amber;
        ctx.beginPath();
        ctx.arc(tx, ty, 7, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#1a1205';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(A.x, A.y, A.w, A.h);
        const ph = A.phone;
        tag(ctx, params.basis === 'bad' ? 'public map: long, skewed arrows' : 'Alice’s private map: short arrows', A.x + 8, A.y + 16, col);
        const dRound = Math.hypot(r.p[0] - t[0], r.p[1] - t[1]);
        tag(ctx, hit ? 'rounding finds the nearest point ✓' : `rounding misses: ${dRound.toFixed(1)} vs ${nb.d.toFixed(1)} steps away`, A.x + 8, A.y + A.h - 16, hit ? C.teal : C.pink, { size: ph ? 10 : 11 });
        if (!held && !ph) text(ctx, 'drag the amber target', A.x + A.w - 10, A.y + 16, { size: 11, align: 'right', color: C.dim });
      },
      drawLWE() {
        const A = area();
        const ph = A.phone;
        // wide: table left, clock right · narrow column: table above clock · phone: small table beside clock
        const stacked = !ph && A.w < 600;
        const cols = ph ? NS + 1 : NS + 3; // (row number), a1…a4, b, (e)
        const tableW = stacked ? A.w : ph ? Math.min(A.w * 0.5, 190) : Math.min(A.w * 0.54, 430);
        const cw = Math.min(54, (tableW - 10) / cols);
        const rowH = ph ? clamp((A.h * 0.5) / (M + 1.4), 15, 22) : clamp((A.h * (stacked ? 0.5 : 0.62)) / (M + 1.4), 15, 28);
        const fs = rowH < 19 ? 10 : 12;
        const tx = A.x, ty = A.y + 12;
        const cur = sent[bit];
        const showRows = cur && (phase === 'pick' || phase === 'sum');
        // header
        const colX = (j) => tx + (j - (ph ? 1 : 0) + 0.5) * cw + (j >= NS + 2 ? 6 : 0);
        text(ctx, 'public key', tx, ty - 4, { size: 11, color: C.teal, weight: 700 });
        ['a₁', 'a₂', 'a₃', 'a₄'].forEach((s, j) => text(ctx, s, colX(j + 1), ty + rowH * 0.5, { size: fs, align: 'center', color: C.dim, mono: true }));
        text(ctx, 'b', colX(NS + 1), ty + rowH * 0.5, { size: fs, align: 'center', color: C.teal, mono: true, weight: 700 });
        if (!ph) text(ctx, 'e', colX(NS + 2), ty + rowH * 0.5, { size: fs, align: 'center', color: 'rgba(233,237,247,0.35)', mono: true });
        for (let i = 0; i < M; i++) {
          const y = ty + rowH * (i + 1.5);
          const on = showRows && cur.rows.includes(i);
          const pivot = params.eve && eveRes && eveRes.piv.includes(i);
          if (on || pivot) {
            ctx.fillStyle = on ? rgba(C.amber, 0.16) : rgba(C.red, 0.1);
            roundRect(ctx, tx, y - rowH / 2 + 1, cw * (ph ? NS + 1 : NS + 2), rowH - 2, 5);
            ctx.fill();
          }
          if (!ph) text(ctx, String(i + 1), colX(0), y, { size: fs - 1, align: 'center', color: 'rgba(233,237,247,0.35)', mono: true });
          K.A[i].forEach((v, j) => text(ctx, String(v), colX(j + 1), y, { size: fs, align: 'center', mono: true, color: on ? C.ink : 'rgba(233,237,247,0.8)' }));
          text(ctx, String(K.b[i]), colX(NS + 1), y, { size: fs, align: 'center', mono: true, weight: 700, color: C.teal });
          const e = K.e[i];
          if (!ph) text(ctx, e > 0 ? `+${e}` : String(e), colX(NS + 2), y, { size: fs - 1, align: 'center', mono: true, color: 'rgba(233,237,247,0.32)' });
        }
        let yy = ty + rowH * (M + 1.4) + 4 + (ph ? 18 : 0);
        text(ctx, `Alice’s secret s = [${K.s.join(', ')}]`, tx, yy, { size: fs, color: C.pink, mono: true, weight: 700 });
        yy += rowH + 2;
        if (params.eve && eveRes) {
          const msg = eveRes.ok ? `Eve’s algebra: s = [${eveRes.s.join(', ')}] ✓ found it` : `Eve’s algebra: s = [${eveRes.s.join(', ')}] ✗`;
          text(ctx, msg, tx, yy, { size: fs, color: eveRes.ok ? C.red : C.dim, mono: true, weight: 700 });
          yy += rowH;
          if (!eveRes.ok) {
            text(ctx, `it fails ${eveRes.fails} of the other ${M - NS} equations`, tx, yy, { size: fs - 1, color: C.dim });
            yy += rowH;
          }
        }
        // computation line
        if (cur && phase !== 'hold') {
          let line = '';
          if (phase === 'pick') line = `Bob adds rows ${cur.rows.map((i) => i + 1).join(', ')}${cur.bit ? ' and 48 (a 1)' : ' (a 0)'}`;
          else if (phase === 'sum') line = `sends a′ = [${cur.a.join(', ')}], b′ = ${cur.bb}`;
          else line = `Alice: b′ − a′·s = ${cur.v}  (noise ${cur.noise >= 0 ? '+' : ''}${cur.noise})`;
          text(ctx, line, tx, yy + 4, { size: fs, color: phase === 'dec' || phase === 'show' ? C.pink : C.amber, mono: true });
        }
        yy += rowH + 6;
        // bit strip
        const bs = Math.min(stacked || ph ? (A.w - 44) / 16.5 : (tableW - 60) / 16, 20);
        text(ctx, 'sent', tx, yy + bs / 2, { size: 10, color: C.dim });
        text(ctx, 'read', tx, yy + bs * 1.5 + 3, { size: 10, color: C.dim });
        const done = phase === 'hold' ? BITS.length : bit + (phase === 'show' ? 1 : 0);
        for (let i = 0; i < BITS.length; i++) {
          const x = tx + 34 + i * bs + Math.floor(i / 8) * 4;
          ctx.fillStyle = i === bit && phase !== 'hold' ? rgba(C.amber, 0.25) : 'rgba(255,255,255,0.05)';
          ctx.fillRect(x, yy, bs - 2, bs - 2);
          text(ctx, String(BITS[i]), x + (bs - 2) / 2, yy + bs / 2 - 1, { size: bs < 14 ? 9 : 11, align: 'center', mono: true, color: C.ink, shadow: false });
          if (i < done) {
            const s2 = sent[i];
            ctx.fillStyle = s2.out === s2.bit ? rgba(C.teal, 0.25) : rgba(C.red, 0.45);
            ctx.fillRect(x, yy + bs + 3, bs - 2, bs - 2);
            text(ctx, String(s2.out), x + (bs - 2) / 2, yy + bs * 1.5 + 2, { size: bs < 14 ? 9 : 11, align: 'center', mono: true, color: s2.out === s2.bit ? C.ink : C.red, shadow: false, weight: 700 });
          }
        }
        const letters = [];
        for (let k = 0; k + 8 <= done; k += 8) letters.push(String.fromCharCode(parseInt(sent.slice(k, k + 8).map((s2) => s2.out).join(''), 2)));
        const ok = letters.join('') === MESSAGE.slice(0, letters.length);
        const shown = letters.map((ch) => (ch >= ' ' && ch <= '~' ? ch : '�')).join('');
        const readX = stacked || ph ? tx : tx + 34 + 16 * bs + 18, readY = stacked || ph ? yy + bs * 2 + 16 : yy + bs;
        text(ctx, `Alice reads: ${shown || '…'}`, readX, readY, { size: ph ? 12 : 15, weight: 700, color: ok ? C.teal : C.red, mono: true });
        // the clock
        let cx, cy, R;
        if (ph) {
          R = Math.min((A.w - tableW) / 2 - 18, rowH * (M + 1.4) * 0.5 - 4, 110);
          cx = A.x + tableW + (A.w - tableW) / 2;
          cy = ty + rowH * (M + 1.4) * 0.5;
        } else if (stacked) {
          const top = yy + bs * 2 + 36;
          R = Math.min(A.w / 2 - 50, (A.y + A.h - top) / 2 - 14, 120);
          cx = A.x + A.w / 2;
          cy = top + R + 12;
        } else {
          R = Math.min((A.w - tableW) / 2 - 40, A.h / 2 - 30, 160);
          cx = A.x + tableW + (A.w - tableW) / 2;
          cy = A.y + A.h / 2;
        }
        if (R < 30) return;
        const ang = (v) => -Math.PI / 2 + (v / Q) * TAU;
        // zones: 0 near the top, 1 near the bottom
        ctx.lineWidth = 10;
        ctx.strokeStyle = rgba(C.teal, 0.28);
        ctx.beginPath();
        ctx.arc(cx, cy, R, ang(-Q / 4), ang(Q / 4));
        ctx.stroke();
        ctx.strokeStyle = rgba(C.amber, 0.28);
        ctx.beginPath();
        ctx.arc(cx, cy, R, ang(Q / 4), ang((3 * Q) / 4));
        ctx.stroke();
        for (let v = 0; v < Q; v++) {
          const a = ang(v);
          ctx.fillStyle = v % 10 === 0 ? 'rgba(233,237,247,0.6)' : 'rgba(233,237,247,0.2)';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, v % 10 === 0 ? 2 : 1.2, 0, TAU);
          ctx.fill();
        }
        text(ctx, 'reads as 0', cx, cy - R - 18, { size: 12, align: 'center', color: C.teal, weight: 700 });
        text(ctx, 'reads as 1', cx, cy + R + 18, { size: 12, align: 'center', color: C.amber, weight: 700 });
        text(ctx, '0', cx, cy - R + 16, { size: 10, align: 'center', color: C.dim, mono: true });
        text(ctx, '48', cx, cy + R - 16, { size: 10, align: 'center', color: C.dim, mono: true });
        text(ctx, `mod ${Q}`, cx, cy, { size: 12, align: 'center', color: C.dim });
        // recent decryptions
        for (const s2 of trail) {
          const a = ang(s2.v);
          ctx.fillStyle = rgba(s2.bit ? C.amber : C.teal, 0.55);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16), 4, 0, TAU);
          ctx.fill();
          if (s2.out !== s2.bit) {
            ctx.strokeStyle = C.red;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
        if (cur && (phase === 'dec' || phase === 'show')) {
          const k = phase === 'dec' ? easeInOut(clamp(pt, 0, 1)) : 1;
          const a = ang(cur.v);
          const px = cx + Math.cos(a) * (R - 16) * k, py = cy + Math.sin(a) * (R - 16) * k;
          ctx.strokeStyle = rgba(C.pink, 0.7);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.fillStyle = C.white;
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, TAU);
          ctx.fill();
          if (phase === 'show') {
            const right = cur.out === cur.bit;
            tag(ctx, right ? `bit ${cur.out} ✓` : `read ${cur.out}, sent ${cur.bit} ✗`, cx, cy + 22, right ? C.teal : C.red, { align: 'center' });
          }
        }
      },
      stats() {
        if (params.scene === 'threat') {
          return [
            { label: 'Shown', value: qk > 0.5 ? 'with a quantum computer' : 'today', color: qk > 0.5 ? C.red : C.teal },
            { label: 'Real ML-KEM-768 secret', value: '768 numbers mod 3,329' },
          ];
        }
        if (params.scene === 'lattice') {
          const n = samples.length, hits = samples.filter(Boolean).length;
          return [
            { label: 'Map', value: params.basis === 'bad' ? 'long, skewed' : 'short, square', color: params.basis === 'bad' ? C.red : C.teal },
            { label: 'Rounding right (recent)', value: n ? `${Math.round((100 * hits) / n)} %` : '—', color: C.amber },
            { label: 'Dimensions here / real keys', value: '2 / 768' },
          ];
        }
        const done = phase === 'hold' ? BITS.length : bit + (phase === 'show' ? 1 : 0);
        const errs = sent.slice(0, done).filter((s2) => s2.out !== s2.bit).length;
        return [
          { label: 'Clock size q', value: String(Q) },
          { label: 'Noise per row', value: `± ${K.eta}` },
          { label: 'Bits read wrong', value: `${errs} of ${done}`, color: errs ? C.red : C.teal },
          { label: 'Eve’s algebra', value: !params.eve || !eveRes ? '—' : eveRes.ok ? 'finds s' : 'fails', color: eveRes?.ok && params.eve ? C.red : undefined },
        ];
      },
    };
  },
};

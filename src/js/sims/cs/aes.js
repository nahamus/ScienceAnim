import { C, CMAPS, clamp, rgba, text, tag, backdrop, roundRect, easeInOut, seeded } from '../../core/util.js';

// AES-128, computed for real (checked against the FIPS 197 test vector), in three scenes.
// round:     one 16-byte block as a 4×4 grid (bytes fill it column by column, as in the standard)
//            going through AddRoundKey, then 10 rounds of SubBytes, ShiftRows, MixColumns (not in
//            the last round) and AddRoundKey; then the same steps undone in reverse to decrypt.
// avalanche: two inputs that differ in one bit of the message or of the key; the 128 bits of the
//            state after each round, with the bits that differ between the two lit up.
// modes:     a 128×96 picture, one byte per pixel, encrypted in ECB mode (each 16-byte block on
//            its own) and in counter mode (AES of nonce‖counter XORed into the data).

const rotl8 = (x, s) => ((x << s) | (x >>> (8 - s))) & 0xff;
const xtime = (a) => ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
const SBOX = new Uint8Array(256);
{
  // walk the multiplicative group of GF(2⁸): p runs over powers of 3, q over powers of 3⁻¹
  let p = 1, q = 1;
  do {
    p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0);
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    SBOX[p] = q ^ rotl8(q, 1) ^ rotl8(q, 2) ^ rotl8(q, 3) ^ rotl8(q, 4) ^ 0x63;
  } while (p !== 1);
  SBOX[0] = 0x63;
}
const subBytes = (s) => s.map((b) => SBOX[b]);
// state index i = row + 4·column; row r moves r places left
const shiftRows = (s) => s.map((_, i) => s[(i & 3) + 4 * (((i >> 2) + (i & 3)) & 3)]);
function mixColumns(s) {
  const o = s.slice();
  for (let c = 0; c < 4; c++) {
    const a0 = s[4 * c], a1 = s[4 * c + 1], a2 = s[4 * c + 2], a3 = s[4 * c + 3];
    o[4 * c] = xtime(a0) ^ xtime(a1) ^ a1 ^ a2 ^ a3;
    o[4 * c + 1] = a0 ^ xtime(a1) ^ xtime(a2) ^ a2 ^ a3;
    o[4 * c + 2] = a0 ^ a1 ^ xtime(a2) ^ xtime(a3) ^ a3;
    o[4 * c + 3] = xtime(a0) ^ a0 ^ a1 ^ a2 ^ xtime(a3);
  }
  return o;
}
const addKey = (s, k) => s.map((b, i) => b ^ k[i]);
function expandKey(key) {
  const w = key.slice();
  let rcon = 1;
  for (let i = 16; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) {
      t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
      rcon = xtime(rcon);
    }
    for (let j = 0; j < 4; j++) w.push(w[i - 16 + j] ^ t[j]);
  }
  return Array.from({ length: 11 }, (_, r) => w.slice(16 * r, 16 * r + 16));
}
/** Every step of one encryption, with the state before and after it. */
function trace(pt, key) {
  const rk = expandKey(key);
  const steps = [];
  let s = pt.slice();
  const push = (type, round, f) => {
    const before = s;
    s = f(s);
    steps.push({ type, round, before, after: s });
  };
  push('add', 0, (x) => addKey(x, rk[0]));
  for (let r = 1; r <= 10; r++) {
    push('sub', r, subBytes);
    push('shift', r, shiftRows);
    if (r < 10) push('mix', r, mixColumns);
    push('add', r, (x) => addKey(x, rk[r]));
  }
  return { steps, rk, out: s };
}
function encryptBlock(pt, rk) {
  let s = addKey(pt, rk[0]);
  for (let r = 1; r <= 10; r++) {
    s = shiftRows(subBytes(s));
    if (r < 10) s = mixColumns(s);
    s = addKey(s, rk[r]);
  }
  return s;
}
/** The state after the initial key and after each of the 10 rounds. */
const roundStates = (pt, key) => trace(pt, key).steps.filter((st) => st.type === 'add').map((st) => st.after);

const bytes = (str) => [...str].map((ch) => ch.charCodeAt(0));
const hex = (b) => b.toString(16).padStart(2, '0');
const letters = (s) => s.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·')).join('');
const popcount = (x) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};
const diffBits = (a, b) => a.reduce((n, v, i) => n + popcount(v ^ b[i]), 0);

const MSG = 'MEET ME AT NOON!';
const KEY = 'SECRET KEY 12345';
const PT = bytes(MSG), KT = bytes(KEY);
const TR = trace(PT, KT);
const BYTE_COL = Array.from({ length: 256 }, (_, b) => `hsl(${Math.round((b * 360) / 256)},52%,${33 + (b % 3) * 3}%)`);
const NAMES = { sub: 'Swap bytes', shift: 'Shift rows', mix: 'Mix columns', add: 'Add round key' };
const SHORT = { sub: 'Swap', shift: 'Shift', mix: 'Mix', add: 'Add key' };
const STEP = 1.8; // seconds per step at speed 1

// average avalanche over random one-bit flips of the message (fixed seed, so it is the same each visit)
const AVG = (() => {
  const r = seeded(2001), n = 200, sum = new Array(11).fill(0);
  const base = roundStates(PT, KT);
  for (let t = 0; t < n; t++) {
    const p = PT.slice();
    p[Math.floor(r() * 16)] ^= 1 << Math.floor(r() * 8);
    roundStates(p, KT).forEach((s, j) => (sum[j] += diffBits(s, base[j])));
  }
  return sum.map((v) => v / n);
})();

// the picture: a padlock, one byte per pixel
const IW = 128, IH = 96;
const PIC = (() => {
  const px = new Uint8Array(IW * IH);
  for (let y = 0; y < IH; y++)
    for (let x = 0; x < IW; x++) {
      let v = 0;
      const dx = x - 64 + 0.5, dy = y - 44 + 0.5, rr = Math.hypot(dx, dy);
      if (y < 46 && rr >= 14 && rr <= 23) v = 2;
      const inBody = x >= 32 && x < 96 && y >= 42 && y < 88;
      const cx = clamp(x + 0.5, 39, 89), cy = clamp(y + 0.5, 49, 81);
      if (inBody && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= 7) v = 1;
      if (Math.hypot(x - 63.5, y - 60.5) <= 5.5 || (x >= 61 && x < 67 && y >= 60 && y < 76)) v = 3;
      px[y * IW + x] = v;
    }
  return px;
})();
const PIC_BYTES = [0x10, 0xc8, 0x90, 0x30];
const PIC_COL = ['#17223f', '#ffb547', '#aab4c8', '#3a2410'];

function fitGrid(n, A, aspect, labelH, gap, top) {
  let best = null;
  for (let cols = n; cols >= 1; cols--) {
    const rows = Math.ceil(n / cols);
    const pw = Math.min((A.w - (cols - 1) * gap) / cols, ((A.h - top - rows * labelH - (rows - 1) * gap) / rows) * aspect);
    if (!best || pw > best.pw) best = { cols, rows, pw, ph: pw / aspect };
  }
  return best;
}

export default {
  id: 'aes',
  title: 'Shared-Key Encryption (AES)',
  category: 'cs',
  tagline: 'Ten rounds of swapping, shifting, mixing and adding a key turn a message into noise, and back.',
  ages: ['14-16', '16+'],
  topics: ['Cryptography'],
  keywords: ['AES', 'Advanced Encryption Standard', 'Rijndael', 'symmetric encryption', 'shared key', 'block cipher', 'S-box', 'SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey', 'XOR', 'avalanche effect', 'ECB', 'counter mode', 'CTR', 'GCM', 'FIPS 197'],
  blurb:
    'Almost everything encrypted today, web pages, Wi-Fi, phone storage, is scrambled with <b>AES</b>, the Advanced Encryption Standard. Both sides share one secret key, and the same key unlocks it. AES works on 16 bytes at a time, arranged as a 4×4 grid, and repeats four simple steps for 10 rounds: <b>swap</b> each byte using a fixed table, <b>shift</b> the rows, <b>mix</b> the columns, and <b>add</b> a piece of the key. Here a real AES-128 encrypts a message, shows how one changed bit spreads to half the output, and why the way you chain blocks together matters.',
  ideas: [
    'A <b>shared-key</b> (symmetric) cipher uses the same key to lock and unlock.',
    'AES scrambles <b>16 bytes</b> at a time in <b>10 rounds</b> (12 or 14 for longer keys).',
    'The <b>S-box</b> swap is non-linear; shifting and mixing spread each byte to all the others.',
    '<b>XOR</b> with the round key is the only step that uses the secret, and XOR undoes itself.',
    'The <b>avalanche effect</b>: one changed bit changes about half of the output bits.',
    'Encrypting blocks separately (<b>ECB</b>) leaks patterns; <b>counter mode</b> does not.',
  ],
  hint: 'Watch one block go through 10 rounds; then flip a bit and see the avalanche',
  renderScale: 1,
  thumbChapter: 7,
  thumbFrames: 300,
  params: [
    {
      key: 'scene', label: 'Show', type: 'select', value: 'round', instant: true,
      options: [{ value: 'round', label: 'One block, step by step' }, { value: 'avalanche', label: 'The avalanche' }, { value: 'modes', label: 'Encrypting a picture' }],
    },
    { key: 'flip', label: 'Flip one bit of the', type: 'select', value: 'msg', options: [{ value: 'msg', label: 'Message' }, { value: 'key', label: 'Key' }] },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.3, max: 5, step: 0.05, value: 1, unit: '×' },
    // story chapters can repeat one kind of step, round after round
    { key: 'only', type: 'select', value: 'all', hidden: true, options: [{ value: 'all', label: 'all' }, { value: 'sub', label: 'sub' }, { value: 'shift', label: 'shift' }, { value: 'mix', label: 'mix' }, { value: 'add', label: 'add' }] },
    { key: 'again', label: 'Run again', type: 'button', action: (s) => s.restart() },
    { key: 'bit', label: 'Flip another bit', type: 'button', action: (s) => s.randomFlip() },
    { key: 'newkey', label: 'New key for the picture', type: 'button', action: (s) => s.newPictureKey() },
  ],
  story: [
    {
      title: 'One key locks and unlocks',
      text: 'AES, the <b>Advanced Encryption Standard</b>, scrambles data 16 bytes at a time. The message “MEET ME AT NOON!” goes in as a 4×4 grid of bytes, each coloured by its value. Ten rounds of four simple steps, each mixed with the secret key, turn it into noise. Then the same key runs every step backwards and the message comes back.',
      params: { scene: 'round', only: 'all', speed: 4 },
      enter: (s) => s.restart(),
      duration: 22,
    },
    {
      title: 'Step 1: swap every byte',
      text: 'Each byte is replaced using a fixed table, the <b>S-box</b>: its first hex digit picks the row, its second the column. The table comes from division in a special 256-number arithmetic, then a further scramble, so no straight-line rule describes it. Without this step AES would be a set of linear equations that school algebra could solve.',
      params: { scene: 'round', only: 'sub', speed: 0.8 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Step 2: shift the rows',
      text: 'Row 0 stays put, row 1 slides one place left, row 2 two places and row 3 three, wrapping round. The four bytes that sat in one column now sit in four different columns.',
      params: { scene: 'round', only: 'shift', speed: 0.8 },
      enter: (s) => s.restart(),
      duration: 13,
    },
    {
      title: 'Step 3: mix the columns',
      text: 'Each column of four bytes is multiplied by a fixed grid of numbers, so <b>every new byte depends on all four old ones</b>. One changed byte changes its whole column. After the shift has spread a column across the grid, the next mix spreads it further: within two rounds, every byte depends on every input byte.',
      formula: 'new column = [2 3 1 1 · 1 2 3 1 · 1 1 2 3 · 3 1 1 2] × old column',
      params: { scene: 'round', only: 'mix', speed: 0.8 },
      check: {
        q: 'Why do the rows shift before the columns are mixed?',
        options: ['To keep the grid square', 'So each column then holds bytes from four different columns', 'To undo the byte swap'],
        answer: 1,
        setup: { scene: 'round', only: 'shift' },
        explain: 'Mixing only combines bytes inside one column. Without the shift, the four columns would be scrambled separately forever, like four small ciphers side by side. The shift moves bytes between columns, so the next mix combines bytes that started in different places.',
      },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Step 4: add the round key',
      text: 'Finally each byte is combined with a byte of key using <b>XOR</b>: a bit flips wherever the key bit is 1. This is the only step that uses the secret. The 16-byte key is stretched into 11 round keys, one for the start and one per round. XOR undoes itself, so decrypting peels every step off again in reverse.',
      formula: '1 0 1 1 ⊕ 0 1 1 0 = 1 1 0 1',
      params: { scene: 'round', only: 'add', speed: 0.8 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'The avalanche',
      text: 'Change one bit of the message, N becomes O, and encrypt both. Each block shows the 128 bits of the state after a round; <b>red</b> bits differ between the two. One bit becomes a column of changes after round 1, and about half of all the bits by round 2. Eve learns nothing from two ciphertexts that look unrelated.',
      params: { scene: 'avalanche', flip: 'msg', speed: 1 },
      check: {
        q: 'One bit of the message is flipped. After all 10 rounds, about how many of the 128 output bits are different?',
        options: ['Just 1', 'About 8', 'About 64, half of them', 'All 128'],
        answer: 2,
        setup: { scene: 'round', only: 'all' },
        explain: 'A good cipher makes each output bit flip with a 50 % chance, like a coin toss, so on average 64 of 128 change. If all 128 flipped, that would be a pattern too: Eve would just flip them back.',
      },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'One bit of the key',
      text: 'The same happens with the key: a key that is one bit off (SECRET becomes RECRET) gives an unrelated result, so being “close” to the key tells Eve nothing. She has to try keys one by one. With 2¹²⁸ keys, a billion billion tries a second would take about 5 trillion years on average. The best shortcut known, from 2011, only makes that about 4 times faster.',
      params: { scene: 'avalanche', flip: 'key', speed: 1 },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Encrypting a picture',
      text: 'AES only scrambles 16 bytes at a time, so longer data is cut into blocks. The obvious way, <b>ECB</b>, encrypts each block on its own with the same key. But identical blocks of plain background give identical ciphertext, so the padlock’s outline shows straight through the noise.',
      params: { scene: 'modes', speed: 1 },
      check: {
        q: 'This picture is encrypted with AES, 16 pixels per block, each block on its own (ECB). What will the result look like?',
        options: ['Pure noise', 'Noise, but the padlock’s outline still shows', 'The same picture with new colours'],
        answer: 1,
        setup: { scene: 'round', only: 'all' },
        explain: 'Each block becomes noise, but AES with one key always turns the same 16 bytes into the same output. Every all-background block comes out identical, every all-body block too, so the shapes survive.',
      },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Counter mode',
      text: 'Real systems never use ECB. <b>Counter mode</b> encrypts a running number (block 1, block 2, …) with the key and XORs the result into the data, so identical blocks come out different. AES-GCM, used by most HTTPS connections, works this way and adds a tag that detects tampering. The one rule: never reuse a counter with the same key.',
      formula: 'ciphertext block i = data block i ⊕ AES(key, nonce ‖ i)',
      params: { scene: 'modes', speed: 1 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Fast, but the key must be shared',
      text: 'AES was designed by Joan Daemen and Vincent Rijmen and won an open contest run by NIST in 2000. Since about 2010 most computer and phone chips have AES built in, encrypting gigabytes a second. The catch is that both sides need the same key. Public-key methods like RSA, elliptic curves or ML-KEM agree a fresh AES key, then AES does the heavy lifting.',
      params: { scene: 'round', only: 'all', speed: 4 },
      enter: (s) => s.restart(),
      duration: 18,
    },
    {
      title: 'Your turn',
      text: 'Flip other bits of the message or the key and see how fast the red spreads: is it always about half by round 2? Then give the picture a new key. Does the ECB outline ever go away?',
      params: { scene: 'avalanche', flip: 'msg', speed: 1 },
      enter: (s) => s.restart(),
      duration: 20,
    },
  ],
  create(api) {
    const { ctx, params } = api;
    const N = TR.steps.length;
    let idx = 0, p = 0, dir = 1, hold = 0;
    // avalanche
    let flip = { byte: 11, bit: 7 }, av = null, rev = 0, avHold = 0;
    // modes
    let keySeed = 1, layers = null, mrev = 0, distinct = null;
    let sboxLayer = null, sboxSize = 0;

    // ------------------------------------------------------------ round scene
    const firstOf = (type) => (type === 'all' ? 0 : TR.steps.findIndex((st) => st.type === type && st.round >= 1));
    function nextIdx() {
      const only = params.only;
      if (only === 'all') return idx + 1;
      for (let j = idx + 1; j < N; j++) if (TR.steps[j].type === only) return j;
      return firstOf(only);
    }

    // ------------------------------------------------------------ avalanche
    function computeAv() {
      const m = PT.slice(), k = KT.slice();
      (params.flip === 'key' ? k : m)[flip.byte] ^= 0x80 >> flip.bit;
      const a = roundStates(PT, KT), b = roundStates(m, k);
      av = { m, k, a, b, counts: a.map((s, j) => diffBits(s, b[j])) };
    }
    function defaultFlip() {
      // N→O in "NOON", S→R in "SECRET"
      flip = params.flip === 'key' ? { byte: 0, bit: 7 } : { byte: 11, bit: 7 };
    }

    // ------------------------------------------------------------ modes
    function buildModes() {
      const r = seeded(9173 + keySeed * 7919);
      const key = Array.from({ length: 16 }, () => Math.floor(r() * 256));
      const nonce = Array.from({ length: 8 }, () => Math.floor(r() * 256));
      const rk = expandKey(key);
      const plain = Array.from(PIC, (v) => PIC_BYTES[v]);
      const ecb = new Uint8Array(plain.length), ctr = new Uint8Array(plain.length);
      const seen = { p: new Set(), e: new Set(), c: new Set() };
      for (let i = 0; i < plain.length; i += 16) {
        const blk = plain.slice(i, i + 16);
        const e = encryptBlock(blk, rk);
        const n = i / 16;
        const ks = encryptBlock([...nonce, 0, 0, 0, 0, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], rk);
        for (let j = 0; j < 16; j++) {
          ecb[i + j] = e[j];
          ctr[i + j] = blk[j] ^ ks[j];
        }
        seen.p.add(blk.join());
        seen.e.add(e.join());
        seen.c.add(Array.from(ctr.subarray(i, i + 16)).join());
      }
      distinct = { p: seen.p.size, e: seen.e.size, c: seen.c.size, blocks: plain.length / 16 };
      const mk = (fill) => {
        const cv = document.createElement('canvas');
        cv.width = IW;
        cv.height = IH;
        const g = cv.getContext('2d');
        const img = g.createImageData(IW, IH);
        for (let i = 0; i < IW * IH; i++) {
          const [rr, gg, bb] = fill(i);
          img.data[i * 4] = rr;
          img.data[i * 4 + 1] = gg;
          img.data[i * 4 + 2] = bb;
          img.data[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        return cv;
      };
      const pal = PIC_COL.map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)));
      const lut = CMAPS.viridis;
      const cm = (arr) => (i) => [lut[arr[i] * 3], lut[arr[i] * 3 + 1], lut[arr[i] * 3 + 2]];
      layers = { plain: mk((i) => pal[PIC[i]]), ecb: mk(cm(ecb)), ctr: mk(cm(ctr)) };
    }

    function restart() {
      idx = firstOf(params.only);
      p = 0;
      dir = 1;
      hold = 0;
      defaultFlip();
      computeAv();
      rev = 0;
      avHold = 0;
      mrev = 0;
    }
    restart();

    const area = () => {
      const { w, h } = api;
      if (w < 700) {
        const below = w <= 600 && h > w * 0.9;
        return { x: 12, y: 34, w: w - 24, h: below ? h - 44 : Math.max(200, h - 34 - 250), phone: true };
      }
      if (w >= 1000) return { x: 510, y: 112, w: w - 540, h: h - 112 - 24 };
      return { x: 30, y: 112, w: w - 60, h: Math.max(260, h - 112 - 320) };
    };

    // ------------------------------------------------------------ drawing helpers
    const anim = () => clamp((p - 0.1) / 0.8, 0, 1);
    const W16 = 0.85 / 16;
    function cellPhase(type, i, k) {
      // 0 = before, 1 = after; flips through in sequence
      if (type === 'mix') return clamp((k - 0.08 - 0.21 * (i >> 2)) / 0.21, 0, 1);
      return clamp((k - 0.05 - W16 * i) / W16, 0, 1);
    }
    function activeCell(type, k) {
      if (k <= 0 || k >= 1) return -1;
      if (type === 'mix') return clamp(Math.floor((k - 0.08) / 0.21), 0, 3);
      return clamp(Math.floor((k - 0.05) / W16), 0, 15);
    }
    function drawCell(x, y, cs, v, sy = 1, hi = false) {
      const hgt = cs - 4;
      const yy = y + 2 + (hgt * (1 - sy)) / 2;
      ctx.fillStyle = BYTE_COL[v];
      roundRect(ctx, x + 2, yy, cs - 4, Math.max(1, hgt * sy), Math.min(7, cs * 0.12));
      ctx.fill();
      if (hi) {
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (sy > 0.35) text(ctx, hex(v), x + cs / 2, y + cs / 2 + 1, { size: Math.round(cs * 0.3), align: 'center', mono: true, weight: 700, color: C.ink, shadow: false, alpha: sy });
    }
    function drawGrid(st, k, gx, gy, cs) {
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(gx - 4, gy - 4, cs * 4 + 8, cs * 4 + 8);
      if (st.type === 'shift') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(gx, gy - 2, cs * 4, cs * 4 + 4);
        ctx.clip();
        const e = easeInOut(k);
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 4; c++) {
            const x = c - r * e;
            drawCell(gx + x * cs, gy + r * cs, cs, st.before[r + 4 * c]);
            if (x < 0) drawCell(gx + (x + 4) * cs, gy + r * cs, cs, st.before[r + 4 * c]);
          }
        ctx.restore();
        return;
      }
      const act = activeCell(st.type, k);
      for (let i = 0; i < 16; i++) {
        const u = cellPhase(st.type, i, k);
        const v = u < 0.5 ? st.before[i] : st.after[i];
        const on = st.type === 'mix' ? (i >> 2) === act : i === act;
        drawCell(gx + (i >> 2) * cs, gy + (i & 3) * cs, cs, v, Math.abs(1 - 2 * u), on);
      }
      if (st.type === 'mix' && act >= 0) {
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = 2;
        roundRect(ctx, gx + act * cs - 1, gy - 1, cs + 2, cs * 4 + 2, 8);
        ctx.stroke();
      }
    }
    function sboxImage(size) {
      if (sboxLayer && sboxSize === size) return sboxLayer;
      sboxSize = size;
      const sc = 2;
      sboxLayer = document.createElement('canvas');
      sboxLayer.width = sboxLayer.height = Math.ceil(size * sc);
      const g = sboxLayer.getContext('2d');
      g.scale(sc, sc);
      const c = size / 16;
      for (let i = 0; i < 256; i++) {
        g.fillStyle = BYTE_COL[SBOX[i]];
        g.globalAlpha = 0.75;
        g.fillRect((i & 15) * c + 0.5, (i >> 4) * c + 0.5, c - 1, c - 1);
      }
      g.globalAlpha = 1;
      if (c >= 17) {
        g.font = `600 ${Math.round(c * 0.42)}px "JetBrains Mono", ui-monospace, monospace`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = 'rgba(233,237,247,0.8)';
        for (let i = 0; i < 256; i++) g.fillText(hex(SBOX[i]), (i & 15) * c + c / 2, (i >> 4) * c + c / 2 + 0.5);
      }
      return sboxLayer;
    }

    return {
      restart,
      randomFlip() {
        flip = { byte: Math.floor(Math.random() * 16), bit: Math.floor(Math.random() * 8) };
        computeAv();
        rev = 0;
        avHold = 0;
      },
      newPictureKey() {
        keySeed++;
        buildModes();
        mrev = 0;
      },
      onParam(k) {
        if (k === 'only') restart();
        if (k === 'flip') {
          defaultFlip();
          computeAv();
          rev = 0;
          avHold = 0;
        }
        if (k === 'scene') {
          rev = 0;
          mrev = 0;
        }
      },
      resize() {},
      update(dt) {
        const s = params.speed;
        if (params.scene === 'round') {
          if (hold > 0) {
            hold -= dt * s;
            if (hold > 0) return;
            if (dir === 1 && idx >= N - 1 && params.only === 'all') {
              dir = -1;
              p = 1;
            } else restart();
            return;
          }
          p += (dir * dt * s * (dir < 0 ? 1.6 : 1)) / STEP;
          if (dir > 0 && p >= 1) {
            if (params.only === 'all' && idx >= N - 1) {
              p = 1;
              hold = 2.5;
            } else {
              idx = nextIdx();
              p = 0;
            }
          } else if (dir < 0 && p <= 0) {
            if (idx === 0) {
              p = 0;
              hold = 2.5;
            } else {
              idx--;
              p = 1;
            }
          }
        } else if (params.scene === 'avalanche') {
          if (rev < 11) rev = Math.min(11, rev + (dt * s) / 0.8);
          else {
            avHold += dt * s;
            if (avHold > 5) this.randomFlip();
          }
        } else {
          if (!layers) buildModes();
          mrev = Math.min(1, mrev + (dt * s) / 3);
        }
      },
      draw() {
        const { w, h } = api;
        backdrop(ctx, w, h, { grid: false });
        if (params.scene === 'round') this.drawRound();
        else if (params.scene === 'avalanche') this.drawAvalanche();
        else this.drawModes();
      },
      drawRound() {
        const A = area(), ph = A.phone;
        const st = TR.steps[idx];
        const k = anim();
        const fs = ph ? 11 : 13;
        // what the grid holds right now, as letters
        const now = k >= 1 ? st.after : k <= 0 ? st.before : null;
        let y = A.y + 8;
        text(ctx, 'message', A.x, y, { size: fs - 1, color: C.dim });
        text(ctx, MSG, A.x + (ph ? 62 : 74), y, { size: fs, mono: true, weight: 700, color: C.amber });
        y += ph ? 18 : 22;
        text(ctx, 'shared key', A.x, y, { size: fs - 1, color: C.dim });
        text(ctx, KEY, A.x + (ph ? 62 : 74), y, { size: fs, mono: true, weight: 700, color: C.pink });
        y += ph ? 26 : 34;
        // round label and step chips
        const decrypting = dir < 0;
        const roundLab = st.round === 0 ? (ph ? 'Start' : 'Start: add the key') : `Round ${st.round} of 10`;
        text(ctx, roundLab, A.x, y, { size: ph ? 12 : 15, weight: 700, color: C.ink });
        if (decrypting) text(ctx, ph ? 'decrypting' : 'decrypting: every step undone, in reverse', A.x + A.w, y, { size: fs - 1, align: 'right', color: C.teal, weight: 700 });
        y += ph ? 22 : 28;
        ctx.font = `600 ${ph ? 10 : 12}px "Inter", system-ui, sans-serif`;
        let cx = A.x;
        for (const t of ['sub', 'shift', 'mix', 'add']) {
          const lab = (decrypting ? 'undo ' : '') + (ph ? SHORT[t] : NAMES[t]);
          const wd = ctx.measureText(lab).width + 18;
          const cur = t === st.type;
          const skipped = (st.round === 0 && t !== 'add') || (st.round === 10 && t === 'mix');
          ctx.fillStyle = cur ? rgba(C.amber, 0.22) : 'rgba(255,255,255,0.05)';
          ctx.strokeStyle = cur ? C.amber : 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1;
          roundRect(ctx, cx, y - 11, wd, 22, 11);
          ctx.fill();
          ctx.stroke();
          text(ctx, lab, cx + 9, y, { size: ph ? 10 : 12, weight: 600, color: cur ? C.amber : skipped ? 'rgba(233,237,247,0.25)' : C.dim, shadow: false });
          cx += wd + 6;
        }
        y += ph ? 20 : 26;
        // grids
        const gap = ph ? 34 : 56;
        const cs = clamp(Math.min(96, (A.w - gap - 8) / 8, (A.y + A.h - y - (ph ? 96 : 120)) / 4), 24, 96);
        const gx = A.x + 4, gy = y;
        drawGrid(st, k, gx, gy, cs);
        const px = gx + cs * 4 + gap;
        const pw = A.x + A.w - px;
        const act = activeCell(st.type, k);
        let detail = '';
        if (st.type === 'add') {
          const key = TR.rk[st.round];
          text(ctx, '⊕', gx + cs * 4 + gap / 2, gy + cs * 2, { size: ph ? 20 : 28, align: 'center', color: C.pink, weight: 700 });
          for (let i = 0; i < 16; i++) drawCell(px + (i >> 2) * cs, gy + (i & 3) * cs, cs, key[i], 1, i === act);
          text(ctx, `round key ${st.round}`, px, gy + cs * 4 + 14, { size: fs - 1, color: C.pink, weight: 600 });
          if (act >= 0) detail = decrypting ? `${hex(st.after[act])} ⊕ ${hex(key[act])} = ${hex(st.before[act])}` : `${hex(st.before[act])} ⊕ ${hex(key[act])} = ${hex(st.after[act])}`;
          else detail = 'each byte XOR the matching key byte';
        } else if (st.type === 'sub') {
          const size = Math.min(cs * 4, pw);
          if (size >= 96) {
            ctx.drawImage(sboxImage(size), px, gy, size, size);
            const c = size / 16;
            if (act >= 0) {
              const b = st.before[act];
              ctx.strokeStyle = rgba(C.amber, 0.7);
              ctx.lineWidth = 1;
              ctx.strokeRect(px, gy + (b >> 4) * c, size, c);
              ctx.strokeRect(px + (b & 15) * c, gy, c, size);
              ctx.strokeStyle = C.white;
              ctx.lineWidth = 2;
              ctx.strokeRect(px + (b & 15) * c, gy + (b >> 4) * c, c, c);
            }
            text(ctx, decrypting ? (ph ? 'find the byte in the S-box' : 'undo: find the byte in the S-box, read its row and column') : 'S-box: row = first digit, column = second', px, gy + size + 14, { size: fs - 2, color: C.dim });
          }
          if (act >= 0) detail = decrypting ? `inverse S-box: ${hex(st.after[act])} → ${hex(st.before[act])}` : `S-box: ${hex(st.before[act])} → ${hex(st.after[act])}`;
          else detail = 'every byte swapped using the S-box table';
        } else if (st.type === 'shift') {
          for (let r = 0; r < 4; r++) text(ctx, r ? `${decrypting ? '→' : '←'} ${r}` : 'stays', px - gap + 10, gy + (r + 0.5) * cs, { size: fs, color: C.amber, weight: 700 });
          detail = `row r ${ph ? 'moves' : 'slides'} r places ${decrypting ? 'right' : 'left'}${ph ? '' : ', wrapping round'}`;
        } else {
          // decrypting multiplies by the inverse grid
          const M = decrypting ? ['14 11 13  9', ' 9 14 11 13', '13  9 14 11', '11 13  9 14'] : ['2 3 1 1', '1 2 3 1', '1 1 2 3', '3 1 1 2'];
          if (pw >= 120) {
            const fz = ph ? 11 : 14;
            text(ctx, decrypting ? 'inverse grid' : 'fixed grid', px, gy + 8, { size: fs - 2, color: C.dim });
            M.forEach((row, r) => text(ctx, row, px, gy + 30 + r * (fz + 8), { size: fz, mono: true, color: C.cyan, weight: 700 }));
            if (act >= 0) {
              const [from, to] = decrypting ? [st.after, st.before] : [st.before, st.after];
              const col = from.slice(4 * act, 4 * act + 4).map(hex).join(' ');
              const out = to.slice(4 * act, 4 * act + 4).map(hex).join(' ');
              const yy = gy + 40 + 4 * (fz + 8);
              text(ctx, `old  ${col}`, px, yy, { size: fz - 1, mono: true, color: C.ink });
              text(ctx, `new  ${out}`, px, yy + fz + 8, { size: fz - 1, mono: true, color: C.amber, weight: 700 });
            }
          }
          detail = act >= 0 ? `column ${act + 1}: each new byte mixes all four` : 'every column mixed';
        }
        let by = gy + cs * 4 + (ph ? 36 : 44);
        text(ctx, (decrypting ? 'undo: ' : '') + detail, gx, by, { size: ph ? 12 : 14, mono: true, weight: 700, color: C.amber });
        by += ph ? 24 : 30;
        const shown = now || (k < 0.5 ? st.before : st.after);
        text(ctx, 'as letters', gx, by, { size: fs - 1, color: C.dim });
        const done = !decrypting && idx === N - 1 && k >= 1;
        const back = decrypting && idx === 0 && k <= 0;
        text(ctx, letters(shown), gx + (ph ? 62 : 74), by, { size: fs + 1, mono: true, weight: 700, color: back ? C.teal : C.ink });
        if (done || back) tag(ctx, done ? 'ciphertext: noise without the key' : 'message recovered ✓', gx + (ph ? 62 : 74) + (fs + 1) * 0.62 * 16 + 14, by, done ? C.pink : C.teal, { size: ph ? 10 : 11 });
      },
      drawAvalanche() {
        const A = area(), ph = A.phone;
        const fs = ph ? 11 : 13;
        const isKey = params.flip === 'key';
        const one = isKey ? KT : PT, two = isKey ? av.k : av.m;
        let y = A.y + 8;
        const lx = ph ? 70 : 92;
        const strip = (lab, arr, col, other) => {
          text(ctx, lab, A.x, y, { size: fs - 1, color: C.dim });
          const cw = (fs + 1) * 0.62;
          arr.forEach((b, i) => {
            const d = b !== other[i];
            if (d) {
              ctx.fillStyle = rgba(C.red, 0.35);
              ctx.fillRect(A.x + lx + i * cw - 1, y - fs * 0.7, cw + 2, fs * 1.4);
            }
          });
          text(ctx, letters(arr), A.x + lx, y, { size: fs + 1, mono: true, weight: 700, color: col });
          y += ph ? 18 : 22;
        };
        strip(isKey ? 'key A' : 'message A', one, isKey ? C.pink : C.amber, two);
        strip(isKey ? 'key B' : 'message B', two, isKey ? C.pink : C.amber, one);
        const b1 = one[flip.byte].toString(2).padStart(8, '0'), b2 = two[flip.byte].toString(2).padStart(8, '0');
        text(ctx, `byte ${flip.byte + 1}: ${b1} → ${b2}  (one bit)`, A.x, y, { size: fs - 1, mono: true, color: C.dim });
        y += ph ? 22 : 30;
        const top = y - A.y;
        const fit = fitGrid(11, A, 2, ph ? 16 : 20, ph ? 8 : 14, top + 4);
        const { cols, pw } = fit;
        const cell = pw / 16;
        const labelH = ph ? 16 : 20, gap = ph ? 8 : 14;
        const shownRounds = Math.floor(rev);
        const diffP = new Path2D(), onP = new Path2D();
        for (let j = 0; j < 11; j++) {
          const bx = A.x + (j % cols) * (pw + gap), byy = y + Math.floor(j / cols) * (pw / 2 + labelH + gap);
          const ready = j < shownRounds || (j === shownRounds && rev - j > 0.5);
          const lab = j === 0 ? 'start' : ph ? `r ${j}` : `round ${j}`;
          text(ctx, lab, bx, byy + labelH / 2 - 2, { size: fs - 2, color: C.dim });
          ctx.strokeStyle = 'rgba(255,255,255,0.1)';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, byy + labelH + 0.5, pw - 1, pw / 2 - 1);
          if (!ready) continue;
          const n = av.counts[j];
          text(ctx, `${n} bit${n === 1 ? '' : 's'}`, bx + pw, byy + labelH / 2 - 2, { size: fs - 2, align: 'right', weight: 700, mono: true, color: n > 40 ? C.red : C.amber });
          const sa = av.a[j], sb = av.b[j];
          for (let byte = 0; byte < 16; byte++) {
            const x = bx + byte * cell;
            for (let bit = 0; bit < 8; bit++) {
              const m = 0x80 >> bit;
              const yy = byy + labelH + bit * cell;
              if ((sa[byte] ^ sb[byte]) & m) diffP.rect(x + 0.5, yy + 0.5, cell - 1, cell - 1);
              else if (sa[byte] & m) onP.rect(x + 0.5, yy + 0.5, cell - 1, cell - 1);
            }
          }
        }
        ctx.fillStyle = 'rgba(233,237,247,0.16)';
        ctx.fill(onP);
        ctx.fillStyle = C.red;
        ctx.fill(diffP);
        if (!ph && rev >= 11) {
          const yy = y + fit.rows * (pw / 2 + labelH + gap) + 8;
          if (yy + 20 < A.y + A.h) text(ctx, `Average over 200 random one-bit flips: ${AVG[1].toFixed(0)} bits after round 1, ${AVG[2].toFixed(0)} after round 2, ${AVG[10].toFixed(0)} after round 10`, A.x, yy, { size: 12, color: C.dim });
        }
      },
      drawModes() {
        if (!layers) buildModes();
        const A = area(), ph = A.phone;
        const fs = ph ? 11 : 13;
        const labelH = ph ? 34 : 46, gap = ph ? 10 : 22;
        const fit = fitGrid(3, A, IW / IH, labelH, gap, 4);
        const { cols, pw, ph: hgt } = fit;
        const panels = [
          { img: layers.plain, t: 'Original picture', s: `${distinct.p} different blocks`, col: C.ink },
          { img: layers.ecb, t: 'ECB: each block alone', s: `${distinct.e} different blocks: same as the picture`, col: C.red },
          { img: layers.ctr, t: 'Counter mode', s: `${distinct.c} different blocks`, col: C.teal },
        ];
        ctx.imageSmoothingEnabled = false;
        panels.forEach((P, i) => {
          const x = A.x + (i % cols) * (pw + gap), y = A.y + 4 + Math.floor(i / cols) * (hgt + labelH + gap);
          const rows = i === 0 ? IH : Math.floor(mrev * IH);
          if (i > 0) {
            ctx.globalAlpha = 0.18;
            ctx.drawImage(layers.plain, x, y, pw, hgt);
            ctx.globalAlpha = 1;
          }
          if (rows > 0) ctx.drawImage(P.img, 0, 0, IW, rows, x, y, pw, (hgt * rows) / IH);
          if (i > 0 && rows < IH) {
            ctx.fillStyle = C.amber;
            ctx.fillRect(x, y + (hgt * rows) / IH - 1, pw, 2);
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.15)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, hgt - 1);
          text(ctx, P.t, x, y + hgt + 13, { size: fs, weight: 700, color: P.col });
          if (i === 0 || mrev >= 1) text(ctx, ph && i === 1 ? `${distinct.e} different blocks` : P.s, x, y + hgt + (ph ? 27 : 32), { size: fs - 2, color: C.dim });
        });
        ctx.imageSmoothingEnabled = true;
        // block size marker on the original
        const s = pw / IW;
        if (s * 16 > 10) {
          const x = A.x + 16 * s * 2, y = A.y + 4 + 6 * s;
          ctx.strokeStyle = C.amber;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, 16 * s, s * 2);
          if (!ph) text(ctx, '1 block = 16 pixels', x + 16 * s + 6, y + s, { size: 10, color: C.amber, weight: 600 });
        }
      },
      stats() {
        if (params.scene === 'round') {
          const st = TR.steps[idx];
          return [
            { label: 'Round', value: st.round === 0 ? 'start' : `${st.round} of 10` },
            { label: 'Step', value: (dir < 0 ? 'undo ' : '') + NAMES[st.type], color: C.amber },
            { label: 'Key', value: '128 bits: 2¹²⁸ ≈ 3.4 × 10³⁸ keys' },
            { label: 'Ciphertext', value: TR.out.map(hex).join('').slice(0, 16) + '…', color: C.pink },
          ];
        }
        if (params.scene === 'avalanche') {
          const j = Math.min(10, Math.floor(rev));
          return [
            { label: 'Flipped', value: `${params.flip === 'key' ? 'key' : 'message'} byte ${flip.byte + 1}, bit ${flip.bit + 1}` },
            { label: j === 0 ? 'Bits different: start' : `Bits different: round ${j}`, value: `${av.counts[j]} of 128`, color: C.red },
            { label: 'Average after 10 rounds', value: `${AVG[10].toFixed(1)} (200 random flips)` },
          ];
        }
        return [
          { label: 'Blocks of 16 bytes', value: String(distinct ? distinct.blocks : 768) },
          { label: 'Different blocks (picture · ECB · CTR)', value: distinct ? `${distinct.p} · ${distinct.e} · ${distinct.c}` : '—', color: C.amber },
        ];
      },
      charts() {
        const shown = Math.min(11, Math.floor(rev) + 1);
        return [
          { title: 'Bits different after each round (this flip)', kind: 'bars', series: [{ data: av.counts.slice(0, shown).concat(new Array(11 - shown).fill(0)), color: C.red }], min: 0, max: 128 },
          { title: 'Average over 200 random flips', kind: 'bars', series: [{ data: AVG, color: C.amber }], min: 0, max: 128 },
        ];
      },
    };
  },
};

import { C, TAU, clamp, rgba, text, tag, backdrop, roundRect, Series } from '../../core/util.js';

// TCP and UDP side by side, each on its own path through a router with a small queue and a
// bottleneck link (`bandwidth` packets a second). Packets can also be lost at random after the router.
// TCP (Reno-like): three-way handshake; cumulative ACKs; the receiver buffers out-of-order packets but
// hands data to the app only in order; slow start (window +1 per ACK) up to ssthresh, then +1/window;
// starts with a window of 4; three duplicate ACKs → resend the missing packet and halve the window (fast retransmit/recovery,
// partial ACKs resend the next hole); no ACK for a while → timeout, window back to 1, go back.
// UDP: sends at a fixed rate, no handshake, no ACKs; whatever is lost stays lost.
// Each lane streams pictures of 40 tiles; packet n carries tile n mod 40 of picture ⌊n/40⌋.

const UP = 0.45, DOWN = 0.45, BACK = 0.9; // seconds per leg (time is slowed down enormously)
const QMAX = 6, RWND = 32, GAP = 0.11, FRAME = 40;

const tileColor = (frame, i, a = 1) => {
  const x = i % 8, y = Math.floor(i / 8);
  const hue = (frame * 67 + x * 9 + y * 16) % 360;
  return `hsla(${hue},75%,${48 + y * 4}%,${a})`;
};

export default {
  id: 'tcp-udp',
  title: 'TCP vs UDP: Two Ways to Send Data',
  category: 'tech',
  tagline: 'One protocol checks every packet arrives, in order. The other just throws them and hopes.',
  ages: ['14-16', '16+'],
  topics: ['Networks', 'Computer systems'],
  keywords: ['TCP', 'UDP', 'transmission control protocol', 'user datagram protocol', 'handshake', 'SYN', 'ACK', 'acknowledgement', 'retransmission', 'packet loss', 'congestion control', 'slow start', 'congestion window', 'head-of-line blocking', 'QUIC', 'HTTP/3', 'video call', 'latency', 'router queue'],
  blurb:
    'Almost everything online travels in one of two ways. <b>TCP</b> sets up a connection, numbers every packet, waits for receipts and resends anything lost, so a web page or file arrives perfectly and in order. <b>UDP</b> just sends: no setup, no receipts, no resending. That sounds worse, but for a video call or an online game a late packet is useless, so speed wins. Watch both stream pictures over the same kind of network, then add packet loss and a crowded router.',
  ideas: [
    'TCP starts with a <b>three-way handshake</b> (SYN, SYN-ACK, ACK); UDP starts sending at once.',
    'TCP’s receiver sends an <b>ACK</b> for what has arrived; anything missing is <b>sent again</b>.',
    'TCP hands data over <b>in order</b>, so one lost packet holds up everything behind it.',
    'TCP probes for the network’s speed: its window grows until the router’s queue overflows, then it <b>halves</b>.',
    'UDP never slows down or resends. Video calls, games, DNS and QUIC (HTTP/3) are built on it.',
  ],
  hint: 'Try packet loss and a slower bottleneck in the controls',
  renderScale: 1,
  thumbChapter: 3,
  thumbFrames: 420,
  params: [
    { key: 'loss', label: 'Packet loss', type: 'range', min: 0, max: 0.3, step: 0.01, value: 0, format: (v) => `${Math.round(v * 100)} %` },
    { key: 'bandwidth', label: 'Bottleneck speed', type: 'range', min: 2, max: 8, step: 0.5, value: 4, format: (v) => `${v} packets/s` },
    { key: 'udpRate', label: 'UDP sending rate', type: 'range', min: 1, max: 10, step: 0.5, value: 3, format: (v) => `${v} packets/s` },
    { key: 'speed', label: 'Speed', type: 'range', min: 0.25, max: 3, step: 0.05, value: 1, unit: '×' },
    { key: 'restart', label: 'Start again', type: 'button', action: (s) => s.restart() },
  ],
  story: [
    {
      title: 'Two ways to send',
      text: 'Both computers on the left are streaming pictures, tile by tile, to the right. Top: <b>TCP</b>, used for web pages, email and downloads. Bottom: <b>UDP</b>, used for video calls, games and live streams. Each path goes through a router with a small waiting queue. Time is slowed down hugely: a real trip takes a few hundredths of a second.',
      params: { loss: 0, bandwidth: 4, udpRate: 3, speed: 1 },
      enter: (s) => s.restart(),
      duration: 14,
    },
    {
      title: 'Shaking hands',
      text: 'TCP won’t send data until both sides agree to talk: <b>SYN</b> (“can we talk?”), <b>SYN-ACK</b> (“yes, can you hear me?”), <b>ACK</b> (“yes”). That costs a whole round trip before the first tile. UDP’s first tile is already arriving. Then every TCP packet is answered by a green <b>ACK</b> saying what has arrived so far.',
      params: { loss: 0, bandwidth: 4, udpRate: 3, speed: 0.6 },
      enter: (s) => s.restart(),
      duration: 15,
    },
    {
      title: 'Lost on the way',
      text: 'Now one packet in ten vanishes (red ×). UDP’s pictures get holes that stay there. TCP’s receiver keeps asking for the missing number, and after three repeated ACKs the sender resends it (amber). Every TCP picture arrives complete.',
      params: { loss: 0.1, bandwidth: 4, udpRate: 3, speed: 1.2 },
      check: {
        q: 'A UDP packet is lost on the way. What happens next?',
        options: ['The sender resends it', 'Nothing: the gap stays', 'The receiver stops until it arrives'],
        answer: 1,
        setup: { loss: 0, bandwidth: 4, udpRate: 3 },
        explain: 'UDP has no receipts, so the sender never learns about the loss. For a video call that is the right choice: by the time a resent piece arrived, that moment of video would be over.',
      },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Stuck in line',
      text: 'Look at TCP’s picture: faded tiles have arrived but are <b>waiting</b>. TCP must hand data to the app in order, so everything queues behind one missing packet until its resend arrives. This <b>head-of-line blocking</b> is why a video call over TCP would freeze instead of glitching.',
      params: { loss: 0.12, bandwidth: 4, udpRate: 3, speed: 1 },
      enter: (s) => s.restart(),
      duration: 16,
    },
    {
      title: 'Feeling for the speed limit',
      text: 'TCP doesn’t know how fast the network is, so it feels its way. Its <b>window</b> (packets allowed in flight) starts small and grows with every ACK, doubling each round trip. When the router’s queue overflows and drops a packet, TCP <b>halves</b> the window, then grows it slowly again. The chart below shows the sawtooth.',
      formula: 'each ACK: window + 1/window  ·  each loss: window ÷ 2',
      params: { loss: 0, bandwidth: 3, udpRate: 2, speed: 2 },
      check: {
        q: 'TCP’s window has grown until the router’s queue overflows and a packet is dropped. What does TCP do to its window?',
        options: ['Doubles it', 'Halves it', 'Leaves it alone'],
        answer: 1,
        setup: { loss: 0, bandwidth: 3, udpRate: 2 },
        explain: 'A dropped packet is TCP’s sign that the network is full, so it halves its window and then creeps up again. If the loss is only noticed by a timeout, it goes all the way back to 1.',
      },
      enter: (s) => s.restart(),
      duration: 20,
    },
    {
      title: 'UDP never backs off',
      text: 'Set UDP sending 7 packets a second into a 4-a-second link. Its queue overflows and almost half its packets are thrown away, but UDP never notices. In 1986, before TCP slowed down for full queues, the internet suffered a <b>congestion collapse</b>: one link’s throughput fell from 32,000 to 40 bits a second. Van Jacobson’s 1988 fix is the sawtooth you just saw.',
      params: { loss: 0, bandwidth: 4, udpRate: 7, speed: 1.2 },
      enter: (s) => s.restart(),
      duration: 17,
    },
    {
      title: 'Who uses which?',
      text: 'TCP (Vint Cerf and Bob Kahn, 1974) carries web pages, email and downloads, where every byte matters. UDP (1980) carries DNS lookups, video calls and games, where late is as bad as lost. The newest web protocol, <b>HTTP/3</b>, runs on QUIC, which builds its own receipts and resending on top of UDP, without TCP’s handshake delay or head-of-line blocking between streams.',
      params: { loss: 0.05, bandwidth: 4, udpRate: 3, speed: 1 },
      duration: 17,
    },
    {
      title: 'Your turn',
      text: 'Raise the packet loss until TCP struggles: watch the resends and timeouts. Narrow the bottleneck and watch the window’s sawtooth get shorter. Push UDP faster than the bottleneck and count the drops.',
      params: { loss: 0.08, bandwidth: 4, udpRate: 3, speed: 1 },
      enter: (s) => s.restart(),
      duration: 20,
    },
  ],
  create(api) {
    const { ctx, params } = api;
    let T = 0, tcp, udp, G = null, sampleT = 0, lastT = 0, lastU = 0, thAt = 0;
    const sWin = new Series(400), sThT = new Series(120), sThU = new Series(120);

    function lane(kind) {
      return {
        kind, pk: [], q: [], qFreeAt: 0, events: [],
        st: kind === 'tcp' ? 'hs' : 'est', sndUna: 0, sndNxt: 0, maxSent: -1, cwnd: 4, ssthresh: 8, dup: 0, inRec: false, recover: -1,
        rtoStart: 0, srtt: UP + DOWN + BACK, sentAt: new Map(), rcvNxt: 0, buf: new Set(), lastSend: -1, connectedAt: -1,
        acc: 0, next: 0, got: new Set(), maxGot: -1, firstAt: -1,
        sent: 0, wireLost: 0, dropped: 0, retx: 0,
      };
    }
    function restart() {
      T = 0;
      tcp = lane('tcp');
      udp = lane('udp');
      tcp.pk.push({ kind: 'syn', stage: 'up', p: 0 });
      sWin.clear();
      sThT.clear();
      sThU.clear();
      lastT = lastU = 0;
      sampleT = 0;
      thAt = 0;
    }
    restart();

    const event = (L, where, msg, color) => {
      L.events.push({ where, msg, color, t: T });
      if (L.events.length > 3) L.events.shift();
    };
    function sendData(L, seq, retx) {
      L.pk.push({ kind: 'data', seq, stage: 'up', p: 0, retx });
      L.sent++;
      if (retx) {
        L.retx++;
        L.sentAt.delete(seq); // Karn: no timing from a resent packet
      }
    }

    // ---------------------------------------------------------------- arrivals
    function atReceiver(L, pk) {
      if (L.kind === 'udp') {
        L.got.add(pk.seq);
        L.maxGot = Math.max(L.maxGot, pk.seq);
        if (L.firstAt < 0) L.firstAt = T;
        return;
      }
      if (pk.kind === 'syn') return L.pk.push({ kind: 'synack', stage: 'back', p: 0 });
      if (pk.kind !== 'data') return;
      if (pk.seq === L.rcvNxt) {
        L.rcvNxt++;
        while (L.buf.has(L.rcvNxt)) L.buf.delete(L.rcvNxt++);
        if (L.firstAt < 0) L.firstAt = T;
      } else if (pk.seq > L.rcvNxt) L.buf.add(pk.seq);
      L.pk.push({ kind: 'ack', ack: L.rcvNxt, stage: 'back', p: 0 });
    }
    function atSender(L, pk) {
      if (pk.kind === 'synack') {
        L.st = 'est';
        L.connectedAt = T;
        L.rtoStart = T;
        L.pk.push({ kind: 'hsack', stage: 'up', p: 0 });
        return;
      }
      const a = pk.ack;
      if (a > L.sndUna) {
        if (L.sentAt.has(a - 1)) L.srtt = 0.875 * L.srtt + 0.125 * (T - L.sentAt.get(a - 1));
        for (let s = L.sndUna; s < a; s++) L.sentAt.delete(s);
        const acked = a - L.sndUna;
        L.sndUna = a;
        if (L.sndNxt < a) L.sndNxt = a;
        L.dup = 0;
        if (L.inRec) {
          if (a > L.recover) {
            L.inRec = false;
            L.cwnd = L.ssthresh;
          } else sendData(L, L.sndUna, true); // partial ACK: the next hole
        } else for (let k = 0; k < acked; k++) L.cwnd += L.cwnd < L.ssthresh ? 1 : 1 / L.cwnd;
        L.cwnd = Math.min(L.cwnd, RWND);
        L.rtoStart = T;
      } else if (a === L.sndUna && L.sndNxt > L.sndUna) {
        L.dup++;
        if (L.dup === 3 && !L.inRec) {
          L.ssthresh = Math.max(2, L.cwnd / 2);
          L.cwnd = L.ssthresh;
          L.inRec = true;
          L.recover = L.sndNxt - 1;
          sendData(L, L.sndUna, true);
          event(L, 'send', `3 repeated ACKs: resend #${L.sndUna}, window halved`, C.amber);
        }
      }
    }

    // ---------------------------------------------------------------- stepping
    function stepLane(L, dt) {
      // sender
      if (L.kind === 'tcp' && L.st === 'est') {
        if (L.sndNxt > L.sndUna && T - L.rtoStart > Math.max(1.5 * L.srtt, 2.3)) {
          L.ssthresh = Math.max(2, L.cwnd / 2);
          L.cwnd = 1;
          L.inRec = false;
          L.dup = 0;
          L.sndNxt = L.sndUna;
          L.rtoStart = T;
          event(L, 'send', 'timeout: window back to 1', C.red);
        }
        // limited transmit: the first two repeated ACKs each let one new packet out, so a small window
        // can still collect the three repeats that trigger a fast resend
        const allowed = Math.min(Math.floor(L.cwnd) + (L.inRec ? 0 : Math.min(L.dup, 2)), RWND);
        if (T - L.lastSend >= GAP && L.sndNxt - L.sndUna < allowed) {
          if (L.sndNxt === L.sndUna) L.rtoStart = T;
          const seq = L.sndNxt++;
          const retx = seq <= L.maxSent;
          if (!retx) {
            L.maxSent = seq;
            L.sentAt.set(seq, T);
          }
          sendData(L, seq, retx);
          L.lastSend = T;
        }
      } else if (L.kind === 'udp') {
        L.acc += dt * params.udpRate;
        while (L.acc >= 1) {
          L.acc -= 1;
          sendData(L, L.next++, false);
        }
      }
      // router: one packet leaves every 1/bandwidth seconds
      while (L.q.length && T >= L.qFreeAt) {
        const pk = L.q.shift();
        pk.stage = 'down';
        pk.p = 0;
        pk.lose = Math.random() < params.loss;
        L.qFreeAt = Math.max(L.qFreeAt, T - 1 / params.bandwidth) + 1 / params.bandwidth;
      }
      // packets
      for (const pk of L.pk) {
        if (pk.dead) {
          pk.dead += dt;
          continue;
        }
        if (pk.stage === 'up') {
          pk.p += dt / UP;
          if (pk.p >= 1) {
            if (pk.kind !== 'data') {
              pk.stage = 'down';
              pk.p = 0;
            } else if (L.q.length >= QMAX) {
              pk.dead = 1e-6;
              pk.where = 'router';
              L.dropped++;
              event(L, 'router', 'queue full: dropped', C.red);
            } else {
              pk.stage = 'q';
              if (!L.q.length) L.qFreeAt = Math.max(L.qFreeAt, T);
              L.q.push(pk);
            }
          }
        } else if (pk.stage === 'down') {
          pk.p += dt / DOWN;
          if (pk.lose && pk.p >= 0.5) {
            pk.dead = 1e-6;
            pk.where = 'wire';
            L.wireLost++;
          } else if (pk.p >= 1) {
            pk.done = true;
            atReceiver(L, pk);
          }
        } else if (pk.stage === 'back') {
          pk.p += dt / BACK;
          if (pk.p >= 1) {
            pk.done = true;
            atSender(L, pk);
          }
        }
      }
      L.pk = L.pk.filter((pk) => !pk.done && !(pk.dead > 0.8));
    }

    function geom() {
      const { w, h } = api;
      const phone = w < 700;
      let top, bottom, left, right;
      if (phone) [top, bottom, left, right] = [30, w <= 600 && h > w * 0.9 ? h - 10 : Math.max(330, h - 250), 10, w - 10];
      else if (w >= 1000) [top, bottom, left, right] = [88, h - 24, 510, w - 30];
      else [top, bottom, left, right] = [88, Math.max(400, h - 320), 30, w - 30];
      const avail = bottom - top;
      const lanesH = Math.min(avail, phone ? Math.max(260, avail * 0.64) : 470);
      const laneH = lanesH / 2;
      const chartH = Math.min(220, avail - lanesH - 24);
      const chart = chartH >= 110 ? { x: left, y: top + lanesH + 16, w: right - left, h: chartH } : null;
      const ts = clamp(Math.min(laneH * 0.13, (right - left) * 0.03), 7, 18);
      const gap = ts > 10 ? 2 : 1;
      const gridW = 8 * ts + 7 * gap, gridH = 5 * ts + 4 * gap;
      const xs = left + (phone ? 40 : 58), xr = right - gridW - 14;
      return { phone, top, laneH, chart, ts, gap, gridW, gridH, left, right, xs, xr, xm: (xs + xr) / 2, pw: phone ? 19 : 26, ph: phone ? 12 : 14 };
    }

    function drawLane(L, i) {
      const g = G;
      const yTop = g.top + i * g.laneH;
      const yc = yTop + g.laneH * 0.56;
      const tcpL = L.kind === 'tcp';
      const col = tcpL ? C.cyan : C.violet;
      const yd = yc - (tcpL ? 8 : 0), ya = yc + 12;
      text(ctx, tcpL ? 'TCP' : 'UDP', g.left, yTop + 14, { size: g.phone ? 14 : 17, weight: 800, color: col });
      text(ctx, tcpL ? 'connection, receipts, resends, in order' : 'no setup, no receipts, no resends', g.left + (g.phone ? 38 : 48), yTop + 14, { size: g.phone ? 10 : 12, color: C.dim });
      // wires
      ctx.strokeStyle = rgba(col, 0.28);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.xs, yd);
      ctx.lineTo(g.xr, yd);
      ctx.stroke();
      if (tcpL) {
        ctx.strokeStyle = rgba(C.teal, 0.16);
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(g.xs, ya);
        ctx.lineTo(g.xr, ya);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // sender
      const sx = g.left + (g.phone ? 16 : 24);
      ctx.fillStyle = rgba(col, 0.16);
      ctx.strokeStyle = rgba(col, 0.7);
      ctx.lineWidth = 1.5;
      roundRect(ctx, sx - (g.phone ? 14 : 20), yd - 15, g.phone ? 28 : 40, 30, 6);
      ctx.fill();
      ctx.stroke();
      text(ctx, 'send', sx, yd, { size: g.phone ? 9 : 11, align: 'center', weight: 700, color: col, shadow: false });
      if (tcpL) {
        const lab = L.st === 'hs' ? 'handshake…' : `window ${L.cwnd < 10 ? L.cwnd.toFixed(1) : Math.round(L.cwnd)}`;
        text(ctx, lab, sx - (g.phone ? 14 : 20), yd + 26, { size: g.phone ? 9 : 11, color: L.st === 'hs' ? C.amber : C.ink, mono: true });
      } else text(ctx, `${params.udpRate}/s`, sx - (g.phone ? 14 : 20), yd + 26, { size: g.phone ? 9 : 11, color: C.ink, mono: true });
      // router with its queue
      ctx.fillStyle = '#0c1226';
      ctx.strokeStyle = rgba(C.ink, 0.55);
      ctx.beginPath();
      ctx.arc(g.xm, yd, 10, 0, TAU);
      ctx.fill();
      ctx.stroke();
      text(ctx, 'router', g.xm, yd - 34, { size: 10, align: 'center', color: C.dim });
      const qb = g.phone ? 7 : 9;
      for (let k = 0; k < QMAX; k++) {
        const x = g.xm - 14 - (k + 1) * qb;
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, yd - 24, qb - 2, 10);
        const pk = L.q[k];
        if (pk) {
          ctx.fillStyle = pk.retx ? C.amber : col;
          ctx.fillRect(x + 1, yd - 23.5, qb - 3, 9);
        }
      }
      // packets
      const X = (pk) => {
        if (pk.stage === 'up') return g.xs + (g.xm - 14 - g.xs) * Math.min(pk.p, 1);
        if (pk.stage === 'q') return g.xm - 14;
        if (pk.stage === 'down') return g.xm + 12 + (g.xr - g.xm - 12) * Math.min(pk.p, 1);
        return g.xr - (g.xr - g.xs) * Math.min(pk.p, 1);
      };
      for (const pk of L.pk) {
        if (pk.stage === 'q' && !pk.dead) continue;
        const x = X(pk);
        const back = pk.stage === 'back';
        const y = back ? ya : yd;
        if (pk.dead) {
          const a = 1 - pk.dead / 0.8;
          const xx = pk.where === 'router' ? g.xm - 14 : x;
          ctx.strokeStyle = rgba(C.red, a);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(xx - 7, y - 7);
          ctx.lineTo(xx + 7, y + 7);
          ctx.moveTo(xx + 7, y - 7);
          ctx.lineTo(xx - 7, y + 7);
          ctx.stroke();
          continue;
        }
        let label, c;
        if (pk.kind === 'data') [label, c] = [String(pk.seq), pk.retx ? C.amber : col];
        else if (pk.kind === 'ack') [label, c] = [g.phone ? String(pk.ack) : `ACK ${pk.ack}`, C.teal];
        else [label, c] = [{ syn: 'SYN', synack: 'SYN-ACK', hsack: 'ACK' }[pk.kind], C.amber];
        const fs = g.phone ? 8 : 9.5;
        ctx.font = `700 ${fs}px "JetBrains Mono", ui-monospace, monospace`;
        const pw = Math.max(g.pw, ctx.measureText(label).width + 8);
        ctx.fillStyle = rgba(c, back && pk.kind === 'ack' ? 0.75 : 0.92);
        roundRect(ctx, x - pw / 2, y - g.ph / 2, pw, g.ph, 4);
        ctx.fill();
        text(ctx, label, x, y + 0.5, { size: fs, align: 'center', weight: 700, mono: true, color: '#07101c', shadow: false });
      }
      // receiver: the picture
      const gx = g.xr + 14, gy = yc - g.gridH / 2 + (tcpL ? -4 : 0);
      let frame, shown = () => 0;
      if (tcpL) {
        const n = L.rcvNxt;
        frame = n > 0 && n % FRAME === 0 ? n / FRAME - 1 : Math.floor(n / FRAME);
        shown = (seq) => (seq < n ? 2 : L.buf.has(seq) ? 1 : 0);
      } else {
        frame = Math.max(0, Math.floor(L.maxGot / FRAME));
        shown = (seq) => (L.got.has(seq) ? 2 : seq < L.maxGot ? -1 : 0);
      }
      for (let k = 0; k < FRAME; k++) {
        const x = gx + (k % 8) * (g.ts + g.gap), y = gy + Math.floor(k / 8) * (g.ts + g.gap);
        const st = shown(frame * FRAME + k);
        ctx.fillStyle = st === 2 ? tileColor(frame, k) : st === 1 ? tileColor(frame, k, 0.28) : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, g.ts, g.ts);
        if (st === 1) {
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.setLineDash([2, 2]);
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, g.ts - 1, g.ts - 1);
          ctx.setLineDash([]);
        } else if (st === -1) {
          ctx.strokeStyle = rgba(C.red, 0.85);
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 0.5, y + 0.5, g.ts - 1, g.ts - 1);
        }
      }
      text(ctx, `picture ${frame + 1}`, gx, gy + g.gridH + 11, { size: 10, color: C.dim });
      if (tcpL && L.buf.size && !g.phone) text(ctx, `${L.buf.size} waiting`, gx + g.gridW, gy + g.gridH + 11, { size: 10, align: 'right', color: C.ink });
      // events
      const e = L.events.at(-1);
      if (e && T - e.t < 2.2) {
        ctx.globalAlpha = clamp(2.2 - (T - e.t), 0, 1);
        tag(ctx, e.msg, e.where === 'router' ? g.xm : g.xs + 10, yd + (g.phone ? 38 : 44), e.color, { align: e.where === 'router' ? 'center' : 'left', size: g.phone ? 9 : 11 });
        ctx.globalAlpha = 1;
      }
      if (!tcpL || L.st !== 'hs') return;
      tag(ctx, 'agreeing to talk before any data…', g.xm, yd + (g.phone ? 38 : 44), C.amber, { align: 'center', size: g.phone ? 9 : 11 });
    }

    // TCP's window over the last 40 s, with the level where the router's queue overflows
    function drawWindow(P) {
      ctx.fillStyle = 'rgba(8,11,24,0.7)';
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      roundRect(ctx, P.x, P.y, P.w, P.h, 10);
      ctx.fill();
      ctx.stroke();
      text(ctx, 'TCP window (packets it may have in flight), last 40 s', P.x + 12, P.y + 16, { size: G.phone ? 10 : 12, weight: 700, color: C.cyan });
      const full = params.bandwidth * (UP + DOWN + BACK) + QMAX;
      const d = sWin.data;
      const ymax = Math.max(full * 1.25, ...d.slice(-400), 4);
      const x0 = P.x + 34, x1 = P.x + P.w - 12, y0 = P.y + 32, y1 = P.y + P.h - 12;
      const Y = (v) => y1 - (v / ymax) * (y1 - y0);
      ctx.strokeStyle = rgba(C.red, 0.6);
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, Y(full));
      ctx.lineTo(x1, Y(full));
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'above this the router’s queue overflows', x1, Y(full) - 9, { size: 10, align: 'right', color: rgba(C.red, 0.9) });
      for (const v of [0, Math.round(ymax / 2)]) text(ctx, String(v), x0 - 6, Y(v), { size: 9, align: 'right', color: C.dim, mono: true });
      if (d.length < 2) return;
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      d.forEach((v, i) => ctx[i ? 'lineTo' : 'moveTo'](x1 - ((d.length - 1 - i) / 399) * (x1 - x0), Y(v)));
      ctx.stroke();
    }

    return {
      restart,
      update(dt) {
        const s = dt * params.speed;
        // small sub-steps keep queue timing accurate at high speed
        const n = Math.ceil(s / 0.02);
        for (let k = 0; k < n; k++) {
          T += s / n;
          stepLane(tcp, s / n);
          stepLane(udp, s / n);
        }
        sampleT += s;
        if (sampleT >= 0.1) {
          sampleT = 0;
          sWin.push(tcp.st === 'est' ? tcp.cwnd : 0);
        }
        if (T - thAt >= 1) {
          const span = T - thAt;
          thAt = T;
          if (span > 0 && span < 5) {
            sThT.push((tcp.rcvNxt - lastT) / span);
            sThU.push((udp.got.size - lastU) / span);
          }
          lastT = tcp.rcvNxt;
          lastU = udp.got.size;
        }
      },
      draw() {
        const { w, h } = api;
        backdrop(ctx, w, h, { grid: false });
        G = geom();
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(G.left, G.top + G.laneH - 4);
        ctx.lineTo(G.right, G.top + G.laneH - 4);
        ctx.stroke();
        drawLane(tcp, 0);
        drawLane(udp, 1);
        if (G.chart) drawWindow(G.chart);
      },
      stats() {
        const lostU = udp.dropped + udp.wireLost;
        return [
          { label: 'TCP pictures complete', value: String(Math.floor(tcp.rcvNxt / FRAME)), color: C.cyan },
          { label: 'TCP packets delivered in order', value: String(tcp.rcvNxt) },
          { label: 'TCP resends', value: String(tcp.retx), color: tcp.retx ? C.amber : undefined },
          { label: 'TCP window', value: tcp.st === 'est' ? `${tcp.cwnd.toFixed(1)} packets` : 'handshake' },
          { label: 'UDP first tile after', value: udp.firstAt >= 0 ? `${udp.firstAt.toFixed(1)} s (TCP: ${tcp.firstAt >= 0 ? tcp.firstAt.toFixed(1) + ' s' : '…'})` : '…', color: C.violet },
          { label: 'UDP packets lost', value: udp.sent ? `${lostU} of ${udp.sent} (${Math.round((100 * lostU) / Math.max(1, udp.sent))} %)` : '—', color: lostU ? C.red : undefined },
        ];
      },
      charts() {
        return [
          { title: 'TCP window (packets in flight allowed)', series: [{ data: sWin.data, color: C.cyan }], min: 0, length: 400 },
          { title: 'Delivered per second: TCP (in order) · UDP', series: [{ data: sThT.data, color: C.cyan, label: 'TCP' }, { data: sThU.data, color: C.violet, label: 'UDP' }], min: 0, length: 120 },
        ];
      },
    };
  },
};

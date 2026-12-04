// Service worker: after one visit the whole site works offline, every simulation included.
// tools/site-pages.js fills in VERSION and PRECACHE at build time and writes this to dist/sw.js.
//
//   pages          network first, so a new deploy shows up at once; the cached app when offline
//   assets/*       cache first (file names carry content hashes, so a cached copy is never stale)
//   thumbnails,    stale-while-revalidate: shown from cache straight away, refreshed in the background
//   fonts, icons

const VERSION = 'f644f9422309';
const PRECACHE = ["./","assets/accelerator-Bgv08a78.js","assets/acids-bases-dEulxWAb.js","assets/adversarial-CgfQ8GAA.js","assets/aes-BoELVP2r.js","assets/antibiotic-resistance-DaYQbumi.js","assets/aurora-HgxRwwOU.js","assets/backprop-C7gnxv2C.js","assets/battery-B7yXjOXB.js","assets/bayes-Dmi1kbVI.js","assets/bec-BRpoJcvg.js","assets/bell-test-CpMohewu.js","assets/bernoulli-D240dRsO.js","assets/binary-DVaDdbWD.js","assets/black-hole-VDJfgpot.js","assets/blockchain-B4gfPZ1O.js","assets/brownian-CQvKv3ta.js","assets/bz-reaction-a9meZHKH.js","assets/chain-reaction-BLqBtLme.js","assets/circuits-N7-b2jHX.js","assets/cnn-DCEfldJp.js","assets/cooperation-xA-psvIZ.js","assets/coriolis-ChkULLNg.js","assets/cpu-BVDj7Uf-.js","assets/crispr-CYOrQQt1.js","assets/curved-spacetime-CSYPn-cF.js","assets/dark-matter-1Jcv6Igb.js","assets/diffusion-Bcwnw8Ov.js","assets/dinosaur-asteroid-BXC8BgTa.js","assets/dna-BqAF5NYY.js","assets/doppler-Dkz3Cw_A.js","assets/double-pendulum-N6fP9OlJ.js","assets/double-slit-iWGcI7P3.js","assets/ecosystem-Cwk3U0QE.js","assets/electric-field-CKaqF1H5.js","assets/em-radiation-DoWjEbFO.js","assets/embeddings-CgK9GWmX.js","assets/enzymes-cK6CvTkE.js","assets/epidemic-D3DMSnNY.js","assets/equilibrium-0dQe7ucr.js","assets/error-correction-knRv8SE2.js","assets/exoplanets-CRDHOQQa.js","assets/expanding-universe-DkMCgHRS.js","assets/fireflies-jT_Nsp05.js","assets/flocking-DN_5lcYU.js","assets/fluid-xqEFdffI.js","assets/forest-fire-DZDdpZgs.js","assets/fourier-oCzOYnFf.js","assets/galaxy-collisions-BOwlqVQS.js","assets/galton-BVrz68D3.js","assets/gl-sHHPorMo.js","assets/gradient-descent-CVsU7oCL.js","assets/gravitational-waves-Dx5Gz8j0.js","assets/gravity-Cwof4zZR.js","assets/greenhouse-AnMBOB7m.js","assets/grover-B7paJ7Ry.js","assets/hamming-Er6snSpm.js","assets/huffman-BepFkeg7.js","assets/index-XaYVHsD4.css","assets/index-ZyukGZmD.js","assets/induction-DAh2b27f.js","assets/ising-BAJMIKbN.js","assets/kinetic-gas-Ce4HDZIK.js","assets/kmeans-Bcnm3EVa.js","assets/laser-CxKQ3j6s.js","assets/life-Cf4qtsIU.js","assets/lift-BcRS595_.js","assets/lightning-Cv4Rsdpc.js","assets/llm-sampling-DO_2fAzr.js","assets/logic-gates-zTreWA7P.js","assets/logistic-map-CqvOqGq5.js","assets/lorenz-BBsDk9xB.js","assets/mandelbrot-D8Up-H3g.js","assets/molecule-shapes-CNWzwTCl.js","assets/monte-carlo-CE6Hs68S.js","assets/moon-phases-WKqacYFg.js","assets/natural-selection-BNJXgawZ.js","assets/networking-BOyXm8Tm.js","assets/neural-network-DnrV_DzW.js","assets/neuron-CnrVNgn3.js","assets/orbital-transfer-bm_asmCS.js","assets/orbitals-BDxJsr_S.js","assets/pathfinding-BpyjQW0h.js","assets/pendulum-wave-LE9uEQxe.js","assets/phases-s1XpJuWK.js","assets/phyllotaxis-NzFuIJ_x.js","assets/post-quantum-DyaZo4LJ.js","assets/power-grid-BCyNzFa-.js","assets/primes-BueOSjD7.js","assets/projectile-ConpSNEY.js","assets/protein-folding-KpH-Iu2E.js","assets/q-learning-COKCaj0t.js","assets/quantum-Bcm-rBBa.js","assets/quantum-tunneling-BVkKblVy.js","assets/qubit-BQFHsPmI.js","assets/radio-CHlpQ5J9.js","assets/radioactive-decay-B7pESvBP.js","assets/rainbows-Cs3lKZ9F.js","assets/red-blood-cells-RByO0nAq.js","assets/refraction-CKcSlhRL.js","assets/relativity-DZOL9Q9i.js","assets/resonance-CqYkRt47.js","assets/ripple-tank-psK5xGNv.js","assets/rsa-BE4TWsN9.js","assets/sandpile-uhDIGQSP.js","assets/schrodingers-cat-FHQNssBY.js","assets/screens-YD3OTv_8.js","assets/seasons-lSh0bdbF.js","assets/seismic-waves-CJdvh3z_.js","assets/self-assembly-CbISdI3B.js","assets/semiconductors-wg0StApf.js","assets/sky-colour-HoHWIrTP.js","assets/small-world-sn5AlHL5.js","assets/snowflakes-Dhe3bWgC.js","assets/sorting-DxcPlAlG.js","assets/spectra-D_H6785E.js","assets/standing-waves-CCZxk9dK.js","assets/star-life-CMDD_f7F.js","assets/tcp-udp-DoKyfDCw.js","assets/teleportation-B6C44RQC.js","assets/tides-JbFjyFkY.js","assets/tokamak-DWiNi53V.js","assets/tokenizer-DCLROTvu.js","assets/tornado-CF1m3uVh.js","assets/traffic-DTG3pNpB.js","assets/transformer-CutBcUFq.js","assets/tsp-CwA32llx.js","assets/turbines-QMbItEot.js","assets/turing-patterns-BWuz-N31.js","assets/vision-DNvzaNaF.js","assets/white-blood-cells-DUkT3GVk.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"]; // eslint-disable-line no-undef
const APP = `sa-app-${VERSION}`;
const RUNTIME = 'sa-runtime';
// Servers often answer with `Vary: Origin` or `Vary: Accept-Encoding`; a script's request carries
// headers the precache request didn't, so lookups must ignore Vary or they'd never hit.
const MATCH = { ignoreVary: true };
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(APP)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sa-app-') && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const scope = () => self.registration.scope; // https://scienceanim.nahamus.com/

async function page(req) {
  try {
    const res = await fetch(req);
    if (res.ok && new URL(req.url).pathname === new URL(scope()).pathname) (await caches.open(APP)).put('./', res.clone());
    return res;
  } catch (err) {
    // Any page of the site (the gallery, or a simulation's link page) boots from the same app.
    const cached = (await caches.match(req, { ...MATCH, ignoreSearch: true })) || (await caches.match(new URL('./', scope()).href, MATCH));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req, MATCH);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(APP)).put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, wait) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req, MATCH);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  });
  if (hit) {
    wait(fresh.catch(() => {}));
    return hit;
  }
  return fresh;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    if (url.href.startsWith(scope())) e.respondWith(page(req));
    return;
  }
  if (FONTS.test(url.href)) return e.respondWith(staleWhileRevalidate(req, (p) => e.waitUntil(p)));
  if (!url.href.startsWith(scope())) return;
  const path = url.pathname.slice(new URL(scope()).pathname.length);
  if (path.startsWith('assets/')) return e.respondWith(cacheFirst(req));
  if (/^(thumbs|icons)\/|^manifest\.webmanifest$/.test(path))
    return e.respondWith(staleWhileRevalidate(req, (p) => e.waitUntil(p)));
});

// Service worker: after one visit the whole site works offline, every simulation included.
// tools/site-pages.js fills in VERSION and PRECACHE at build time and writes this to dist/sw.js.
//
//   pages          network first, so a new deploy shows up at once; the cached app when offline
//   assets/*       cache first (file names carry content hashes, so a cached copy is never stale)
//   thumbnails,    stale-while-revalidate: shown from cache straight away, refreshed in the background
//   fonts, icons

const VERSION = '31673de03bf4';
const PRECACHE = ["./","assets/accelerator-Br3R9r2W.js","assets/acids-bases-CASsJ2oD.js","assets/adversarial-BmqrGiRN.js","assets/aes-BBHF99vD.js","assets/antibiotic-resistance-swa23owS.js","assets/aurora-BLJovJFN.js","assets/backprop-CCOJahDE.js","assets/battery-DinzbNAl.js","assets/bayes-CHSrbTHD.js","assets/bec-CAnonNii.js","assets/bell-test-DsJfF6og.js","assets/bernoulli-DP3A8p0e.js","assets/binary-7_3FX2Nh.js","assets/black-hole-VDJfgpot.js","assets/blockchain-Dk5h2Wyj.js","assets/brownian-CT-pqa8v.js","assets/bz-reaction-2CZLRjFM.js","assets/chain-reaction-DDTcC_9Y.js","assets/circuits-BbcADIlh.js","assets/cnn-tlhBrQ6r.js","assets/cooperation-7sW1QbrX.js","assets/coriolis-BIvEl_56.js","assets/cpu-BeblodgI.js","assets/crispr-CgIJzsPf.js","assets/curved-spacetime-BF56Ik05.js","assets/dark-matter-CAT1UOn4.js","assets/diffusion-pvu_-AwJ.js","assets/dinosaur-asteroid-D2ex6URb.js","assets/dna-3b1BPsAz.js","assets/doppler-CEl8zRKK.js","assets/double-pendulum-CcamWeZL.js","assets/double-slit-C2v0twM_.js","assets/ecosystem-BGCaUQmv.js","assets/electric-field-DAGL2bW6.js","assets/em-radiation-Dh8neNOj.js","assets/embeddings-B1Hyj591.js","assets/enzymes-Lv4KunRT.js","assets/epidemic-8MPpH22j.js","assets/equilibrium-Ck9y-Okp.js","assets/error-correction-giPzRQWX.js","assets/exoplanets-C1zsEqBL.js","assets/expanding-universe-C6qLj2NX.js","assets/fireflies-C_KUS65K.js","assets/flocking-Cap4TuOg.js","assets/fluid-BiFilNBq.js","assets/forest-fire-C8T0m-dH.js","assets/fourier-CupK8FVb.js","assets/galaxy-collisions-RMlFl9iq.js","assets/galton-B9QVfVbg.js","assets/gl-sHHPorMo.js","assets/gradient-descent-BFTGpWoh.js","assets/gravitational-waves-C1dq-rX6.js","assets/gravity-CjyiAD3V.js","assets/greenhouse-BiZIq-G0.js","assets/grover-DxZ1kDO1.js","assets/hamming--uv5ea-q.js","assets/huffman-DqOPwmWQ.js","assets/index-BniM9CVB.css","assets/index-CzWK2UIn.js","assets/induction-Dgs7K1Tr.js","assets/ising-Da3PGTVe.js","assets/kinetic-gas-B8S7JGT4.js","assets/kmeans-BP-2HpPT.js","assets/laser-DfLRg8Fr.js","assets/life-_oRKk2kP.js","assets/lift-D2WfNeSe.js","assets/lightning-7W_hmSvT.js","assets/llm-sampling-BqYpBkCn.js","assets/logic-gates-DD7ZfPMV.js","assets/logistic-map-DfilNHvv.js","assets/lorenz-CmGJlgZA.js","assets/mandelbrot-D8Up-H3g.js","assets/molecule-shapes-yXFPIlZ2.js","assets/monte-carlo-Cue2brNV.js","assets/moon-phases-DJtj7l3U.js","assets/natural-selection-a9Q3R6To.js","assets/networking-CJcksuPv.js","assets/neural-network-DnLe2Bsx.js","assets/neuron-DTKaOea6.js","assets/orbital-transfer-BiLH8Gke.js","assets/orbitals-Bj97prnW.js","assets/pathfinding-BXMf2Kkh.js","assets/pendulum-wave-vd46x_V6.js","assets/phases-mNllfc5g.js","assets/phyllotaxis-Dp0LiSMZ.js","assets/post-quantum-DiUeqZA8.js","assets/power-grid-Bc6PrxH6.js","assets/primes-0NavAqz8.js","assets/projectile-BgBk9-R7.js","assets/protein-folding-BO0vGH2s.js","assets/q-learning-BSxyZtiE.js","assets/quantum-D-olAaAt.js","assets/quantum-tunneling-rS-r5XNd.js","assets/qubit-Dt5j2E9G.js","assets/radio-C1b9-Z26.js","assets/radioactive-decay-BL-z-A2Z.js","assets/rainbows-BHTsqVZX.js","assets/red-blood-cells-CNVXogIu.js","assets/refraction-DVUlFCO4.js","assets/relativity-B3LKMXzs.js","assets/resonance-CqI2mxMy.js","assets/ripple-tank-g8iErIEy.js","assets/rsa-DQ18lYIx.js","assets/sandpile-DZ1jj5rS.js","assets/schrodingers-cat-CG4f7MJk.js","assets/screens-BzHUdvpz.js","assets/seasons-0kvYsUbX.js","assets/seismic-waves-BhQUox3q.js","assets/self-assembly-D_E7TIdV.js","assets/semiconductors-If_ZTARE.js","assets/sky-colour-4zDXdrft.js","assets/small-world-BX07W5d5.js","assets/snowflakes-D_mUBk9x.js","assets/sorting-BpM1QugS.js","assets/spectra-io24npv_.js","assets/standing-waves-BRNbB7-C.js","assets/star-life-CRLZFtEq.js","assets/tcp-udp-bF1P3NTl.js","assets/teleportation-BInXxEde.js","assets/tides-C2PY_aQZ.js","assets/tokamak-CHY_sTBI.js","assets/tokenizer-BdZMS_cQ.js","assets/tornado-DHKWpU0C.js","assets/traffic-BV626Pib.js","assets/transformer-B_gtC2mR.js","assets/tsp-C_asUNjt.js","assets/turbines-xbdpUel-.js","assets/turing-patterns-CPelOe3s.js","assets/vision-zDEHOes5.js","assets/white-blood-cells-DfoAMcBy.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"]; // eslint-disable-line no-undef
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

// Service worker: after one visit the whole site works offline, every simulation included.
// tools/site-pages.js fills in VERSION and PRECACHE at build time and writes this to dist/sw.js.
//
//   pages          network first, so a new deploy shows up at once; the cached app when offline
//   assets/*       cache first (file names carry content hashes, so a cached copy is never stale)
//   thumbnails,    stale-while-revalidate: shown from cache straight away, refreshed in the background
//   fonts, icons

const VERSION = '842a24199cfd';
const PRECACHE = ["./","assets/accelerator-CcHc5CRZ.js","assets/acids-bases-v1Q83tlZ.js","assets/adversarial-BErNB3UL.js","assets/aes-Cm1Htss8.js","assets/antibiotic-resistance-Bobe6bz3.js","assets/aurora-8Zb0X1xd.js","assets/backprop-ByT8pQrz.js","assets/battery-D1bxtyoy.js","assets/bayes-bdzvS7ZY.js","assets/bec-DmScJ5Mb.js","assets/bell-test-C8XNSh5M.js","assets/bernoulli-50HgglOh.js","assets/binary-C2JXjwdQ.js","assets/black-hole-VDJfgpot.js","assets/blockchain-p3d3mjL8.js","assets/brownian-IrUW0DOk.js","assets/bz-reaction-lCmZmhlR.js","assets/chain-reaction-BPW7LIzo.js","assets/circuits-BPpyAXH7.js","assets/cnn--zVKy5_S.js","assets/cooperation-DcqBJtEf.js","assets/coriolis-kwPRmFDt.js","assets/cpu-rcxdihtK.js","assets/crispr-BVqbFud_.js","assets/curved-spacetime-PW8tZBpd.js","assets/dark-matter-CrNDD4Lj.js","assets/diffusion-6YVk5Oig.js","assets/dinosaur-asteroid-L3QWVC_Q.js","assets/dna-BNY09K2R.js","assets/doppler-D48o1Gm1.js","assets/double-pendulum-BTmPslqv.js","assets/double-slit-CCqggkFq.js","assets/ecosystem-BfdeA-Vt.js","assets/electric-field-DXXKe6fZ.js","assets/em-radiation-B4D9wjCs.js","assets/embeddings-C_CvZVoB.js","assets/enzymes-C4KlpihR.js","assets/epidemic-DgqYgSpp.js","assets/equilibrium-C03tMKQY.js","assets/error-correction-CsFusPmV.js","assets/exoplanets-CzQvAT00.js","assets/expanding-universe-B7spcUuk.js","assets/fireflies-Co69Snja.js","assets/flocking-VSMfjfu1.js","assets/fluid-BRthqSWg.js","assets/forest-fire-ByyzIfIz.js","assets/fourier-DTYRS4HG.js","assets/galaxy-collisions-CqLDMSN5.js","assets/galton-1QEQ978O.js","assets/gl-sHHPorMo.js","assets/gradient-descent-DYz06dMB.js","assets/gravitational-waves-BZomnS2r.js","assets/gravity-CHnpXSUt.js","assets/greenhouse-BAV4g2TV.js","assets/grover-CafprThL.js","assets/hamming-ED39wE6W.js","assets/huffman-zxIP9gp8.js","assets/index-CkA6Hdsm.js","assets/index-OySthGV7.css","assets/induction-3_yRYGVa.js","assets/ising-Dk6Ml9FB.js","assets/kinetic-gas-Cbrnj_SA.js","assets/kmeans-ZoUYBT04.js","assets/laser-D2742q5v.js","assets/life-dBIDnRPW.js","assets/lift-BXBZZtKU.js","assets/lightning-IJriB7d-.js","assets/llm-sampling-mF1E8Dol.js","assets/logic-gates-DxBhETMF.js","assets/logistic-map-D1tKLSoX.js","assets/lorenz-BMFhO4eW.js","assets/mandelbrot-D8Up-H3g.js","assets/molecule-shapes-Bo8sGyTf.js","assets/monte-carlo-B9sSZdvc.js","assets/moon-phases-WxpKtc-B.js","assets/natural-selection-B6ROwyZa.js","assets/networking-vLo9nn8i.js","assets/neural-network-DxekPdfy.js","assets/neuron-xvN1WweC.js","assets/orbital-transfer-mvKFgOgY.js","assets/orbitals-iJ0z3NdC.js","assets/pathfinding-DcjP_ewH.js","assets/pendulum-wave-B8dtdMtR.js","assets/phases-CB1nXoaJ.js","assets/phyllotaxis-DPVk6CIS.js","assets/post-quantum-ynQ6z0HD.js","assets/power-grid-14q4cYzd.js","assets/primes-DNUknqzo.js","assets/projectile-8ugmybTR.js","assets/protein-folding-CMu2T1S-.js","assets/q-learning-K-7kA_vg.js","assets/quantum-D41X_xx3.js","assets/quantum-tunneling-DPjLRzF7.js","assets/qubit-C53fRWsW.js","assets/radio-fEztCFrP.js","assets/radioactive-decay-DxtULm9_.js","assets/rainbows-BQcoV2na.js","assets/red-blood-cells-nqPYP5eP.js","assets/refraction-9e1HGdue.js","assets/relativity-CA1c7js8.js","assets/resonance-BpaAehmv.js","assets/ripple-tank-BsQ-6g9l.js","assets/rsa-DCxzBaEQ.js","assets/sandpile-DrTh0ebP.js","assets/schrodingers-cat-CaFTfLqX.js","assets/screens-BGmTnxLV.js","assets/seasons-q8U3cji7.js","assets/seismic-waves-BrtS4b8o.js","assets/self-assembly-D_PTMFRF.js","assets/semiconductors-C9BXwlpQ.js","assets/sky-colour-B4Kvpxx4.js","assets/small-world-DcREdJ-1.js","assets/snowflakes-D8RlPyrF.js","assets/sorting-KlHUCMBW.js","assets/spectra-BVk8iv2L.js","assets/standing-waves-C4aRCn1M.js","assets/star-life-BwUQX3fr.js","assets/tcp-udp-Bu1FZy26.js","assets/teleportation-BTf9iS5n.js","assets/tides-4nyy7nzC.js","assets/tokamak-DQXho-Wd.js","assets/tokenizer-DuTMoGrW.js","assets/tornado-BL3JUvO9.js","assets/traffic-Bo8wRANh.js","assets/transformer-Cm-5RH8j.js","assets/tsp-CMNrVWTz.js","assets/turbines-DeQzUXX_.js","assets/turing-patterns-DiYgQZlZ.js","assets/vision-DxaNVAqD.js","assets/white-blood-cells-DkvXwhnB.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"]; // eslint-disable-line no-undef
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

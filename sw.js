// Service worker: after one visit the whole site works offline, every simulation included.
// tools/site-pages.js fills in VERSION and PRECACHE at build time and writes this to dist/sw.js.
//
//   pages          network first, so a new deploy shows up at once; the cached app when offline
//   assets/*       cache first (file names carry content hashes, so a cached copy is never stale)
//   thumbnails,    stale-while-revalidate: shown from cache straight away, refreshed in the background
//   fonts, icons

const VERSION = '9f291b5ea99c';
const PRECACHE = ["./","assets/accelerator-fL0rcZXx.js","assets/acids-bases-DrSMXyqj.js","assets/adversarial-AbmJlxDq.js","assets/aes-CHzBovju.js","assets/antibiotic-resistance-Bo2dTYzM.js","assets/aurora-CLndvdMt.js","assets/backprop-D8lyzyIM.js","assets/battery-CW0w_E86.js","assets/bayes-BopDBuY_.js","assets/bec-3i7i-4Vk.js","assets/bell-test-3WoCgPhv.js","assets/bernoulli-BW04L8nl.js","assets/binary-BJgwdS6J.js","assets/black-hole-VDJfgpot.js","assets/blockchain-_5nU_Qdd.js","assets/brownian-C9CuMzyk.js","assets/bz-reaction-Cjo8_r6x.js","assets/chain-reaction-BcK1d3Fh.js","assets/circuits-pC6ObsNo.js","assets/cnn-D5s6vr_E.js","assets/cooperation-BB469mky.js","assets/coriolis-6rFDRPbV.js","assets/cpu-DVV09BnG.js","assets/crispr-xplNPoFT.js","assets/curved-spacetime-CZejEkMQ.js","assets/dark-matter-Dk8My8HO.js","assets/diffusion-BUUiF5eS.js","assets/dinosaur-asteroid-54NmKiai.js","assets/dna-m3aIco_P.js","assets/doppler-BqHLqfXv.js","assets/double-pendulum-D_4mHyMH.js","assets/double-slit-Bv_5vkea.js","assets/ecosystem-CNYNeVKS.js","assets/electric-field-B5Lcr762.js","assets/em-radiation-D8o__FLi.js","assets/embeddings-CjdLX429.js","assets/enzymes-bG_odNyx.js","assets/epidemic-Brt5yecX.js","assets/equilibrium-DsRmtSei.js","assets/error-correction-ByZC6hPI.js","assets/exoplanets-Z7u0Bumb.js","assets/expanding-universe-893ddGtj.js","assets/fireflies-MHNQMZat.js","assets/flocking-gXvssIrB.js","assets/fluid-DfgATAGa.js","assets/forest-fire-B1TnXFlA.js","assets/fourier-PX3TJPIZ.js","assets/galaxy-collisions-COLDMav-.js","assets/galton-Cig8j9AC.js","assets/gl-sHHPorMo.js","assets/gradient-descent-DRkn4jBB.js","assets/gravitational-waves-DrhqNDiw.js","assets/gravity-CYwCJZDF.js","assets/greenhouse-DewCskEy.js","assets/grover-CvvyeLCY.js","assets/hamming-yqBMgIXT.js","assets/huffman-Bs5YIBhK.js","assets/index--5c1AWmF.js","assets/index-DXya8SJB.css","assets/induction-D14QnDq-.js","assets/ising-oMeWLPGg.js","assets/kinetic-gas-BTfkTgPd.js","assets/kmeans-KUpjQ4Nb.js","assets/laser-CZY2cNz6.js","assets/life-_KGMuMAl.js","assets/lift-B8tmBo-S.js","assets/lightning-CsPX3TsU.js","assets/llm-sampling-zpzhCccr.js","assets/logic-gates-DO7FnpRA.js","assets/logistic-map-C1uCXCF_.js","assets/lorenz-BBYNX_ub.js","assets/mandelbrot-D8Up-H3g.js","assets/molecule-shapes-Dj_ZlT6S.js","assets/monte-carlo-C_PtIihB.js","assets/moon-phases-C5FcALTb.js","assets/natural-selection-CIJRfinj.js","assets/networking-CAPZS0Hj.js","assets/neural-network-BFu7nUMk.js","assets/neuron-BZtov2fH.js","assets/orbital-transfer-DQlSXPab.js","assets/orbitals-7BLVDvZI.js","assets/pathfinding-i-Fejt9F.js","assets/pendulum-wave-w65s9S1H.js","assets/phases-DsfP_LcD.js","assets/phyllotaxis-DsCyHUy_.js","assets/post-quantum-D_trdDYf.js","assets/power-grid-C_gskIzw.js","assets/primes-vnQVagl0.js","assets/projectile-CaqAnXlZ.js","assets/protein-folding-BYcwpJiF.js","assets/q-learning-CzJCsL3r.js","assets/quantum-Tp66tYso.js","assets/quantum-tunneling-BNuQPTqS.js","assets/qubit-COC3G027.js","assets/radio-BvgNZgZF.js","assets/radioactive-decay-DooA7eHw.js","assets/rainbows-DThufuRX.js","assets/red-blood-cells-BcdNFqgx.js","assets/refraction-B4JB0RDW.js","assets/relativity-BZO9WI0Q.js","assets/resonance-BYlubDU7.js","assets/ripple-tank-CpXnvnKi.js","assets/rsa-BexpgthU.js","assets/sandpile-DAbT5ki2.js","assets/schrodingers-cat-M_3NNFAc.js","assets/screens-BelbihV1.js","assets/seasons-C5qULt-A.js","assets/seismic-waves-DriGiGQm.js","assets/self-assembly-CnnGG3Y4.js","assets/semiconductors-CUmwUtIp.js","assets/sky-colour-DSJFFIh2.js","assets/small-world-C1VnomGI.js","assets/snowflakes-Bt-DJTmD.js","assets/sorting-DhlxpHnb.js","assets/spectra-DxMLqSZC.js","assets/standing-waves-C3eqiTnx.js","assets/star-life-BnZGEs9i.js","assets/tcp-udp-D-MccRvb.js","assets/teleportation-CRCoOVof.js","assets/tides-CNECIeI1.js","assets/tokamak-RPP2KxQD.js","assets/tokenizer-Bc2Efz5C.js","assets/tornado-BBWoTrS3.js","assets/traffic-CpBD8xqA.js","assets/transformer-CvH4VUQu.js","assets/tsp-8zvQp7DL.js","assets/turbines-7QsqVz9l.js","assets/turing-patterns-BTaGhUHn.js","assets/vision-H8WIVlVS.js","assets/white-blood-cells-Ck1plL-b.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"]; // eslint-disable-line no-undef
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

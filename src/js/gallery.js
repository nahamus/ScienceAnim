// The landing page (hero, shelves, field tiles, teachers) and the browse page (every card, with filters), sharing
// one set of simulation cards with real rendered thumbnails and live hover previews.

import { Runner } from './core/engine.js';
import { CATEGORIES, CATEGORY, ICONS } from './categories.js';
import { lessonHash, MAX_STEPS } from './lesson.js';
import { copyText } from './player.js';
import { START_HERE, NEW, FIELD_COVERS, HERO } from './sims/index.js';
import { recentVisits, clearVisits } from './recent.js';

/** "just now", "today", "yesterday", "3 days ago", "2 weeks ago", "4 months ago" for a time in ms. */
export function sinceLabel(t, now = Date.now()) {
  const day = 86400000;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  if (now - t < 60000) return 'just now';
  if (t >= midnight) return 'today';
  if (t >= midnight - day) return 'yesterday';
  const days = Math.ceil((midnight - t) / day);
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}

const THUMB_VERSION = 'v2';
const thumbCache = new Map();
const storeKey = (id) => `sa-thumb-${THUMB_VERSION}-${id}`;
function cachedThumb(id) {
  if (thumbCache.has(id)) return thumbCache.get(id);
  try {
    const v = localStorage.getItem(storeKey(id));
    if (v) thumbCache.set(id, v);
    return v;
  } catch {
    return null;
  }
}
let thumbQueue = [];
let thumbBusy = false;
let activeGallery = null;

// Thumbnails rendered at build time (tools/render-thumbs.mjs) live in thumbs/, listed with content
// hashes in thumbs/index.json. Without that manifest (dev server, tests) they render in the browser.
export const EXPORTING = typeof location !== 'undefined' && new URLSearchParams(location.search).has('export-thumbs');
let prebuilt = null;
function loadPrebuilt() {
  if (EXPORTING) return Promise.resolve(null);
  prebuilt ??= fetch(`${import.meta.env.BASE_URL}thumbs/index.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => j?.files || null)
    .catch(() => null);
  return prebuilt;
}

/** Render queued thumbnails one at a time, only while a gallery is on screen. */
async function pumpThumbs() {
  let g = activeGallery;
  const s = g && g.el.isConnected ? thumbQueue.shift() : null;
  if (!s) {
    thumbBusy = false;
    return;
  }
  let def = null;
  try {
    def = await s.load();
  } catch (err) {
    console.warn('could not load', s.id, err);
  }
  g = activeGallery;
  if (!g || !g.el.isConnected) {
    thumbQueue.unshift(s);
    thumbBusy = false;
    return;
  }
  const url = def && renderThumb(def);
  if (url) {
    thumbCache.set(s.id, url);
    try {
      localStorage.setItem(storeKey(s.id), url);
    } catch {
      /* storage full or blocked: keep the in-memory copy */
    }
    // a sim can have several pictures: a shelf card, a grid card, a field tile
    for (const img of g.el.querySelectorAll(`[data-id="${s.id}"] .thumb-img`)) {
      img.style.backgroundImage = `url(${url})`;
      img.classList.add('ready');
    }
  }
  setTimeout(pumpThumbs, 30);
}

// Age bands used for curriculum tags (a sim's `ages`), in order.
const AGE_BANDS = [
  { id: '11-14', from: 11, to: 14 },
  { id: '14-16', from: 14, to: 16 },
  { id: '16+', from: 16, to: Infinity },
];

/** "Ages 11–16", "Ages 14+" … from a sim's bands. */
export function agesLabel(ages) {
  const bands = AGE_BANDS.filter((b) => ages?.includes(b.id));
  if (!bands.length) return '';
  const from = bands[0].from, to = bands[bands.length - 1].to;
  return to === Infinity ? `Ages ${from}+` : `Ages ${from}–${to}`;
}

const session = {
  get: (k) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      sessionStorage.setItem(k, v);
    } catch {
      /* storage blocked: filters just won't be remembered */
    }
  },
};

export class Gallery {
  /**
   * Two pages share this class and its cards:
   * - 'home' (#/): the landing page. Hero with search, a "Start here" shelf, one tile per field, a "New"
   *   shelf and what teachers can do. About two dozen pictures instead of the whole library.
   * - 'browse' (#/browse?f=physics&q=orbit): every card, with field pills, age, search and the lesson
   *   builder. Field and search live in the address, so a field tile or a search lands on the right view
   *   and the back button returns to it.
   */
  constructor(root, sims, { mode = 'home', filter = 'all', query = '' } = {}) {
    this.sims = sims;
    this.mode = mode;
    this.byId = new Map(sims.map((s) => [s.id, s]));
    this.cards = []; // every simulation card on the page (shelves and grid)
    this.hash = '#/';
    const el = (this.el = document.createElement('div'));
    el.className = `gallery mode-${mode}`;
    el.innerHTML = `${mode === 'browse' ? this.browseHtml() : this.homeHtml()}
      <footer class="foot">
        <span>Built with plain JavaScript, Canvas and WebGL. Every frame is computed live.</span>
        <span>Tip: in a simulation, press <kbd>Space</kbd> to pause, <kbd>←</kbd>/<kbd>→</kbd> to change chapters, <kbd>H</kbd> to hide the interface.</span>
      </footer>`;
    root.appendChild(el);
    if (mode === 'browse') this.initBrowse(filter, query);
    else this.initHome();
    this.queueThumbs();
    // "/" jumps to the search box, as on many sites, unless you're already typing somewhere
    this.onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const input = el.querySelector('.search input');
      if (!input) return;
      e.preventDefault();
      input.focus();
      input.select();
    };
    addEventListener('keydown', this.onKey);
  }

  fields() {
    return CATEGORIES.map((c) => ({ ...c, count: this.sims.filter((s) => s.category === c.id).length })).filter((c) => c.count);
  }

  // ------------------------------------------------------------------ home
  homeHtml() {
    const n = this.sims.length;
    const fields = this.fields();
    const tile = (c) => `
      <a class="field-tile" href="#/browse?f=${c.id}" data-id="${FIELD_COVERS[c.id] || ''}" style="--c:${c.color}">
        <div class="thumb"><div class="thumb-img"></div></div>
        <div class="ft-body">
          <span class="ft-name"><i>${c.icon}</i>${c.name}</span>
          <span class="ft-count">${c.count} simulations</span>
          <span class="ft-about">${c.about || ''}</span>
        </div>
      </a>`;
    const teach = [
      [ICONS.book, 'Lessons', 'Pick simulations in the order you’ll teach them and share one link.'],
      [ICONS.print, 'Printable worksheets', 'The story, prediction questions and an answer key, from any simulation.'],
      [ICONS.code, 'Embeds', 'Put a simulation in a slide deck, class page or learning platform.'],
      [ICONS.offline, 'Works offline', 'After one visit the whole library works without a connection.'],
    ];
    return `
      <section class="hero">
        <div class="hero-inner">
          <div class="hero-text">
            <div class="brand"><span class="logo"></span>ScienceAnim</div>
            <h1>See how the universe <em>works</em>.</h1>
            <p>Cinematic, interactive simulations of the ideas behind science — from quantum particles to black holes,
            evolution to neural networks. Each one tells a short guided story, then lets you take the controls.</p>
            <div class="hero-cta">
              <form class="hero-search" role="search">
                <label class="search">${ICONS.search}<input type="search" name="q" placeholder="Search ${n} simulations…" aria-label="Search simulations"
                  role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="suggest-list" autocomplete="off" spellcheck="false"><kbd class="slash" title="Press / to search">/</kbd></label>
                <ul class="suggest" id="suggest-list" role="listbox" aria-label="Suggestions" hidden></ul>
              </form>
              <button class="btn" data-hero="random" title="Open a random simulation">Surprise me</button>
            </div>
            <div class="hero-meta">
              <span><b>${n}</b> simulations</span>
              <span><b>${fields.length}</b> fields of STEM</span>
              <span><b>100%</b> real-time, in your browser</span>
            </div>
          </div>
          <figure class="hero-stage">
            <a class="hs-screen"><div class="thumb-img"></div><div class="hs-live"></div></a>
            <figcaption>
              <span class="hs-field"></span>
              <a class="hs-title"></a>
              <button class="icon-btn sm hs-next" title="Show another simulation" aria-label="Show another simulation">${ICONS.shuffle}</button>
            </figcaption>
          </figure>
        </div>
      </section>
      <div class="home-body">
        <div data-slot="start"></div>
        <section class="home-sec" aria-labelledby="fields-h">
          <header class="sec-head"><h2 id="fields-h">Explore by field</h2><a class="more" href="#/browse">Browse all ${n} ${ICONS.next}</a></header>
          <div class="field-grid">${fields.map(tile).join('')}</div>
        </section>
        <div data-slot="new"></div>
        <section class="teach" aria-labelledby="teach-h">
          <div class="teach-intro">
            <h2 id="teach-h">For teachers</h2>
            <p>Every simulation is ready for class, tagged by age and topic, with nothing to install or sign up for.</p>
            <a class="btn primary" href="#/browse" data-teach="lesson">${ICONS.book}<span>Make a lesson</span></a>
          </div>
          <ul class="teach-list">
            ${teach.map(([icon, title, text]) => `<li><i>${icon}</i><b>${title}</b><span>${text}</span></li>`).join('')}
          </ul>
        </section>
      </div>`;
  }

  initHome() {
    const el = this.el;
    el.querySelector('[data-slot=start]').replaceWith(this.shelf('Start here', 'A favourite from six different fields', START_HERE));
    const resume = this.continueShelf();
    if (resume) el.querySelector('.home-body').prepend(resume);
    el.querySelector('[data-slot=new]').replaceWith(this.shelf('New', 'The latest simulations', NEW));
    this.suggest = new Suggest(el.querySelector('.hero-search'), this.sims);
    el.querySelector('[data-hero=random]').addEventListener('click', () => {
      location.hash = `#/sim/${this.sims[Math.floor(Math.random() * this.sims.length)].id}`;
    });
    // "Make a lesson" opens the browse page with the lesson builder already open
    el.querySelector('[data-teach=lesson]').addEventListener('click', () => session.set('sa-picking', '1'));
    for (const t of el.querySelectorAll('.field-tile')) {
      const cached = t.dataset.id && cachedThumb(t.dataset.id);
      if (cached) t.querySelector('.thumb-img').style.backgroundImage = `url(${cached})`;
    }
    this.hero = new HeroStage(el.querySelector('.hero-stage'), this.byId);
  }

  /**
   * "Continue where you left off": the simulations this browser opened lately, each opening on the
   * chapter it was on. Only for returning visitors; null when there's nothing to continue.
   */
  continueShelf() {
    const visits = recentVisits().filter((v) => this.byId.has(v.id));
    if (!visits.length) return null;
    const sec = document.createElement('section');
    sec.className = 'shelf home-sec continue';
    sec.setAttribute('aria-label', 'Continue where you left off');
    sec.innerHTML = `<header class="sec-head"><h2>Continue where you left off</h2>
      <button class="more" data-act="forget" title="Forget the simulations you opened on this device">Clear</button></header>
      <div class="shelf-row"></div>`;
    const row = sec.querySelector('.shelf-row');
    const cards = visits.map((v, i) => {
      const c = this.card(this.byId.get(v.id), v);
      c.style.setProperty('--i', i);
      row.appendChild(c);
      return c;
    });
    this.cards.push(...cards);
    sec.querySelector('[data-act=forget]').addEventListener('click', () => {
      clearVisits();
      cards.forEach((c) => this.stopPreview(c));
      this.cards = this.cards.filter((c) => !cards.includes(c));
      sec.remove();
    });
    return sec;
  }

  /** A titled row of cards that scrolls sideways. */
  shelf(title, sub, ids) {
    const sec = document.createElement('section');
    sec.className = 'shelf home-sec';
    sec.setAttribute('aria-label', title);
    sec.innerHTML = `<header class="sec-head"><h2>${title}</h2><p>${sub}</p></header><div class="shelf-row"></div>`;
    const row = sec.querySelector('.shelf-row');
    ids
      .map((id) => this.byId.get(id))
      .filter(Boolean)
      .forEach((s, i) => {
        const c = this.card(s);
        c.style.setProperty('--i', i);
        row.appendChild(c);
        this.cards.push(c);
      });
    return sec;
  }

  // ------------------------------------------------------------------ browse
  browseHtml() {
    const fields = this.fields();
    return `
      <header class="browse-top">
        <a class="brand" href="#/" title="Home"><span class="logo"></span>ScienceAnim</a>
        <h1 class="browse-title"></h1>
        <p class="browse-sub"></p>
      </header>
      <section class="browse">
        <div class="filters">
          <!-- tools come first: on phones they are the sticky row and the pills scroll away below them -->
          <div class="tools">
            <label class="age">
              <select aria-label="Age range">
                <option value="all">All ages</option>
                ${AGE_BANDS.map((b) => `<option value="${b.id}">Ages ${b.id.replace('-', '–')}</option>`).join('')}
              </select>
            </label>
            <label class="search">${ICONS.search}<input type="search" placeholder="Search topics…" aria-label="Search simulations"><kbd class="slash" title="Press / to search">/</kbd></label>
            <button class="btn lesson-toggle" aria-pressed="false" aria-label="Make a lesson" title="Pick simulations to teach in order, then share one link">${ICONS.book}<span>Make a lesson</span></button>
          </div>
          <div class="pills">
            <button data-f="all">All <small>${this.sims.length}</small></button>
            ${fields.map((c) => `<button data-f="${c.id}" style="--c:${c.color}"><i>${c.icon}</i>${c.name} <small>${c.count}</small></button>`).join('')}
          </div>
        </div>
        <div class="grid"></div>
        <p class="empty" hidden>No simulations match those filters.</p>
      </section>
      <div class="lesson-tray" role="region" aria-label="Lesson builder" hidden>
        <div class="lt-head">
          <input class="lt-title" placeholder="Lesson title (optional)" maxlength="80" aria-label="Lesson title">
          <button class="icon-btn" data-lt="close" title="Close the lesson builder">${ICONS.close}</button>
        </div>
        <ol class="lt-items"></ol>
        <p class="lt-empty">Tap simulations to add them, in the order you’ll teach them (up to ${MAX_STEPS}).</p>
        <div class="lt-acts">
          <button class="btn" data-lt="clear">Clear</button>
          <button class="btn" data-lt="copy">${ICONS.link}<span>Copy lesson link</span></button>
          <a class="btn primary" data-lt="start">Start lesson ${ICONS.next}</a>
        </div>
      </div>`;
  }

  initBrowse(filter, query) {
    const el = this.el;
    this.filter = CATEGORY[filter] ? filter : 'all';
    this.rawQuery = query;
    this.query = query.trim().toLowerCase();
    this.age = session.get('sa-age') || 'all';
    if (this.age !== 'all' && !AGE_BANDS.some((b) => b.id === this.age)) this.age = 'all';

    this.grid = el.querySelector('.grid');
    this.gridCards = this.sims.map((s) => this.card(s));
    this.gridCards.forEach((c) => this.grid.appendChild(c));
    this.cards.push(...this.gridCards);

    el.querySelectorAll('.pills button').forEach((b) =>
      b.addEventListener('click', () => {
        this.filter = b.dataset.f;
        this.apply();
      }),
    );
    const age = el.querySelector('.age select');
    age.value = this.age;
    age.addEventListener('change', () => {
      this.age = age.value;
      session.set('sa-age', this.age);
      this.apply();
    });
    const search = el.querySelector('.search input');
    search.value = query;
    search.addEventListener('input', () => {
      this.rawQuery = search.value;
      this.query = search.value.trim().toLowerCase();
      this.apply();
    });
    this.apply();
    this.initLesson();
  }

  /** A simulation's card. With `visit` (from recent.js) it resumes: opens on that chapter and shows progress. */
  card(s, visit = null) {
    const cat = CATEGORY[s.category];
    const a = document.createElement('a');
    a.className = 'card';
    a.href = `#/sim/${s.id}`;
    a.style.setProperty('--c', cat.color);
    a.dataset.id = s.id;
    let foot = s.topics?.length ? `<p class="topics">${s.topics.join(' · ')}</p>` : '';
    let progress = '';
    if (visit) {
      const finished = visit.of > 0 && visit.ch >= visit.of - 1;
      // a finished story starts again from the top; otherwise pick up on the chapter it was on
      if (visit.of > 0 && visit.ch > 0 && !finished) a.setAttribute('href', `#/sim/${s.id}?ch=${visit.ch + 1}`);
      const where = !visit.of ? 'Opened' : finished ? 'Finished' : `Chapter ${visit.ch + 1} of ${visit.of}`;
      foot = `<p class="topics resume-note">${where} · ${sinceLabel(visit.t)}</p>`;
      if (visit.of) progress = `<span class="progress" style="--p:${((visit.ch + 1) / visit.of).toFixed(3)}"></span>`;
      a.classList.add('resume');
    }
    // ages, and how long the story is (a resume card already says "Chapter 3 of 6")
    const length = !visit && s.chapters ? `${s.chapters} chapter${s.chapters === 1 ? '' : 's'}` : '';
    const extra = [agesLabel(s.ages), length].filter(Boolean).join(' · ');
    a.innerHTML = `
      <div class="thumb"><div class="thumb-img"></div><div class="thumb-live"></div><span class="play">${ICONS.play}</span><span class="pick" aria-hidden="true"></span>${NEW.includes(s.id) && !visit ? '<span class="new-tag">New</span>' : ''}${progress}</div>
      <div class="meta">
        <span class="cat"><span class="cat-field"><i>${cat.icon}</i>${cat.name}</span>${extra ? `<em>${extra}</em>` : ''}</span>
        <h3>${s.title}</h3>
        <p>${s.tagline || ''}</p>
        ${foot}
      </div>`;
    const cached = cachedThumb(s.id);
    if (cached) a.querySelector('.thumb-img').style.backgroundImage = `url(${cached})`;
    a.addEventListener('click', (e) => {
      if (!this.picking) return;
      e.preventDefault(); // building a lesson: a card adds or removes itself instead of opening
      this.togglePick(s.id);
    });
    let timer;
    const warm = () => s.load().catch(() => {});
    a.addEventListener('pointerdown', warm);
    a.addEventListener('focus', warm);
    a.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      warm();
      timer = setTimeout(() => this.preview(a, s), 280);
    });
    a.addEventListener('pointerleave', () => {
      clearTimeout(timer);
      this.stopPreview(a);
    });
    return a;
  }

  // ------------------------------------------------------------------ lesson builder
  initLesson() {
    let saved = null;
    try {
      saved = JSON.parse(session.get('sa-lesson'));
    } catch {
      /* none yet */
    }
    const known = new Set(this.sims.map((s) => s.id));
    this.plan = { title: String(saved?.title || ''), ids: (saved?.ids || []).filter((id) => known.has(id)) };
    const $ = (q) => this.el.querySelector(q);
    this.tray = $('.lesson-tray');
    $('.lesson-toggle').addEventListener('click', () => this.setPicking(!this.picking));
    $('[data-lt=close]').addEventListener('click', () => this.setPicking(false));
    $('[data-lt=clear]').addEventListener('click', () => {
      this.plan.ids = [];
      this.saveLesson();
    });
    const title = $('.lt-title');
    title.value = this.plan.title;
    title.addEventListener('input', () => {
      this.plan.title = title.value;
      this.saveLesson();
    });
    $('[data-lt=copy]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const url = location.origin + location.pathname.replace(/[^/]*$/, '') + lessonHash(this.plan);
      const ok = await copyText(url);
      btn.querySelector('span').textContent = ok ? 'Link copied' : 'Copy failed';
      setTimeout(() => (btn.querySelector('span').textContent = 'Copy lesson link'), 1800);
    });
    this.tray.querySelector('.lt-items').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const k = +b.closest('li').dataset.k;
      if (b.dataset.do === 'rm') this.plan.ids.splice(k, 1);
      else if (b.dataset.do === 'up' && k > 0) this.plan.ids.splice(k - 1, 2, this.plan.ids[k], this.plan.ids[k - 1]);
      this.saveLesson();
    });
    this.setPicking(session.get('sa-picking') === '1');
  }

  setPicking(on) {
    this.picking = on;
    session.set('sa-picking', on ? '1' : '0');
    this.el.classList.toggle('picking', on);
    this.tray.hidden = !on;
    const t = this.el.querySelector('.lesson-toggle');
    t.setAttribute('aria-pressed', String(on));
    t.classList.toggle('on', on);
    this.renderLesson();
  }

  togglePick(id) {
    const k = this.plan.ids.indexOf(id);
    if (k >= 0) this.plan.ids.splice(k, 1);
    else if (this.plan.ids.length < MAX_STEPS) this.plan.ids.push(id);
    this.saveLesson();
  }

  saveLesson() {
    session.set('sa-lesson', JSON.stringify(this.plan));
    this.renderLesson();
  }

  renderLesson() {
    const { ids } = this.plan;
    this.cards.forEach((c) => {
      const k = ids.indexOf(c.dataset.id);
      c.classList.toggle('picked', k >= 0);
      c.querySelector('.pick').textContent = k >= 0 ? k + 1 : '+';
    });
    const byId = (id) => this.sims.find((s) => s.id === id);
    this.tray.querySelector('.lt-items').innerHTML = ids
      .map(
        (id, k) => `<li data-k="${k}"><b>${k + 1}</b><span>${byId(id).title}</span>
          ${k ? `<button data-do="up" title="Move earlier" aria-label="Move ${byId(id).title} earlier">${ICONS.prev}</button>` : ''}
          <button data-do="rm" title="Remove" aria-label="Remove ${byId(id).title}">${ICONS.close}</button></li>`,
      )
      .join('');
    this.tray.querySelector('.lt-empty').hidden = ids.length > 0;
    this.tray.classList.toggle('has-items', ids.length > 0);
    const start = this.tray.querySelector('[data-lt=start]');
    if (ids.length) start.href = lessonHash(this.plan);
    else start.removeAttribute('href');
    this.tray.querySelector('[data-lt=copy]').disabled = !ids.length;
  }

  async preview(card, entry) {
    this.stopPreview(card);
    const token = (card._previewToken = {});
    let s;
    try {
      s = await entry.load();
    } catch {
      return;
    }
    if (card._previewToken !== token || !card.matches(':hover') || !this.el.isConnected) return;
    const host = card.querySelector('.thumb-live');
    try {
      const r = new Runner(host, s, { interactive: false, thumbnail: true, maxDpr: 1.5 });
      // open on the still image's chapter, so the card doesn't jump to a different scene on hover. Most sims
      // fast-forward to the very frame within 40 ms; heavy ones (fluids, long trails) start partway through it.
      warmUp(r, s, 40);
      r.start();
      card._runner = r;
      card.classList.add('live');
    } catch (err) {
      console.warn(err);
    }
  }

  stopPreview(card) {
    card._previewToken = null;
    card.classList.remove('live');
    if (card._runner) {
      const r = card._runner;
      card._runner = null;
      setTimeout(() => r.destroy(), 250);
    }
  }

  /** Browse page: show the cards that match, and keep the title and the address in step. */
  apply() {
    const forAge = (s) => this.age === 'all' || !!s.ages?.includes(this.age);
    // pill counts follow the age filter, so each pill says how many it will show
    this.el.querySelectorAll('.pills button').forEach((b) => {
      b.classList.toggle('on', b.dataset.f === this.filter);
      b.setAttribute('aria-pressed', String(b.dataset.f === this.filter));
      const n = this.sims.filter((s) => forAge(s) && (b.dataset.f === 'all' || s.category === b.dataset.f)).length;
      b.querySelector('small').textContent = n;
    });
    // with a search, the best matches come first (CSS order, so the cards stay put in the page);
    // without one, the usual order
    const matches = [];
    this.gridCards.forEach((c, i) => {
      const s = this.sims[i];
      const score = (this.filter === 'all' || s.category === this.filter) && forAge(s) ? searchScore(s, this.query) : 0;
      c.hidden = !score;
      if (score) matches.push({ c, i, score });
    });
    if (this.query) matches.sort((a, b) => b.score - a.score || a.i - b.i);
    matches.forEach(({ c }, k) => {
      c.style.setProperty('--i', k);
      c.style.order = this.query ? k : '';
    });
    const shown = matches.length;
    this.el.querySelector('.empty').hidden = shown > 0;

    const field = CATEGORY[this.filter];
    this.el.querySelector('.browse-title').textContent = field ? field.name : 'All simulations';
    this.el.querySelector('.browse-sub').textContent =
      `${shown} simulation${shown === 1 ? '' : 's'}` + (this.query ? ` matching “${this.rawQuery.trim()}”` : field?.about ? ` · ${field.about}` : '');
    this.el.style.setProperty('--c', field?.color || 'var(--accent)');
    // a page of one field: every card naming that field again is just noise
    this.el.classList.toggle('one-field', !!field);
    this.syncPills(true);
    document.title = `${field ? field.name : 'All simulations'} · ScienceAnim`;

    // the address describes the view without adding history entries for every pill or keystroke
    const p = new URLSearchParams();
    if (this.filter !== 'all') p.set('f', this.filter);
    if (this.rawQuery.trim()) p.set('q', this.rawQuery.trim());
    this.hash = `#/browse${String(p) ? `?${p}` : ''}`;
    if (location.hash !== this.hash) history.replaceState(null, '', this.hash);
  }

  /**
   * The field pills are one row that scrolls sideways. Fade whichever edge has more pills past it,
   * and (when the field changes) bring the selected pill into view.
   */
  syncPills(reveal = false) {
    const pills = this.el.querySelector('.pills');
    if (!pills) return;
    if (!this.pillsBound) {
      this.pillsBound = true;
      pills.addEventListener('scroll', () => this.syncPills(), { passive: true });
      this.pillsRO = new ResizeObserver(() => this.syncPills());
      this.pillsRO.observe(pills);
      // the web font widens every pill once it loads, which can push the selected one out of view again
      document.fonts?.ready.then(() => {
        this.pillShown = null;
        if (this.el.isConnected) this.syncPills(true);
      });
    }
    const on = pills.querySelector('.on');
    if (reveal && on && on.dataset.f !== this.pillShown) {
      this.pillShown = on.dataset.f;
      const pr = pills.getBoundingClientRect(), br = on.getBoundingClientRect();
      if (br.left < pr.left || br.right > pr.right) pills.scrollLeft += br.left - pr.left - 24;
    }
    pills.classList.toggle('more-left', pills.scrollLeft > 2);
    pills.classList.toggle('more-right', pills.scrollLeft + pills.clientWidth < pills.scrollWidth - 2);
  }

  async queueThumbs() {
    activeGallery = this;
    if (EXPORTING) return;
    const files = await loadPrebuilt();
    if (activeGallery !== this) return;
    const startPump = () => {
      if (!thumbBusy && thumbQueue.length) {
        thumbBusy = true;
        setTimeout(pumpThumbs, 150);
      }
    };
    // anything with a picture: cards and field tiles. One sim can have several (a shelf card, a grid card).
    const holders = [...this.el.querySelectorAll('.card, .field-tile')].filter((h) => this.byId.has(h.dataset.id));
    const prebuiltFor = (s) => files?.[s.id];
    const fetched = new Set();
    const fetchThumb = (s) => {
      if (fetched.has(s.id)) return;
      fetched.add(s.id);
      const img = new Image();
      img.onload = () => {
        for (const h of holders) {
          if (h.dataset.id !== s.id) continue;
          const el = h.querySelector('.thumb-img');
          el.style.backgroundImage = `url(${img.src})`;
          el.classList.add('ready');
        }
      };
      img.onerror = () => {
        // missing from this deploy: render it here instead
        if (!cachedThumb(s.id)) thumbQueue.unshift(s);
        startPump();
      };
      img.src = `${import.meta.env.BASE_URL}thumbs/${prebuiltFor(s)}`;
    };
    // Fetch each image only as its card nears the screen: the first screenful arrives at once and the
    // rest of the library costs nothing until someone scrolls (or filters) to it.
    const lazy = typeof IntersectionObserver !== 'undefined';
    if (lazy) {
      this.thumbObserver = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            this.thumbObserver.unobserve(e.target);
            fetchThumb(this.byId.get(e.target.dataset.id));
          }
        },
        { rootMargin: '800px 0px' },
      );
    }
    for (const h of holders) {
      const s = this.byId.get(h.dataset.id);
      if (!prebuiltFor(s)) continue;
      if (lazy) this.thumbObserver.observe(h);
      else fetchThumb(s);
    }
    // the rest render here, in page order with visible ones first, so what's on screen fills in first
    const order = [];
    for (const h of [...holders.filter((h) => !h.hidden), ...holders.filter((h) => h.hidden)]) {
      const s = this.byId.get(h.dataset.id);
      if (!order.includes(s) && !prebuiltFor(s) && !cachedThumb(s.id)) order.push(s);
    }
    thumbQueue = order;
    startPump();
  }

  destroy() {
    if (activeGallery === this) activeGallery = null;
    this.thumbObserver?.disconnect();
    this.pillsRO?.disconnect();
    this.hero?.destroy();
    removeEventListener('keydown', this.onKey);
    this.cards.forEach((c) => this.stopPreview(c));
    this.el.remove();
  }
}

/**
 * Set a runner up at its thumbnail scene: the sim's thumbChapter, advanced thumbFrames − 1 frames without
 * drawing (the caller draws the last one). With budgetMs, stop early once that much time has gone, so a
 * hover preview never stalls the page on a heavy simulation.
 */
function warmUp(r, s, budgetMs = Infinity) {
  const ch = s.story?.[s.thumbChapter ?? 0];
  if (ch) {
    r.applyParams(ch.params, 0);
    ch.enter?.(r.sim, r);
  }
  const frames = s.thumbFrames ?? 150;
  const until = performance.now() + budgetMs;
  for (let i = 0; i < frames - 1; i++) {
    r.time += 1 / 60;
    r.sim.update?.(1 / 60);
    r.frame++;
    if (performance.now() > until) break;
  }
}

/** Run a simulation off-screen for a moment and snapshot it. */
export function renderThumb(s, width = 560, height = 350) {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-9999px;top:0;width:${width}px;height:${height}px;pointer-events:none`;
  document.body.appendChild(host);
  let r;
  try {
    r = new Runner(host, s, { width, height, interactive: false, thumbnail: true, maxDpr: 1, preserve: true });
    warmUp(r, s);
    r.step(1 / 60);
    return r.canvas.toDataURL('image/jpeg', 0.84);
  } catch (err) {
    console.warn('thumbnail failed for', s.id, err);
    return null;
  } finally {
    r?.destroy();
    host.remove();
  }
}

/**
 * How well a simulation matches a search, 0 for no match. Every word must appear somewhere; where it
 * appears decides the weight: the title counts most, then keywords and topics, the field, the text.
 */
export function searchScore(s, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const title = s.title.toLowerCase();
  const tags = [...(s.keywords || []), ...(s.topics || [])].join(' ').toLowerCase();
  const field = CATEGORY[s.category]?.name.toLowerCase() || '';
  const text = `${s.tagline || ''} ${s.blurb || ''}`.toLowerCase();
  let score = 0;
  for (const w of words) {
    const wordStart = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    let best = 0;
    if (wordStart.test(title)) best = 100;
    else if (title.includes(w)) best = 60;
    else if (tags.includes(w)) best = 40;
    else if (field.includes(w)) best = 25;
    else if (text.includes(w)) best = 10;
    if (!best) return 0;
    score += best;
  }
  return score;
}

/** Address of a simulation's prebuilt thumbnail, or one rendered here earlier, or null. */
async function thumbUrl(id) {
  const files = await loadPrebuilt();
  if (files?.[id]) return `${import.meta.env.BASE_URL}thumbs/${files[id]}`;
  return cachedThumb(id);
}

/**
 * Search suggestions under the landing page's search box (the ARIA combobox pattern): the best five
 * matches as you type, then "all results". Arrow keys move through them, Enter opens the highlighted
 * one or, with none highlighted, the browse page with every result; Escape closes the list.
 */
class Suggest {
  constructor(form, sims) {
    this.form = form;
    this.sims = sims;
    this.input = form.querySelector('input');
    this.list = form.querySelector('.suggest');
    this.items = [];
    this.active = -1;
    this.input.addEventListener('input', () => this.update());
    this.input.addEventListener('focus', () => this.update());
    this.input.addEventListener('keydown', (e) => this.key(e));
    // clicking an option must not blur the input first, or the list would close under the pointer
    this.list.addEventListener('pointerdown', (e) => e.preventDefault());
    // options are plain elements (a link inside an option is a control inside a control): a click opens it
    this.list.addEventListener('click', (e) => {
      const li = e.target.closest('[role=option]');
      if (li) this.go(this.items[+li.id.slice(3)].href);
    });
    this.input.addEventListener('blur', () => this.close());
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.go(this.items[this.active]?.href || this.resultsHref());
    });
  }

  resultsHref() {
    const q = this.input.value.trim();
    return q ? `#/browse?q=${encodeURIComponent(q)}` : '#/browse';
  }

  update() {
    const q = this.input.value.trim();
    if (!q) return this.close();
    const ranked = this.sims
      .map((s, i) => ({ s, i, score: searchScore(s, q) }))
      .filter((r) => r.score)
      .sort((a, b) => b.score - a.score || a.i - b.i);
    const top = ranked.slice(0, 5);
    const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    this.items = [
      ...top.map(({ s }) => ({ href: `#/sim/${s.id}`, id: s.id })),
      { href: this.resultsHref(), all: true },
    ];
    this.list.innerHTML =
      top
        .map(({ s }, k) => {
          const cat = CATEGORY[s.category];
          return `<li role="option" id="sg-${k}" aria-selected="false" style="--c:${cat.color}">
            <span class="sg-row"><span class="sg-thumb" data-id="${s.id}"></span>
            <span class="sg-text"><b>${s.title}</b><small><i>${cat.icon}</i>${cat.name} · ${s.tagline || ''}</small></span></span></li>`;
        })
        .join('') +
      `<li role="option" id="sg-${top.length}" aria-selected="false" class="sg-all"><span class="sg-row">${
        ranked.length ? `See all ${ranked.length} result${ranked.length === 1 ? '' : 's'} for “${esc(q)}”` : `No simulations match “${esc(q)}”. Browse all`
      } ${ICONS.next}</span></li>`;
    for (const t of this.list.querySelectorAll('.sg-thumb'))
      thumbUrl(t.dataset.id).then((url) => url && (t.style.backgroundImage = `url(${url})`));
    this.list.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
    this.setActive(-1);
  }

  setActive(k) {
    this.active = k;
    this.list.querySelectorAll('[role=option]').forEach((li, i) => li.setAttribute('aria-selected', String(i === k)));
    if (k >= 0) this.input.setAttribute('aria-activedescendant', `sg-${k}`);
    else this.input.removeAttribute('aria-activedescendant');
  }

  key(e) {
    const open = !this.list.hidden;
    const n = this.items.length;
    if (e.key === 'ArrowDown' && open) this.setActive((this.active + 1) % n);
    else if (e.key === 'ArrowUp' && open) this.setActive(this.active <= 0 ? n - 1 : this.active - 1);
    else if (e.key === 'Escape' && open) this.close();
    else return;
    e.preventDefault();
  }

  go(href) {
    this.close();
    location.hash = href;
  }

  close() {
    this.list.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.setActive(-1);
  }
}

/**
 * The landing page's live simulation: one of HERO, at random, running in a frame beside the headline.
 * Until it starts (and for anyone who asks for reduced motion) its thumbnail stands in. It only runs
 * while the frame is on screen, so scrolling down the page, or leaving the tab, costs nothing.
 */
class HeroStage {
  constructor(fig, byId) {
    this.fig = fig;
    this.ids = HERO.filter((id) => byId.has(id));
    this.byId = byId;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.visible = true;
    this.k = Math.floor(Math.random() * this.ids.length);
    fig.querySelector('.hs-next').addEventListener('click', () => this.show(this.k + 1));
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (!this.runner) return;
        if (this.visible) this.runner.start();
        else this.runner.stop();
      });
      this.io.observe(fig);
    }
    if (this.ids.length) this.show(this.k);
    else fig.hidden = true;
  }

  async show(k) {
    this.k = (k + this.ids.length) % this.ids.length;
    const entry = this.byId.get(this.ids[this.k]);
    const token = (this.token = {});
    const cat = CATEGORY[entry.category];
    const fig = this.fig;
    fig.style.setProperty('--c', cat.color);
    for (const a of fig.querySelectorAll('.hs-screen, .hs-title')) a.href = `#/sim/${entry.id}`;
    fig.querySelector('.hs-screen').setAttribute('aria-label', `Open ${entry.title}`);
    fig.querySelector('.hs-title').textContent = entry.title;
    fig.querySelector('.hs-field').innerHTML = `<i>${cat.icon}</i>${cat.name}`;
    const img = fig.querySelector('.thumb-img');
    img.style.backgroundImage = '';
    thumbUrl(entry.id).then((url) => token === this.token && url && (img.style.backgroundImage = `url(${url})`));

    fig.classList.remove('live');
    const old = this.runner;
    this.runner = null;
    if (old) setTimeout(() => old.destroy(), 300); // after the fade back to the still
    if (this.still || EXPORTING) return;
    let def;
    try {
      def = await entry.load();
    } catch {
      return; // offline and not cached: the still stays
    }
    if (token !== this.token || !fig.isConnected) return;
    try {
      const r = new Runner(fig.querySelector('.hs-live'), def, { interactive: false, thumbnail: true, maxDpr: 1.5 });
      warmUp(r, def, 60);
      r.step(1 / 60);
      this.runner = r;
      if (this.visible) r.start();
      fig.classList.add('live');
    } catch (err) {
      console.warn('hero simulation failed', err);
    }
  }

  destroy() {
    this.token = null;
    this.io?.disconnect();
    this.runner?.destroy();
  }
}

// Opens every simulation, plays its story forwards and backwards, pokes every control and the
// stage, and fails on any uncaught error, console error or (on phones) sideways page scroll.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { readSimMeta } from '../tools/sim-manifest.js';

const SIMS_DIR = 'src/js/sims';
const SIMS = readdirSync(SIMS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(join(SIMS_DIR, d.name)).map((f) => readSimMeta(join(SIMS_DIR, d.name, f))));

const isLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url);

/** Collect everything that should never happen while a simulation runs. */
async function watchErrors(page) {
  const errors = [];
  // web fonts are the only third-party requests; skip them so results don't depend on the network
  await page.route((url) => !isLocal(url.href), (route) => route.abort());
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    const thirdParty = /Failed to load resource/.test(m.text()) && !isLocal(m.location().url);
    if (m.type() === 'error' && !thirdParty) errors.push(`console.error: ${m.text()}`);
    if (m.type() === 'warning' && /failed|could not/i.test(m.text())) errors.push(`console.warn: ${m.text()}`);
  });
  return errors;
}

const frames = (page, n = 2) =>
  page.evaluate((n) => new Promise((r) => {
    const step = () => (--n <= 0 ? r() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);

test.describe('gallery', () => {
  test('lists every simulation and renders its thumbnail', async ({ page }) => {
    // thumbnails render one after another, so the time needed grows with the number of simulations
    test.setTimeout(60_000 + SIMS.length * 1_500);
    const errors = await watchErrors(page);
    await page.goto('./#/browse');
    await expect(page.locator('.grid .card')).toHaveCount(SIMS.length);
    await expect(page.locator('.pills button[data-f=all] small')).toHaveText(String(SIMS.length));
    // thumbnails render one at a time in the background
    await expect(page.locator('.grid .thumb-img.ready')).toHaveCount(SIMS.length, { timeout: Math.max(75_000, SIMS.length * 1_200) });
    if (test.info().project.name === 'phone') {
      // the filter bar's pill row scrolls inside the screen; it must never widen the page
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, 'gallery scrolls sideways').toBeLessThanOrEqual(1);
    }
    for (const f of await page.locator('.pills button').all()) {
      await f.dispatchEvent('click'); // the pill row scrolls sideways on phones
      await expect(page.locator('.grid .card:not([hidden])')).toHaveCount(+(await f.locator('small').innerText()));
    }
    expect(errors).toEqual([]);
  });

  test('uses thumbnails rendered at build time, and renders any that are missing', async ({ page }) => {
    test.setTimeout(60_000 + SIMS.length * 1_500);
    // the test build has no thumbs/ folder, so serve a manifest: one image present, one missing
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    const [have, missing] = SIMS;
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.route('**/thumbs/index.json', (r) => r.fulfill({ json: { files: { [have.id]: 'have.png?v=1', [missing.id]: 'missing.jpg?v=1' } } }));
    await page.route('**/thumbs/have.png*', (r) => r.fulfill({ body: png, contentType: 'image/png' }));
    await page.route('**/thumbs/missing.jpg*', (r) => r.fulfill({ status: 404 }));
    await page.goto('./#/browse');
    const img = (id) => page.locator(`.grid .card[data-id="${id}"] .thumb-img`);
    await img(have.id).scrollIntoViewIfNeeded(); // images load as their cards come near the screen
    await expect(img(have.id)).toHaveClass(/ready/);
    expect(await img(have.id).getAttribute('style')).toContain('thumbs/have.png');
    await img(missing.id).scrollIntoViewIfNeeded();
    await expect(img(missing.id)).toHaveClass(/ready/, { timeout: Math.max(75_000, SIMS.length * 1_200) }); // rendered live instead
    expect(await img(missing.id).getAttribute('style')).toContain('data:image/jpeg');
  });

  test('fetches thumbnails only as their cards come near the screen', async ({ page }) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    const asked = new Set();
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.route('**/thumbs/index.json', (r) => r.fulfill({ json: { files: Object.fromEntries(SIMS.map((s) => [s.id, `${s.id}.png?v=1`])) } }));
    await page.route('**/thumbs/*.png*', (r) => {
      asked.add(new URL(r.request().url()).pathname.split('/').pop().replace('.png', ''));
      return r.fulfill({ body: png, contentType: 'image/png' });
    });
    await page.goto('./#/browse');
    // the first card is on screen; the grid's last one is far below
    await expect(page.locator('.card').first().locator('.thumb-img')).toHaveClass(/ready/);
    const last = await page.locator('.grid .card').last().getAttribute('data-id');
    expect(asked.size).toBeLessThan(SIMS.length / 2); // most of the library has not been downloaded
    expect(asked.has(last)).toBe(false);
    await page.locator(`.grid .card[data-id="${last}"]`).scrollIntoViewIfNeeded();
    await expect(page.locator(`.grid .card[data-id="${last}"] .thumb-img`)).toHaveClass(/ready/);
  });

  test('every simulation has curriculum tags', () => {
    const bands = ['11-14', '14-16', '16+'];
    for (const s of SIMS) {
      expect(s.ages?.length, `${s.id} ages`).toBeGreaterThan(0);
      expect(s.ages.every((a) => bands.includes(a)), `${s.id} ages ${s.ages}`).toBe(true);
      expect(s.topics?.length, `${s.id} topics`).toBeGreaterThan(0);
      expect(s.chapters, `${s.id} story length (an inline story array)`).toBeGreaterThan(0);
    }
  });

  test('filters by age range and finds topics', async ({ page }) => {
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.goto('./#/browse');
    const shown = page.locator('.grid .card:not([hidden])');
    for (const band of ['11-14', '14-16', '16+']) {
      await page.locator('.age select').selectOption(band);
      const want = SIMS.filter((s) => s.ages.includes(band)).length;
      await expect(shown).toHaveCount(want);
      await expect(page.locator('.pills button[data-f=all] small')).toHaveText(String(want));
    }
    // the choice survives a trip into a simulation and back
    await shown.first().dispatchEvent('click'); // cards can sit under the sticky filter bar on phones
    await page.locator('.player').waitFor();
    await page.goBack();
    await expect(page.locator('.age select')).toHaveValue('16+');

    await page.locator('.age select').selectOption('all');
    await page.locator('.search input').fill('algorithms');
    await expect(shown).toHaveCount(SIMS.filter((s) => s.topics.includes('Algorithms')).length);
    await expect(shown.first().locator('.topics')).toContainText('Algorithms');
  });

  test('the landing page shows a few picks and a door per field, not the whole library', async ({ page }) => {
    // the lists live in the sim registry, which only Vite can load: read them from its source
    const registry = readFileSync('src/js/sims/index.js', 'utf8');
    const list = (name) => JSON.parse(registry.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))[1].replaceAll("'", '"'));
    const startHere = list('START_HERE'), fresh = list('NEW');
    const covers = [...registry.match(/export const FIELD_COVERS = \{([^}]*)\}/)[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]);
    const ids = new Set(SIMS.map((s) => s.id));
    for (const id of [...startHere, ...fresh, ...covers]) expect(ids.has(id), `${id} is a simulation`).toBe(true);
    const fields = new Set(SIMS.map((s) => s.category));

    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.goto('./');
    const shelf = (name) => page.locator('.shelf', { has: page.locator('h2', { hasText: name }) }).locator('.card');
    await expect(shelf('Start here')).toHaveCount(startHere.length);
    await expect(shelf('New')).toHaveCount(fresh.length);
    await expect(page.locator('.grid')).toHaveCount(0);
    await expect(page.locator('.card')).toHaveCount(startHere.length + fresh.length);
    await expect(shelf('New').first().locator('.new-tag')).toHaveText('New');
    await expect(shelf('Start here').first().locator('.new-tag')).toHaveCount(0);
    await expect(page.locator('.field-tile')).toHaveCount(fields.size);

    // a field tile opens the browse page filtered to that field
    await page.locator('.field-tile[href$="f=physics"]').click();
    await expect(page).toHaveURL(/#\/browse\?f=physics$/);
    await expect(page.locator('.browse-title')).toHaveText('Physics');
    await expect(page.locator('.grid .card:not([hidden])')).toHaveCount(SIMS.filter((s) => s.category === 'physics').length);

    // the hero search opens the browse page with the results
    await page.goto('./#/');
    await page.locator('.hero-search input').fill('algorithms');
    await page.locator('.hero-search input').press('Enter');
    await expect(page).toHaveURL(/#\/browse\?q=algorithms$/);
    await expect(page.locator('.grid .card:not([hidden])')).toHaveCount(SIMS.filter((s) => s.topics.includes('Algorithms')).length);

    // "Make a lesson" opens the browse page with the lesson builder open
    await page.goto('./#/');
    await page.locator('[data-teach=lesson]').click();
    await expect(page.locator('.lesson-tray')).toBeVisible();
    await page.locator('[data-lt=close]').click();

    // "Surprise me" opens some simulation (it's hidden on phones, so dispatch the click)
    await page.goto('./#/');
    await page.locator('[data-hero=random]').dispatchEvent('click');
    await expect(page).toHaveURL(/#\/sim\/[\w-]+$/);
    await page.locator('.player').waitFor();
  });

  test('the hero plays a live simulation only while it is on screen', async ({ page }) => {
    const errors = await watchErrors(page);
    await page.goto('./');
    const stage = page.locator('.hero-stage');
    await expect(stage).toHaveClass(/live/);
    const title = await page.locator('.hs-title').innerText();
    await page.locator('.hs-next').click();
    await expect(page.locator('.hs-title')).not.toHaveText(title);
    await expect(stage).toHaveClass(/live/);
    // compare two snapshots of the canvas a moment apart
    const moving = () =>
      page.evaluate(() => new Promise((r) => {
        const c = document.querySelector('.hs-live canvas');
        const a = c.toDataURL();
        setTimeout(() => r(a !== c.toDataURL()), 500);
      }));
    expect(await moving()).toBe(true);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    expect(await moving(), 'still running while scrolled away').toBe(false);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    expect(await moving()).toBe(true);
    await page.locator('.hs-title').click();
    await expect(page).toHaveURL(/#\/sim\/[\w-]+/);
    expect(errors).toEqual([]);
  });

  test('search suggests simulations as you type, from the keyboard too', async ({ page }) => {
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.goto('./');
    const input = page.locator('.hero-search input');
    await page.locator('h1').click(); // focus the page, not a field
    await page.keyboard.press('/');
    await expect(input).toBeFocused();
    await page.keyboard.type('orbit');
    const options = page.locator('.suggest [role=option]');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(options.first()).toContainText('Orbits & Gravity'); // a title match ranks first
    await expect(options.last()).toContainText('See all');
    await page.keyboard.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-activedescendant', 'sg-0');
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.suggest')).toBeHidden();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.type('s'); // "orbits": the list comes back
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/sim\/gravity/);

    // a click (or tap) opens a suggestion too
    await page.goto('./');
    await page.locator('.hero-search input').fill('dna');
    await page.locator('.suggest [role=option]').first().click();
    await expect(page).toHaveURL(/#\/sim\/dna/);

    // the browse page ranks its results the same way
    await page.goto('./#/browse?q=orbit');
    const first = await page.evaluate(() =>
      [...document.querySelectorAll('.grid .card:not([hidden])')].sort((a, b) => +a.style.order - +b.style.order)[0].dataset.id);
    expect(first).toBe('gravity');
  });

  test('"Continue where you left off" reopens a simulation on the chapter it was on', async ({ page }) => {
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    const row = page.locator('.continue');
    // an embedded player is someone else's page: it records nothing
    await page.goto('./#/sim/projectile?embed=1');
    await page.locator('.story-card').waitFor();
    await page.goto('./#/');
    await expect(page.locator('.field-tile').first()).toBeVisible();
    await expect(row).toHaveCount(0);

    await page.goto('./#/sim/projectile');
    await expect(page.locator('.sc-step')).toHaveText('01 / 06');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.sc-step')).toHaveText('03 / 06');
    await page.keyboard.press('Escape');
    const card = row.locator('.card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('href', '#/sim/projectile?ch=3');
    await expect(card.locator('.resume-note')).toHaveText('Chapter 3 of 6 · just now');
    await card.dispatchEvent('click');
    await expect(page.locator('.sc-step')).toHaveText('03 / 06');

    await page.goto('./#/');
    await row.locator('[data-act=forget]').click();
    await expect(row).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.field-tile').first()).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  test('a field page says what each card holds without repeating the field, and shows its pill', async ({ page }) => {
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    const projectile = SIMS.find((s) => s.id === 'projectile');
    const card = page.locator('.grid .card[data-id="projectile"] .cat');
    await page.goto('./#/browse');
    await expect(card.locator('.cat-field')).toBeVisible(); // all fields: the name tells cards apart
    await expect(card.locator('em')).toHaveText(`Ages 14+ · ${projectile.chapters} chapters`);
    await page.goto('./#/browse?f=physics');
    await expect(card.locator('.cat-field')).toBeHidden();
    await expect(card.locator('em')).toBeVisible();

    // the last field's pill starts off screen; arriving on its page scrolls it into view
    const last = await page.locator('.pills button').last().getAttribute('data-f');
    await page.goto(`./#/browse?f=${last}`);
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const p = document.querySelector('.pills').getBoundingClientRect(), b = document.querySelector('.pills .on').getBoundingClientRect();
          return b.left >= Math.max(0, p.left) - 1 && b.right <= Math.min(innerWidth, p.right) + 1;
        }),
      )
      .toBe(true);
  });

  test('the browse page keeps its field and search in the address, and a simulation returns to it', async ({ page }) => {
    await page.route((url) => !isLocal(url.href), (route) => route.abort());
    await page.goto('./#/browse');
    await expect(page.locator('.browse-title')).toHaveText('All simulations');
    await page.locator('.pills button[data-f=biology]').dispatchEvent('click');
    await page.locator('.search input').fill('cell');
    await expect(page).toHaveURL(/#\/browse\?f=biology&q=cell$/);
    const shown = page.locator('.grid .card:not([hidden])');
    const first = await shown.first().getAttribute('data-id');
    await shown.first().dispatchEvent('click');
    await expect(page).toHaveURL(new RegExp(`#/sim/${first}`));
    await page.locator('[data-act=back]').click();
    await expect(page).toHaveURL(/#\/browse\?f=biology&q=cell$/);
    await expect(page.locator('.search input')).toHaveValue('cell');
    await expect(page.locator('.pills button[data-f=biology]')).toHaveAttribute('aria-pressed', 'true');
    // the brand goes home
    await page.locator('.browse-top .brand').click();
    await expect(page.locator('.field-tile').first()).toBeVisible();
  });

  test('unknown routes fall back to the gallery', async ({ page }) => {
    await page.goto('./#/sim/does-not-exist');
    await expect(page.locator('.card').first()).toBeVisible();
  });
});

// WebGL sims are tagged @webgl and run in their own GPU-enabled projects (see playwright.config.js).
test.describe('simulations', () => {
  for (const sim of SIMS) simTest(sim);
});

function simTest(sim) {
    test(sim.id, { tag: sim.renderer === 'webgl' ? '@webgl' : [] }, async ({ page }, info) => {
      const errors = await watchErrors(page);
      // no GPU on CI: software WebGL can't draw these shaders at full size, so draw them at 1/8
      if (sim.renderer === 'webgl') test.slow(); // heavy shaders; slower still when two run side by side
      if (process.env.CI && sim.renderer === 'webgl') await page.addInitScript(() => (window.__SIM_RENDER_SCALE = 0.125));
      await page.goto(`./#/sim/${sim.id}`);
      await expect(page).toHaveTitle(`${sim.title} · ScienceAnim`);
      await page.locator('.player .stage-host canvas').first().waitFor();
      await expect(page.locator('.stage-host .error')).toHaveCount(0);
      await page.waitForTimeout(600);

      // story: every chapter forwards, then backwards
      const chapters = await page.locator('.sc-dots button').count();
      const go = (i) => page.evaluate((i) => document.querySelector(`.sc-dots button[data-ch="${i}"]`).click(), i);
      for (let i = 0; i < chapters; i++) {
        await go(i);
        await page.waitForTimeout(450);
      }
      for (let i = chapters - 1; i >= 0; i--) {
        await go(i);
        await page.waitForTimeout(150);
      }

      // controls: sweep sliders to both ends, flip toggles, pick every option, press every button
      const controls = await page.evaluate(() => {
        const box = document.querySelector('.player .controls');
        if (!box) return 0;
        const acts = [];
        for (const r of box.querySelectorAll('input[type=range]'))
          for (const v of [r.min, r.max, (+r.min + +r.max) / 2])
            acts.push(() => {
              r.value = v;
              r.dispatchEvent(new Event('input', { bubbles: true }));
            });
        for (const c of box.querySelectorAll('input[type=checkbox]'))
          acts.push(() => c.click(), () => c.click());
        for (const b of box.querySelectorAll('.seg button')) acts.push(() => b.click());
        for (const b of box.querySelectorAll('.ctl-buttons button')) acts.push(() => b.click());
        window.__acts = acts;
        return acts.length;
      });
      for (let i = 0; i < controls; i++) {
        await page.evaluate((i) => window.__acts[i](), i);
        await frames(page, 3);
      }

      // pointer: press, drag and release across the stage
      const box = await page.locator('.stage-host').boundingBox();
      const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
      await page.mouse.move(...at(0.4, 0.45));
      await page.mouse.down();
      await page.mouse.move(...at(0.55, 0.55), { steps: 6 });
      await page.mouse.up();
      await page.mouse.click(...at(0.6, 0.4));
      await page.waitForTimeout(400);

      // shareable link: the address bar tracks the view, and reopening it restores what it names
      await frames(page, 20); // the URL syncs every 15 frames
      const hash = await page.evaluate(() => location.hash);
      expect(hash).toMatch(new RegExp(`^#/sim/${sim.id}(\\?|$)`));
      await page.reload();
      await page.locator('.player .stage-host canvas').first().waitFor();
      const controlValues = () =>
        page.evaluate(() =>
          Object.fromEntries(
            [...document.querySelectorAll('.player .controls .ctl[data-key]')].map((row) => {
              const r = row.querySelector('input[type=range]');
              const c = row.querySelector('input[type=checkbox]');
              const on = row.querySelector('.seg button.on');
              return [row.dataset.key, r ? [+r.value, +r.step || 0] : c ? (c.checked ? '1' : '0') : on?.dataset.v];
            }),
          ),
        );
      const first = await controlValues();
      await page.waitForTimeout(300);
      const now = await controlValues();
      const shared = Object.fromEntries(new URLSearchParams(hash.split('?')[1] || ''));
      for (const [key, want] of Object.entries(shared)) {
        if (key === 'ch' || !(key in now)) continue;
        if (JSON.stringify(first[key]) !== JSON.stringify(now[key])) continue; // the sim animates this one itself
        const got = now[key];
        if (Array.isArray(got)) expect(Math.abs(got[0] - +want), `${key} from ${hash}`).toBeLessThanOrEqual(got[1] / 2 + 1e-9);
        else expect(got, `${key} from ${hash}`).toBe(want);
      }

      if (info.project.name === 'phone') {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(1);
      }
      expect(errors).toEqual([]);
    });
}

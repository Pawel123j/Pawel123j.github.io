// Site contract tests. Run: node tests/site.test.js
// Needs Playwright with Chromium. Every network request is blocked, so the page is
// tested offline from the local file (no fonts, QR image or form API).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PAGE = process.env.SITE_FILE || path.join(ROOT, 'index.html');
const LANGS = ['pl', 'en', 'fr', 'de', 'es'];

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

async function open(browser, viewport, lang) {
  const page = await browser.newPage({ viewport });
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + PAGE);
  if (lang) await page.click(`nav .lang button[data-lang="${lang}"]`);
  return page;
}

test('index.html and portfolio.html are byte-identical', async () => {
  if (process.env.SITE_FILE) return; // only meaningful for the repository copy
  assert.ok(fs.readFileSync(path.join(ROOT, 'index.html'))
    .equals(fs.readFileSync(path.join(ROOT, 'portfolio.html'))));
});

// Contract 01/02: from the name in the hero to the projects section on a phone.
async function nameToProjects(browser, viewport, lang) {
  const page = await open(browser, viewport, lang);
  const name = page.locator('h1.hero-title .accent');
  assert.equal((await name.textContent()).trim(), 'Paweł Jankowicz');
  assert.ok(await page.locator('nav .links').isHidden(), 'nav links are hidden on a phone');
  const cta = page.locator('.hero .cta a[href="#projects"]');
  assert.equal(await cta.count(), 1, 'hero has exactly one link to #projects');
  assert.ok(await cta.isVisible(), 'projects CTA is visible');
  const label = (await cta.textContent()).trim();
  const box = await cta.boundingBox();
  await cta.click();
  // wait for the smooth scroll to settle (scrollY unchanged for 300 ms, max 5 s)
  for (let prev = -1, i = 0; i < 25; i++) {
    const y = await page.evaluate(() => scrollY);
    if (y > 0 && y === prev) break;
    prev = y; await page.waitForTimeout(300);
  }
  const r = await page.evaluate(() => ({
    hash: location.hash,
    navBottom: document.querySelector('nav').getBoundingClientRect().bottom,
    h2Top: document.querySelector('#projects h2').getBoundingClientRect().top,
    firstCard: document.querySelector('#projects .project').getBoundingClientRect().top,
    scrollW: document.documentElement.scrollWidth,
  }));
  await page.close();
  assert.equal(r.hash, '#projects');
  assert.ok(r.h2Top >= r.navBottom, `projects heading (${r.h2Top}) is not under the fixed nav (${r.navBottom})`);
  assert.ok(r.firstCard < viewport.height, 'first project card starts inside the viewport');
  assert.ok(r.scrollW <= viewport.width, `no horizontal scroll (${r.scrollW} > ${viewport.width})`);
  return { label, ctaBottom: box.y + box.height };
}

test('phone 390x844: projects CTA is above the fold and lands on #projects', async browser => {
  const { ctaBottom } = await nameToProjects(browser, { width: 390, height: 844 });
  assert.ok(ctaBottom <= 844, `CTA bottom ${ctaBottom} is inside the first screen`);
});

test('small phone 360x640: CTA reachable after scrolling and lands on #projects', async browser => {
  await nameToProjects(browser, { width: 360, height: 640 });
});

test('phone 390x844: CTA is translated and works in every language', async browser => {
  const labels = new Set();
  for (const lang of LANGS) labels.add((await nameToProjects(browser, { width: 390, height: 844 }, lang)).label);
  assert.equal(labels.size, LANGS.length, 'each language has its own CTA label');
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(browser); console.log('ok   ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.split('\n')[0]); }
  }
  await browser.close();
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();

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

// Contract 04/05: every flagship project from the README table is a card on the
// site with a public link to its code and to its evidence (the same URLs).
function flagshipsFromReadme() {
  const md = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const section = md.split('## Selected public projects')[1].split('\n## ')[0];
  return section.split('\n')
    .map(l => l.match(/^\| \[([^\]]+)\]\(([^)]+)\) \|[^|]*\| \[[^\]]+\]\(([^)]+)\) \|$/))
    .filter(Boolean)
    .map(([, name, code, evidence]) => ({ name, code, evidence }));
}

test('README lists seven flagship projects, Aegis SOC first', async () => {
  const f = flagshipsFromReadme();
  assert.equal(f.length, 7);
  assert.equal(f[0].name, 'Aegis SOC Command Center');
  assert.equal(f[0].evidence, 'https://github.com/Pawel123j/Aegis-SOC-Command-Center#start-here');
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`${viewport.width}px: each flagship card links to its code and evidence`, async browser => {
    const page = await open(browser, viewport);
    const cards = await page.$$eval('#projects .project.flagship', els => els.map(c => ({
      name: c.querySelector('h4').textContent.trim(),
      visible: c.getBoundingClientRect().height > 0,
      links: [...c.querySelectorAll('a[href]')].map(a => ({
        href: a.href, text: a.textContent.trim(), target: a.target, rel: a.rel,
        w: a.getBoundingClientRect().width,
      })),
    })));
    await page.close();
    const expected = flagshipsFromReadme();
    assert.deepEqual(cards.map(c => c.name), expected.map(e => e.name), 'flagship cards match the README, in order');
    for (const [i, e] of expected.entries()) {
      const c = cards[i];
      assert.ok(c.visible, `${e.name}: card is visible`);
      for (const url of [e.code, e.evidence]) {
        const a = c.links.find(l => l.href === url);
        assert.ok(a, `${e.name}: links to ${url}`);
        assert.ok(a.text && a.w > 0, `${e.name}: link to ${url} is visible and labelled`);
        assert.equal(a.target, '_blank');
        assert.match(a.rel, /noopener/);
      }
    }
  });
}

test('flagship link labels are translated in every language', async browser => {
  const seen = new Set();
  for (const lang of LANGS) {
    const page = await open(browser, { width: 390, height: 844 }, lang);
    const labels = await page.$$eval('#projects .project.flagship:first-child a', as => as.map(a => a.textContent.trim()));
    const desc = await page.$eval('#projects .project.flagship:first-child p', p => p.textContent.trim());
    await page.close();
    assert.equal(labels.length, 2);
    assert.ok(desc.length > 20, `${lang}: description present`);
    seen.add(labels.join('|') + desc);
  }
  assert.equal(seen.size, LANGS.length);
});

// Contract 07/08: the chat assistant is keyword rules (botReply: the first rule
// whose keyword is a substring of the question wins), not a trained model.
// Its description must say so in every language and must not claim training.
const TRAINING = /trenow|train|entraîn|entrenad/i;
const RULES = /reguł|rule|règle|regel|regla/i;

test('chat subtitle describes keyword rules, not training, in every language', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  for (const lang of LANGS) {
    await page.click(`nav .lang button[data-lang="${lang}"]`);
    const sub = page.locator('.ai-sub');
    const text = (await sub.textContent()).trim();
    assert.doesNotMatch(text, TRAINING, `${lang}: "${text}" claims training`);
    assert.match(text, RULES, `${lang}: "${text}" names keyword rules`);
    const fits = await sub.evaluate(e => e.scrollWidth <= e.clientWidth + 1);
    assert.ok(fits, `${lang}: subtitle fits its box at 390px`);
  }
  await page.close();
});

async function ask(page, q) {
  const n = await page.locator('#chatBody .chat-msg.bot').count();
  await page.fill('#chatInput', q);
  await page.click('#chatSend');
  await page.waitForFunction(n =>
    document.querySelectorAll('#chatBody .chat-msg.bot:not(:has(.typing))').length > n, n);
  return (await page.locator('#chatBody .chat-msg.bot').last().textContent()).trim();
}

test('chat answers by keyword: a known keyword hits its rule, a paraphrase falls back', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  assert.match(await ask(page, 'Twoje skille?'), /Najmocniej: SQL/);                 // keyword "skil"
  assert.match(await ask(page, 'Jakie masz wykształcenie?'), /nie do końca rozumiem/); // no keyword
  await page.close();
});

// Contract 10/11: a link's label matches where it goes. A label that promises a
// download must point to a file in this repository; the contact tiles' labels
// match their mailto:/tel:/GitHub targets. CV.pdf was removed in 7fd6317.
const DOWNLOAD = /pobierz|download|télécharg|laden|descarg|pdf/i;

test('no link promises a download that does not exist, in every language', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  for (const lang of LANGS) {
    await page.click(`nav .lang button[data-lang="${lang}"]`);
    const links = await page.$$eval('a[href]', as => as.map(a => ({
      text: a.textContent.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), download: a.hasAttribute('download'),
    })));
    for (const l of links.filter(l => DOWNLOAD.test(l.text))) {
      assert.ok(l.download || /\.pdf$/i.test(l.href), `${lang}: "${l.text}" promises a download but links to ${l.href}`);
      assert.ok(fs.existsSync(path.join(ROOT, l.href)), `${lang}: "${l.text}" links to missing file ${l.href}`);
    }
    const cta = (await page.locator('.hero .cta a.btn.primary').textContent()).trim();
    assert.equal(await page.locator('.hero .cta a.btn.primary').getAttribute('href'), '#contact');
    assert.doesNotMatch(cta, /↓/, `${lang}: "${cta}" uses a download arrow for an in-page link`);
  }
  await page.close();
});

test('contact tiles: label matches the link scheme', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  const tiles = await page.$$eval('#contact a.ct-tile', as => as.map(a => ({
    href: a.getAttribute('href'), lbl: a.querySelector('.ct-lbl').textContent })));
  await page.close();
  assert.equal(tiles.length, 3);
  for (const t of tiles) {
    const want = t.href.startsWith('mailto:') ? /mail/i : t.href.startsWith('tel:') ? /telefon/i : /github/i;
    assert.match(t.lbl, want, `${t.href} has label "${t.lbl}"`);
  }
});

test('chat answers about the CV without promising a PDF, in every language', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  for (const lang of LANGS) {
    await page.click(`nav .lang button[data-lang="${lang}"]`);
    const a = await ask(page, 'CV?');
    assert.match(a, /CV/, `${lang}: CV rule still answers`);
    assert.doesNotMatch(a, DOWNLOAD, `${lang}: "${a}" promises a download`);
  }
  await page.close();
});

// Contract 13/14: the longest project title (per language) fits inside its card
// at 320px and 390px: no clipped text and no card wider than the viewport.
for (const width of [320, 390]) {
  test(`${width}px: the longest project title fits its card in every language`, async browser => {
    const page = await open(browser, { width, height: 740 });
    for (const lang of LANGS) {
      await page.click(`nav .lang button[data-lang="${lang}"]`);
      const titles = await page.$$eval('#projects .project h4', hs => hs.map(h => {
        const card = h.closest('.project').getBoundingClientRect();
        const r = h.getBoundingClientRect();
        return { text: h.textContent.trim(), sw: h.scrollWidth, cw: h.clientWidth,
          right: r.right, cardLeft: card.left, cardRight: card.right };
      }));
      const longest = titles.reduce((a, b) => (b.text.length > a.text.length ? b : a));
      assert.ok(longest.text.length >= 27, `${lang}: longest title found ("${longest.text}")`);
      for (const t of titles) {
        assert.ok(t.sw <= t.cw + 1, `${lang}: "${t.text}" is clipped (${t.sw} > ${t.cw})`);
        assert.ok(t.right <= t.cardRight, `${lang}: "${t.text}" sticks out of its card`);
        assert.ok(t.cardLeft >= 0 && t.cardRight <= width, `${lang}: card of "${t.text}" is wider than the screen`);
      }
    }
    await page.close();
  });
}

// Contract 16/17: keyboard focus reaches the main action (hero CTA) in visual
// order, every stop is on screen with a focus ring, hidden nav links are skipped.
const LANG_STOPS = ['lang:pl', 'lang:en', 'lang:fr', 'lang:de', 'lang:es'];
const NAV_STOPS = ['#home', '#about', '#skills', '#exp', '#projects', '#contact'];
for (const [width, expected] of [
  [390, [...LANG_STOPS, 'cta:#contact']],
  [1280, [...NAV_STOPS, ...LANG_STOPS, 'cta:#contact']],
]) {
  test(`${width}px: Tab order from page start to the main action`, async browser => {
    const page = await open(browser, { width, height: 844 });
    const stops = [];
    for (let i = 0; i < expected.length; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const e = document.activeElement, s = getComputedStyle(e), r = e.getBoundingClientRect();
        return {
          id: e.dataset.lang ? 'lang:' + e.dataset.lang
            : (e.closest('.hero .cta') ? 'cta:' : '') + e.getAttribute('href'),
          onScreen: r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.left >= 0 && r.right <= innerWidth,
          ring: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none',
        };
      });
      assert.ok(f.onScreen, `stop ${i + 1} (${f.id}) is off screen`);
      assert.ok(f.ring, `stop ${i + 1} (${f.id}) has no focus ring`);
      stops.push(f.id);
    }
    assert.deepEqual(stops, expected);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.lang), 'es', 'Shift+Tab goes back');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#contact');
    await page.close();
  });
}

// Contract 19/20: no project has a public live demo (README "Demo status"), so a
// card must not offer or claim one: no demo/live link, no placeholder href, and
// any link it has goes to public GitHub evidence. "demo checkout" (ShopFlow) is a
// feature of the app, not a deployment, and is allowed as text.
test('project cards without a live demo offer no demo link or dead link', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  for (const lang of LANGS) {
    await page.click(`nav .lang button[data-lang="${lang}"]`);
    const cards = await page.$$eval('#projects .project', cs => cs.map(c => ({
      name: c.querySelector('h4').textContent.trim(),
      links: [...c.querySelectorAll('a, [role=link], button')].map(a => ({
        text: a.textContent.trim(), href: a.getAttribute('href') })),
      text: c.textContent,
    })));
    for (const c of cards) {
      assert.doesNotMatch(c.text, /live demo|na żywo|deployed|wdrożon|en ligne|en vivo|live-demo/i,
        `${lang}: ${c.name} claims a live demo`);
      for (const l of c.links) {
        assert.doesNotMatch(l.text, /demo|live/i, `${lang}: ${c.name} has a demo link "${l.text}"`);
        assert.match(l.href || '', /^https:\/\/github\.com\/Pawel123j\/\S+$/, `${lang}: ${c.name} link "${l.text}" → ${l.href}`);
      }
    }
  }
  await page.close();
});

// Contract 22/23: link-preview bots read the static <head> without running
// JavaScript. They must find a title and a description there, and Open Graph
// tags that agree with them, pointing at the public URL.
const SITE_URL = 'https://pawel123j.github.io/';
function staticHead() {
  const html = fs.readFileSync(PAGE, 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  const decode = v => v && v.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const meta = key => decode((head.match(new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]*)"`)) || [])[1]);
  return {
    title: decode((head.match(/<title>([^<]*)<\/title>/) || [])[1]),
    description: meta('description'), ogTitle: meta('og:title'), ogDescription: meta('og:description'),
    ogType: meta('og:type'), ogUrl: meta('og:url'), twitterCard: meta('twitter:card'),
    canonical: (head.match(/<link\s+rel="canonical"\s+href="([^"]*)"/) || [])[1],
  };
}

test('share preview: static <head> has title, description and matching Open Graph tags', async () => {
  const h = staticHead();
  assert.match(h.title || '', /^Paweł Jankowicz/, 'title starts with the name');
  assert.ok(h.description, 'meta description is present');
  assert.ok(h.description.length >= 50 && h.description.length <= 160, `description is 50–160 chars (${h.description.length})`);
  assert.equal(h.ogTitle, h.title, 'og:title equals <title>');
  assert.equal(h.ogDescription, h.description, 'og:description equals meta description');
  assert.equal(h.ogType, 'website');
  assert.equal(h.ogUrl, SITE_URL);
  assert.equal(h.canonical, SITE_URL, 'canonical URL (portfolio.html is a copy)');
  assert.equal(h.twitterCard, 'summary');
});

test('share preview: the browser title does not change with the language switch', async browser => {
  const page = await open(browser, { width: 390, height: 844 });
  const titles = new Set();
  for (const lang of LANGS) {
    await page.click(`nav .lang button[data-lang="${lang}"]`);
    titles.add(await page.title());
  }
  await page.close();
  assert.deepEqual([...titles], [staticHead().title]);
});

// Task 26: trust boundaries. On load the page may contact only the font CDN and
// the QR image service; a visitor's chat input is shown as text, never run; the
// only thing stored is the language choice; new-tab links use noopener; and the
// form key is still the placeholder (no secret in the public file).
test('trust boundaries: outbound hosts, chat input, storage, new tabs, no secrets', async browser => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const hosts = new Set();
  await page.route(/^https?:/, r => { hosts.add(new URL(r.request().url()).host); r.abort(); });
  await page.goto('file://' + PAGE);
  await page.fill('#chatInput', '<img src=x onerror="window.__pwn=1"> test@example.invalid'); // synthetic
  await page.click('#chatSend');
  await page.waitForFunction(() => document.querySelectorAll('#chatBody .chat-msg.user').length > 0);
  await page.waitForTimeout(1200);
  const userMsg = await page.textContent('#chatBody .chat-msg.user');
  await page.click('nav .lang button[data-lang="en"]'); // re-renders the chat
  const r = await page.evaluate(() => ({
    pwn: !!window.__pwn,
    storage: Object.keys(localStorage), cookies: document.cookie,
    openerLeaks: [...document.querySelectorAll('a[target=_blank]')].filter(a => !/noopener/.test(a.rel)).length,
  }));
  await page.close();
  assert.deepEqual([...hosts].sort(), ['api.qrserver.com', 'fonts.googleapis.com']);
  assert.equal(r.pwn, false, 'chat input is not executed');
  assert.match(userMsg, /<img src=x/, 'chat input is shown as text');
  assert.deepEqual(r.storage, ['pj_lang']);
  assert.equal(r.cookies, '');
  assert.equal(r.openerLeaks, 0);
  const html = fs.readFileSync(PAGE, 'utf8');
  for (const m of html.matchAll(/name="access_key"[^>]*value="([^"]*)"/g)) assert.equal(m[1], 'WSTAW_TUTAJ_SWOJ_KLUCZ');
  assert.doesNotMatch(html, /(api[_-]?key|secret|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}/i, 'no key-like literal');
});

// Small screens: nothing in #contact or the hero may stick out past a 320px viewport
// (the contact grid track used to be forced to ~361px by the chat's min-content width).
test('320px: nothing in #contact or .hero overflows the viewport', async browser => {
  const width = 320;
  const page = await open(browser, { width, height: 740 });
  const offenders = await page.evaluate(vw => {
    const out = [];
    for (const el of document.querySelectorAll('#contact, #contact *, .hero, .hero *')) {
      if (el.closest('.track')) continue; // the marquee track is wider on purpose
      let fixed = false;
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (getComputedStyle(n).position === 'fixed') { fixed = true; break; }
      }
      if (fixed) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 0.5) {
        const cls = typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).join('.') : '';
        out.push(`${el.tagName.toLowerCase()}${cls} right=${Math.round(r.right)}`);
      }
    }
    return out;
  }, width);
  await page.close();
  assert.equal(offenders.length, 0, `${offenders.length} element(s) extend past ${width}px:\n  ` + offenders.slice(0, 20).join('\n  '));
});

// Card screenshots: each one is a file in this repository (img/projects/),
// copied from the project's own repository, small, described by alt text and
// actually decoded by the browser offline. A card without a real screenshot in
// its repository (SOC Home Lab: its docs/screenshots/wazuh is empty on purpose)
// keeps the icon instead of a made-up image.
test('card screenshots are local files that load, with alt text and a size cap', async browser => {
  const page = await open(browser, { width: 1280, height: 800 });
  await page.$$eval('#projects img', imgs => imgs.forEach(i => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.querySelectorAll('#projects img')].every(i => i.complete));
  const imgs = await page.$$eval('#projects .project', cs => cs.map(c => {
    const i = c.querySelector('.pic img');
    return { name: c.querySelector('h4').textContent.trim(),
      img: i && { src: i.getAttribute('src'), alt: i.alt, w: i.naturalWidth, shown: i.getBoundingClientRect().height } };
  }));
  await page.close();
  const shots = imgs.filter(c => c.img);
  assert.equal(shots.length, 6, 'six flagship cards show a screenshot');
  for (const { name, img } of shots) {
    assert.match(img.src, /^img\/projects\/[a-z-]+\.webp$/, `${name}: local WebP`);
    assert.ok(img.w > 0 && img.shown > 0, `${name}: ${img.src} decodes and is visible`);
    assert.ok(img.alt.length > 15, `${name}: alt text`);
    assert.ok(fs.statSync(path.join(ROOT, img.src)).size <= 60 * 1024, `${name}: ${img.src} is at most 60 KB`);
  }
  assert.equal(imgs.find(c => c.name === 'SOC Home Lab').img, null, 'SOC Home Lab has no screenshot yet');
});

(async () => {
  const browser = await chromium.launch(process.env.CI_SYSTEM_CHROME === '1' ? { channel: 'chrome' } : {});
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(browser); console.log('ok   ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.split('\n')[0]); }
  }
  await browser.close();
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();

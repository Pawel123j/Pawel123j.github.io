// Run with: node tests/site.test.js
// Uses the pre-installed Playwright + Chromium. All non-file:// requests are blocked.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const PAGES = ['index.html', 'portfolio.html'];

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

async function openPage(browser, file, viewport) {
  const page = await browser.newPage({ viewport });
  await page.route('**/*', (route) =>
    route.request().url().startsWith('file:') ? route.continue() : route.abort()
  );
  await page.goto('file://' + path.join(ROOT, file));
  return page;
}

test('index.html and portfolio.html are byte-identical', async () => {
  const a = fs.readFileSync(path.join(ROOT, 'index.html'));
  const b = fs.readFileSync(path.join(ROOT, 'portfolio.html'));
  assert.ok(a.equals(b), 'portfolio.html differs from index.html; copy index.html over it');
});

for (const file of PAGES) {
  test(`${file}: nothing in #contact or .hero overflows a 320px viewport`, async (browser) => {
    const width = 320;
    const page = await openPage(browser, file, { width, height: 740 });
    const offenders = await page.evaluate((vw) => {
      const out = [];
      const els = document.querySelectorAll(
        '#contact, #contact *, .hero, .hero *'
      );
      for (const el of els) {
        // The marquee track is intentionally wider than the viewport.
        if (el.closest('.track')) continue;
        // Fixed-position elements are positioned relative to the viewport, not the layout.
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
    assert.ok(
      offenders.length === 0,
      `${offenders.length} element(s) extend past ${width}px:\n  ` + offenders.slice(0, 20).join('\n  ')
    );
  });
}

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn(browser);
      console.log(`ok   - ${name}`);
    } catch (err) {
      failed++;
      console.log(`FAIL - ${name}\n  ${String(err.message).replace(/\n/g, '\n  ')}`);
    }
  }
  await browser.close();
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();

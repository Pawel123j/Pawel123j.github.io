const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

for (const file of ['index.html', 'portfolio.html']) {
  test(file + ' allows only the reviewed script and no inline event handlers', () => {
    const html = readFileSync(join(__dirname, '..', file), 'utf8').replace(/\r\n?/g, '\n');
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0][1], '');
    const script = scripts[0][2];
    assert.doesNotThrow(() => new Script(script));
    const digest = createHash('sha256').update(script).digest('base64');
    const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
    assert.ok(meta && meta.index < scripts[0].index);
    const directives = meta[1].split(';').map(part => part.trim());
    assert.deepEqual(directives.filter(item => item.startsWith('script-src ')), [
      "script-src 'sha256-" + digest + "'",
    ]);
    assert.ok(directives.includes("script-src-attr 'none'"));
    assert.ok(!/<[^>]+\son[a-z]+\s*=/i.test(html.slice(0, scripts[0].index)));
  });
}

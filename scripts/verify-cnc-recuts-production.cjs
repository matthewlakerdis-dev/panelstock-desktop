const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const base = 'https://web.panelstockhq.com/';
const expected = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../cnc-recuts.js'))).digest('hex');
async function verify() {
  const options = () => ({ headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
  const page = await fetch(base + '?recuts-release=' + expected.slice(0, 12), options());
  assert.equal(page.status, 200, 'Web app must load');
  const html = await page.text();
  assert.ok(html.includes('target:"cnc-recuts"'), 'Published CNC menu must include Recuts');
  assert.ok(html.includes('recutOnly: tab === "cnc-recuts"'), 'Published app must open the separate recut queue');
  assert.ok(html.includes('Failed QA saved and sent to CNC Recuts.'), 'Published QA must confirm automatic CNC recut routing');
  assert.ok(html.includes('cncRecutQueued'), 'Published QA must retain the routed failure state');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => new URL(match[1].replaceAll('&amp;', '&'), base));
  const asset = scripts.find(url => url.origin === new URL(base).origin && url.pathname === '/cnc-recuts.js');
  assert.ok(asset, 'Published app must load the recut helper from its own origin');
  assert.equal(asset.searchParams.get('v'), expected.slice(0, 12), 'Recut helper must use its current content version');
  const response = await fetch(asset, options());
  assert.equal(response.status, 200, 'Published recut helper must exist');
  const actual = crypto.createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  assert.equal(actual, expected, 'Published recut helper must match the reviewed source');
  console.log('Verified the published web Recuts menu, dedicated queue and exact recut helper without changing records.');
}

(async () => {
  for (let attempt = 0; ; attempt++) {
    try { await verify(); break; }
    catch (error) {
      if (attempt === 11) throw error;
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });

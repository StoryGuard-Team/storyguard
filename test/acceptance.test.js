const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const cases = require('../agentarts/examples.json');

test('offline acceptance page checks answers, citations and refusal without a network request', async t => {
  const browser = await chromium.launch({ headless: true, ...(process.env.STORYGUARD_BROWSER
    ? { executablePath: process.env.STORYGUARD_BROWSER } : { channel: 'chrome' }) });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1340, height: 840 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('request', r => { if (!r.url().startsWith('file:')) errors.push(r.url()); });
  page.on('pageerror', e => errors.push(e.message));
  const dir = path.resolve(__dirname, '..', 'agentarts');
  await page.goto(pathToFileURL(path.join(dir, 'acceptance.html')).href);
  const check = async (data, expected) => {
    await page.fill('#result', typeof data === 'string' ? data : JSON.stringify(data));
    await page.click('#check');
    assert.equal(await page.getAttribute('#outcome', 'data-pass'), String(expected));
  };
  await page.click('summary');
  for (const node of ['prepare', 'prompt', 'verify']) {
    await page.selectOption('#node', node);
    const src = fs.readFileSync(path.join(dir, node + (node === 'prompt' ? '.txt' : '.py')), 'utf8');
    assert.equal(await page.inputValue('#code'), src.replaceAll('\r\n', '\n'));
  }
  await page.click('summary');
  for (const [i, item] of cases.entries()) {
    await page.locator('#cases button').nth(i).click();
    assert.equal(await page.inputValue('#result'), '');
    assert.deepEqual(JSON.parse(await page.inputValue('#payload')), item.payload);
    await check('{', false);
    const { status, answer, chapter, paragraph } = item.expected;
    if (answer) {
      const result = { status, answer, citations: [{ chapter, paragraph, quote: item.payload.evidence[0].text }], people: [] };
      await check({ result: JSON.stringify(result) }, true);
      if (i === 1 && process.env.STORYGUARD_SHOTS) {
        await page.screenshot({ path: path.join(process.env.STORYGUARD_SHOTS, 'acceptance.png') });
      }
      await check({ ...result, answer: '编造' }, false);
      await check({ ...result, citations: [{ chapter: 5, paragraph, quote: answer }] }, false);
    } else {
      await check({ status, debug: '后文' }, false);
      await check({ status }, true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});

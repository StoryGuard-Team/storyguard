const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createServer } = require('../server');
const { startFastApi } = require('../scripts/fastapi');

test('reader: local answers, paragraph limits, book switching, import and small screens', { timeout: 60000 }, async t => {
  const fastapi = process.env.STORYGUARD_TEST_RETRIEVER === 'fastapi' ? await startFastApi() : null;
  if (fastapi) t.after(fastapi.stop);
  const server = createServer({
    provider: 'evidence', retriever: fastapi ? 'fastapi' : 'local', port: fastapi?.port
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const browser = await chromium.launch({ headless: true, ...(process.env.STORYGUARD_BROWSER
    ? { executablePath: process.env.STORYGUARD_BROWSER } : { channel: 'chrome' }) });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(6000);
  const errors = [], external = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (req.url().startsWith('http') && !req.url().startsWith(origin + '/')) external.push(req.url());
    if (req.url().endsWith('/api/analyze')) requests.push(req.postDataJSON());
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const $ = selector => page.locator(selector);
  const text = selector => $(selector).innerText();
  const shot = async name => {
    if (process.env.STORYGUARD_SHOTS) await page.screenshot({
      path: path.join(process.env.STORYGUARD_SHOTS, name + '.png'), animations: 'disabled'
    });
  };
  await page.goto(origin);
  await $('#ask:enabled').waitFor();
  assert.equal(await text('#mode'), fastapi ? 'FastAPI 本机检索' : '本机原文检索');
  await shot('initial');
  assert.match(await text('#scope'), /尚未确认/);
  assert.doesNotMatch(await text('#chapters'), /潮汐线/);
  await $('#question').fill('海水每小时退去多少米？');
  await $('#ask').click();
  assert.match(await text('#answer'), /还没有/);
  assert.equal(requests.length, 0);
  await $('#markRead').click();
  await $('#ask').click();
  await $('#answer').getByText(/目前我们还不知道/).waitFor();
  assert.equal(requests[0].max_read_chapter, 1);
  assert.doesNotMatch(JSON.stringify(requests[0].chapters), /三米|沈遥/);
  await $('#next').click();
  assert.match(await text('#scope'), /第 1 章/);
  await $('#paragraphLimit').selectOption('1');
  await $('#ask').click();
  await $('#answer').getByText(/目前我们还不知道/).waitFor();
  assert.equal(requests[1].max_read_paragraph, 1);
  assert.doesNotMatch(JSON.stringify(requests[1].chapters), /三米|沈遥/);
  await $('#paragraphLimit').selectOption('2');
  await $('#ask').click();
  await $('#answer .citation').waitFor();
  assert.match(await text('#answer'), /三米/);
  await $('#proof summary').click();
  assert.match(await text('#proofLines'), /3 段.*第 2 章第 2 段/);
  assert.match(await text('#proofLines'), /未调用云模型/);
  await $('#proof summary').click();
  await $('#answer .pin').click();
  assert.match(await text('#clueCount'), /1 条可见/);
  assert.doesNotMatch(JSON.stringify(requests[2].chapters), /眼睛|旧式测深仪/);
  assert.match(await text('#peopleList'), /沈遥/);
  await $('#answer .citation').click();
  assert.match(await text('#paragraph-2 mark'), /三米/);
  await shot('evidence');
  await $('#night').click();
  await $('#larger').click();
  await page.reload();
  await $('#ask:enabled').waitFor();
  assert.match(await text('#scope'), /第 2 章 · 第 2 段/);
  assert.equal(await $('body').getAttribute('class'), 'night');
  assert.equal(await $('#chapterText').evaluate(el => getComputedStyle(el).fontSize), '21px');
  await shot('night');
  await $('#night').click();
  await $('#clues summary').click();
  assert.match(await text('#clues'), /三米/);
  await $('#shield').click();
  assert.doesNotMatch(await text('#chapterText'), /眼睛/);
  assert.ok(await $('#markRead').isDisabled());
  await $('#prev').click();
  assert.doesNotMatch(await text('body'), /三米|沈遥|石桩/);
  assert.equal(await $('#clueList .clue').count(), 0);
  await $('#next').click();
  await $('#clueList .citation').click();
  assert.match(await text('#paragraph-2 mark'), /三米/);
  await $('#clueList .remove').click();
  await $('#clues summary').click();
  await $('#shield').click();
  await $('#markRead').click();
  await $('#prev').click();
  assert.match(await text('#scope'), /第 1 章/);
  assert.doesNotMatch(await text('#peopleList'), /沈遥/);
  assert.equal(await text('#answer'), '');

  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route('**/api/analyze', async route => {
    await delayed;
    await route.fulfill({ json: { status: 'answered', answer: '旧书回答', citations: [] } }).catch(() => {});
  }, { times: 1 });
  await $('#question').fill('顾舟发现了什么？');
  const intercepted = page.waitForRequest('**/api/analyze');
  await $('#ask').click();
  await intercepted;
  await $('#fileInput').setInputFiles(path.join(__dirname, '..', '示例小说.txt'));
  await $('#bookTitle').getByText('示例小说').waitFor();
  release();
  assert.equal(await text('#answer'), '');
  assert.equal(await $('#question').inputValue(), '');
  assert.match(await text('#scope'), /尚未确认/);
  await $('#markRead').click();
  await page.reload();
  await $('#ask:enabled').waitFor();
  assert.equal(await text('#bookTitle'), '示例小说');
  assert.equal(await text('#progressText'), '1 / 2 章');
  await $('#bookSelect').selectOption('sample-lighthouse');
  assert.equal(await text('#progressText'), '2 / 8 章');
  assert.match(await text('#scope'), /第 1 章/);
  await $('#next').click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await $('#importBtn').isVisible());
  await shot('mobile');
  for (const panel of ['books', 'reading', 'help']) {
    await $('.mobile-nav [data-panel="' + panel + '"]').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await $('#question').fill('海水每小时退去多少米？');
  await $('#ask').click();
  await $('#answer .citation').click();
  assert.ok(await $('#paragraph-2 mark').isVisible());

  const pdfPage = await browser.newPage();
  await pdfPage.setContent('<p>Chapter 1</p><p>The lighthouse lamp is red.</p>');
  const buffer = await pdfPage.pdf();
  await pdfPage.close();
  await $('#fileInput').setInputFiles({ name: 'Local PDF.pdf', mimeType: 'application/pdf', buffer });
  await $('#chapterText').getByText(/lighthouse lamp/).waitFor();
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
});

// Install Playwright and set STORYGUARD_BROWSER to a Chromium-based browser executable.
// Responses below are test doubles; no model service is called.
const test = require('node:test');
const assert = require('node:assert/strict');
const { server } = require('../server');
let chromium;
try { ({ chromium } = require('playwright')); } catch {}

test('reader maintains per-book boundaries and ignores obsolete responses', { skip: !chromium || !process.env.STORYGUARD_BROWSER }, async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.STORYGUARD_BROWSER });
  const page = await browser.newPage();
  const requests = [];
  let releaseResponse;
  try {
    await page.route('**/api/analyze', async route => {
      const body = route.request().postDataJSON();
      requests.push(body);
      if (body.message === '延迟') {
        await new Promise(resolve => { releaseResponse = resolve; });
        await route.fulfill({ json: { status: 'insufficient', answer: '旧书回答', citations: [], people: [] } }).catch(() => {});
        return;
      }
      const result = body.throughChapter === 1
        ? { status: 'insufficient', answer: '目前我们还不知道，已读的内容中暂时没有提到。', citations: [], people: [] }
        : { status: 'answered', answer: '三米', citations: [{ chapter: 2, quote: '海水每小时退去三米' }], people: [{ name: '沈遥', description: '人物', chapter: 2, quote: '沈遥站在雾里' }] };
      await route.fulfill({ json: result });
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    assert.match(await page.locator('#scope').innerText(), /尚未确认/);
    await page.locator('#markRead').click();
    await page.locator('#question').fill('海水每小时退去多少米？');
    await page.locator('#ask').click();
    await page.locator('#answer').getByText('目前我们还不知道，已读的内容中暂时没有提到。').waitFor();
    assert.equal(requests[0].throughChapter, 1);
    assert.doesNotMatch(JSON.stringify(requests[0].chapters), /三米|沈遥/);
    await page.locator('#next').click();
    assert.match(await page.locator('#scope').innerText(), /第 1 章/);
    await page.locator('#markRead').click();
    await page.locator('#ask').click();
    await page.locator('#answer').getByText('三米', { exact: true }).waitFor();
    assert.equal(requests[1].throughChapter, 2);
    assert.match(await page.locator('#peopleList').innerText(), /沈遥/);
    await page.locator('#answer .citation').click();
    assert.equal(await page.locator('#chapterText mark').innerText(), '海水每小时退去三米');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('#importBtn').isVisible(), true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    assert.match(await page.locator('#chapterNumber').innerText(), /^2 \/ 8$/);
    assert.match(await page.locator('#scope').innerText(), /第 2 章/);
    await page.locator('#prev').click();
    assert.match(await page.locator('#scope').innerText(), /第 1 章/);
    assert.doesNotMatch(await page.locator('#peopleList').innerText(), /沈遥/);
    await page.locator('#question').fill('延迟');
    await page.locator('#ask').click();
    await page.waitForFunction(() => document.querySelector('#ask').disabled);
    await page.locator('#fileInput').setInputFiles({ name: '另一部.txt', mimeType: 'text/plain', buffer: Buffer.from('第一章 开始\n阿青走进森林。\n\n第二章 相遇\n阿青遇到木匠。') });
    await page.waitForFunction(() => document.querySelector('#bookTitle').textContent === '另一部');
    if (releaseResponse) releaseResponse();
    assert.match(await page.locator('#scope').innerText(), /尚未确认/);
    assert.doesNotMatch(await page.locator('#answer').innerText(), /旧书回答/);
    await page.reload();
    assert.equal(await page.locator('#bookTitle').innerText(), '另一部');
    await page.locator('#bookSelect').selectOption('sample-lighthouse');
    assert.match(await page.locator('#scope').innerText(), /第 1 章/);
  } finally {
    if (releaseResponse) releaseResponse();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

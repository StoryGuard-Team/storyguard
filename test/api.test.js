const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('../server');
const { checkedAnswer } = require('../providers');
const request = global.fetch;

const chapters = [
  { title: '第一章', text: '顾舟发现潮汐线正在后退。' },
  { title: '第二章', text: '黑色石桩。\n\n沈遥说：“海水每小时退去三米。”' },
  { title: '第三章', text: '海水恢复正常。' }
];
const message = '海水每小时退去多少米？';
const source = { chapter: 2, paragraph: 2, quote: '海水每小时退去三米' };
const result = { status: 'answered', answer: '三米', citations: [source],
  people: [{ chapter: 2, paragraph: 2, name: '沈遥', quote: '沈遥说' }] };

async function fixture(t, config = {}) {
  const server = createServer({ provider: 'evidence', retriever: 'local', ...config });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = async (input, route = '/api/analyze', headers = {}) => {
    const res = await request(base + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof input === 'string' ? input : JSON.stringify(input)
    });
    return { status: res.status, data: await res.json() };
  };
  return { post, base };
}

test('no API key needed; chapter, paragraph and legacy chapter contracts agree', async t => {
  const { post } = await fixture(t);
  for (const input of [
    { message }, { message, throughChapter: 0, chapters: [] },
    { message, throughChapter: 1, chapters: chapters.slice(0, 1) },
    { message, chapters, max_read_chapter: 2, max_read_paragraph: 1 }
  ]) {
    const { status, data } = await post(input);
    assert.equal(status, 200);
    assert.equal(data.status, 'insufficient');
    assert.doesNotMatch(JSON.stringify(data), /三米|沈遥|恢复正常/);
  }
  const { data } = await post({ message, chapters, max_read_chapter: 2 });
  assert.equal(data.status, 'evidence_found');
  assert.equal(data.citations[0].paragraph, 2);
  assert.doesNotMatch(JSON.stringify(data), /恢复正常/);
});

test('DeepSeek receives only verified snippets, and never runs for empty or unmatched requests', async t => {
  const { post } = await fixture(t, { provider: 'deepseek' });
  const prev = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'test-placeholder';
  t.after(() => {
    if (prev === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prev;
  });
  const calls = [];
  t.mock.method(global, 'fetch', async (_, opts) => {
    calls.push(JSON.parse(JSON.parse(opts.body).messages[1].content));
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(result) } }] }) };
  });
  for (const chapter of [0, 1]) {
    const { data } = await post({ message, chapters, max_read_chapter: chapter });
    assert.equal(data.status, 'insufficient');
  }
  assert.equal(calls.length, 0);
  const { data } = await post({ message, chapters, max_read_chapter: 2 });
  assert.equal(data.answer, '三米');
  assert.equal(data.people[0].name, '沈遥');
  assert.equal(calls.length, 1);
  assert.doesNotMatch(JSON.stringify(calls), /恢复正常|石桩|顾舟/);
  assert.match(JSON.stringify(calls), /三米/);
  delete process.env.DEEPSEEK_API_KEY;
  assert.equal((await post({ message, chapters, max_read_chapter: 2 })).status, 503);
});

test('invented quotes, unsupported answers and out-of-range people are not returned', () => {
  const sources = [{ chapter: 2, paragraph: 2, text: '沈遥说：“海水每小时退去三米。”' }];
  for (const changes of [{ answer: '后续反转' }, { citations: [] },
    { citations: [{ ...source, paragraph: 3 }] }, { citations: [{ ...source, quote: '编造原文' }] }]) {
    assert.throws(() => checkedAnswer({ ...result, ...changes }, sources, 'agentarts'));
  }
  const people = [{ ...result.people[0], chapter: 3 }, { ...source, name: '甲' }];
  assert.deepEqual(checkedAnswer({ ...result, people }, sources, 'deepseek').people, []);
  assert.doesNotMatch(JSON.stringify(checkedAnswer({ ...result, status: 'insufficient' }, sources, 'agentarts')), /沈遥|三米/);
});

test('legacy retrieval ignores unread rows and rejects invalid progress', async t => {
  const { post } = await fixture(t);
  const route = '/api/reader-evidence';
  const input = { message: '钥匙', chapter: 8, paragraph: 1, passages: [
    { chapter: 8, paragraph: 1, text: '钥匙在桌上。' },
    { chapter: 8, paragraph: 2, text: '钥匙被人拿走。' }
  ] };
  assert.deepEqual((await post(input, route)).data.excerpts, input.passages.slice(0, 1));
  assert.equal((await post({ ...input, chapter: 0 }, route)).status, 422);
});

test('FastAPI must return exact visible rows and cannot inject extra fields', async t => {
  const { post } = await fixture(t, { retriever: 'fastapi' });
  const input = { message, chapters, max_read_chapter: 2, max_read_paragraph: 1 };
  let sent;
  t.mock.method(global, 'fetch', async (_, options) => {
    sent = options.body;
    return { ok: true, json: async () => ({ status: 'evidence_found', excerpts: [
      { chapter: 2, paragraph: 2, text: '海水每小时退去三米' }
    ] }) };
  });
  const response = await post(input);
  assert.equal(response.status, 502);
  assert.doesNotMatch(sent + JSON.stringify(response), /三米|沈遥|恢复正常/);
});

test('malformed, cross-origin and non-public file requests fail cleanly', async t => {
  const { post, base } = await fixture(t);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({ message, chapters, throughChapter: 1 })).status, 400);
  assert.equal((await post({ message }, '/api/analyze', { Origin: 'https://example.org' })).status, 403);
  for (const file of ['/.env', '/server.js', '/.git/config', '/storyguard/backend/main.py']) {
    assert.equal((await request(base + file)).status, 404);
  }
});

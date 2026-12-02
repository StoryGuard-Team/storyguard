const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { server } = require('../server');

const chapters = [
  { title: '第一章', text: '顾舟发现潮汐线正在后退。' },
  { title: '第二章', text: '沈遥说：“海水每小时退去三米。”' }
];
let address;
let originalFetch;

function post(body) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: address.port, path: '/api/analyze', method: 'POST', headers: { 'content-type': 'application/json' } }, response => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { data += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(data) }));
    });
    request.on('error', reject);
    request.end(JSON.stringify(body));
  });
}

function input(throughChapter) {
  return { bookId: 'sample', throughChapter, message: '海水每小时退去多少米？', chapters: chapters.slice(0, throughChapter) };
}

function mockedModel(result, inspect) {
  global.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    if (inspect) inspect(JSON.parse(payload.messages[1].content));
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(result) } }] }) };
  };
}

test.before(async () => {
  originalFetch = global.fetch;
  process.env.DEEPSEEK_API_KEY = 'test-placeholder';
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  address = server.address();
});

test.after(async () => {
  global.fetch = originalFetch;
  delete process.env.DEEPSEEK_API_KEY;
  await new Promise(resolve => server.close(resolve));
});

test('empty reading range does not request the model', async () => {
  global.fetch = () => { throw new Error('model must not be called'); };
  const result = await post(input(0));
  assert.equal(result.status, 200);
  assert.equal(result.body.status, 'insufficient');
});

test('the same question sends only permitted chapters and handles evidence appropriately', async () => {
  mockedModel({ status: 'insufficient', answer: '目前我们还不知道，已读的内容中暂时没有提到。', citations: [], people: [] }, payload => {
    assert.equal(payload.chapters.length, 1);
    assert.doesNotMatch(JSON.stringify(payload), /三米|沈遥/);
  });
  const first = await post(input(1));
  assert.equal(first.status, 200);
  assert.equal(first.body.status, 'insufficient');
  assert.equal(first.body.answer, '目前我们还不知道，已读的内容中暂时没有提到。');
  assert.doesNotMatch(JSON.stringify(first.body), /三米|沈遥/);

  mockedModel({ status: 'answered', answer: '三米', citations: [{ chapter: 2, quote: '海水每小时退去三米' }], people: [{ name: '沈遥', description: '提到了退潮速度', chapter: 2, quote: '沈遥说：“海水每小时退去三米。”' }] }, payload => {
    assert.equal(payload.chapters.length, 2);
  });
  const second = await post(input(2));
  assert.equal(second.status, 200);
  assert.equal(second.body.answer, '三米');
  assert.deepEqual(second.body.citations, [{ chapter: 2, quote: '海水每小时退去三米' }]);
  assert.equal(second.body.people[0].name, '沈遥');
});

test('rejects citations outside scope or absent from original text', async () => {
  for (const citation of [{ chapter: 2, quote: '海水每小时退去三米' }, { chapter: 1, quote: '不存在的原文' }]) {
    mockedModel({ status: 'answered', answer: '三米', citations: [citation], people: [] });
    const response = await post(input(1));
    assert.equal(response.status, 502);
    assert.ok(response.body.error);
    assert.equal(response.body.answer, undefined);
  }
});

test('does not return people whose source is outside the allowed chapters', async () => {
  mockedModel({ status: 'insufficient', answer: '未知', citations: [], people: [{ name: '沈遥', description: '人物', chapter: 2, quote: '海水每小时退去三米' }] });
  const response = await post(input(1));
  assert.deepEqual(response.body.people, []);
});

test('distinguishes unavailable service and malformed input from insufficient evidence', async () => {
  delete process.env.DEEPSEEK_API_KEY;
  assert.equal((await post(input(1))).status, 503);
  process.env.DEEPSEEK_API_KEY = 'test-placeholder';
  global.fetch = async () => { throw new Error('simulated outage'); };
  assert.equal((await post(input(1))).status, 502);
  assert.equal((await post({ ...input(1), chapters })).status, 400);
});

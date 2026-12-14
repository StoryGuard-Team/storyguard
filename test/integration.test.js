const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { createServer } = require('../server');
const { analyze } = require('../analysis');

test('real HTTP: browser contract → Node → FastAPI, including rewinds and outages', { timeout: 30000 }, async t => {
  const child = spawn(process.env.STORYGUARD_PYTHON || 'python',
    ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '0'], {
      cwd: path.join(__dirname, '..', 'storyguard', 'backend'), windowsHide: true
    });
  t.after(() => { if (child.exitCode === null && !child.killed) child.kill(); });
  const port = await new Promise((resolve, reject) => {
    let log = '';
    child.on('error', reject);
    child.on('exit', () => reject(new Error('FastAPI 启动失败，请检查 Python 和依赖。' + log)));
    child.stderr.setEncoding('utf8').on('data', line => {
      log += line;
      const match = log.match(/Uvicorn running on http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
  });
  const server = createServer({ provider: 'evidence', retriever: 'fastapi', port });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  const send = data => fetch(base + '/api/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  const chapters = [
    { text: '顾舟走到灯塔旁。' },
    { text: '顾舟看见石桩。\n沈遥说海水每小时退去三米。\n顾舟又看见灯塔。' },
    { text: '海水恢复正常。' }
  ];
  for (const [chapter, paragraph, message, hits] of [
    [0, 0, '海水每小时退去多少米', 0], [1, 1, '海水每小时退去多少米', 0],
    [2, 1, '海水每小时退去多少米', 0], [2, 2, '海水每小时退去多少米', 1],
    [2, 3, '顾舟 灯塔', 3], [1, 1, '沈遥', 0]
  ]) {
    const input = { message, max_read_chapter: chapter, max_read_paragraph: paragraph, chapters };
    const res = await send(input);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.evidence.length, hits);
    assert.deepEqual(data, analyze(input));
    assert.doesNotMatch(JSON.stringify(data), /恢复正常/);
    if (!hits) assert.doesNotMatch(JSON.stringify(data), /三米|沈遥/);
  }
  const fixture = await fetch(`http://127.0.0.1:${port}/allowed-content?chapter=4&paragraph=1`);
  assert.equal((await fixture.json()).count, 3);
  const exited = once(child, 'exit');
  child.kill();
  await exited;
  const unavailable = await send({ message: '顾舟', chapters, max_read_chapter: 1 });
  assert.equal(unavailable.status, 503);
});

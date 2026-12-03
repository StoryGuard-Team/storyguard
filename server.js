const http = require('http');
const fs = require('fs');
const path = require('path');
const { analyze } = require('./analysis');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const provider = process.env.MODEL_PROVIDER || 'evidence';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function answer(input) {
  const result = analyze(input);
  if (provider !== 'deepseek' || result.status !== 'evidence_found') return result;
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('未设置 DEEPSEEK_API_KEY');
  const citations = result.evidence.map((p, i) => `[${i + 1}] 第${p.chapter}章第${p.paragraph}段：${p.text}`).join('\n');
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, max_tokens: 450, messages: [
      { role: 'system', content: '你是 StoryGuard。仅凭用户问题和提供的已读原文回答。不得使用模型记忆、推测后续剧情、暗示反转或编造证据。证据不足时说“截至当前阅读位置无法确认”。回答简短，引用仅可使用提供的编号。' },
      { role: 'user', content: `问题：${input.message}\n已读证据：\n${citations}\n请根据证据回答。` }
    ] })
  });
  if (!response.ok) throw new Error(`模型调用失败（HTTP ${response.status}）`);
  const data = await response.json();
  return { ...result, mode: 'deepseek', answer: data.choices?.[0]?.message?.content || '模型没有返回内容。' };
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/analyze') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 2_000_000) req.destroy(); });
    req.on('end', async () => {
      try { json(res, 200, await answer(JSON.parse(raw))); }
      catch (error) { json(res, /无效|请输入|请提供/.test(error.message) ? 400 : 502, { error: error.message }); }
    });
    return;
  }
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
  if (!file.startsWith(root + path.sep) || !types[path.extname(file)] || !fs.existsSync(file)) return json(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'Content-Type': types[path.extname(file)], 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
});

if (require.main === module) server.listen(port, () => console.log(`StoryGuard: http://localhost:${port} (${provider})`));
module.exports = { server, answer };

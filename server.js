const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { InputError, prepare, preparePassages } = require('./analysis');
const { lookup, answer } = require('./providers');

const files = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'], ['/styles.css', 'styles.css'],
  ['/reader-tools.js', 'reader-tools.js'],
  ['/app.js', 'app.js'], ['/reader.js', 'reader.js'], ['/library.js', 'library.js'], ['/coast.svg', 'coast.svg'],
  ['/pdf.mjs', 'node_modules/pdfjs-dist/build/pdf.min.mjs'],
  ['/pdf.worker.mjs', 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs']
]);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' };

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new InputError('请提交 JSON。', 415);
  }
  const chunks = [];
  let bytes = 0;
  const max = 12 * 1024 * 1024;
  if (Number(req.headers['content-length']) > max) throw new InputError('已读正文超过 12 MB，请分卷导入。', 413);
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > max) throw new InputError('已读正文超过 12 MB，请分卷导入。', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new InputError('请求格式有误。');
  }
}

function createServer({
  provider = process.env.MODEL_PROVIDER || 'evidence',
  retriever = process.env.STORYGUARD_RETRIEVER || 'local',
  port = Number(process.env.FASTAPI_PORT || 8000)
} = {}) {
  const config = { provider, retriever, port };
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('FASTAPI_PORT 无效');
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    const route = req.url.split('?')[0];
    const host = req.headers.host || '';
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return sendJson(res, 403, { error: '仅支持本机同源访问。' });
    }
    if (req.method === 'GET' && route === '/api/config') {
      return sendJson(res, 200, { retriever, provider });
    }
    if (req.method === 'POST' && ['/api/analyze', '/api/reader-evidence'].includes(route)) {
      try {
        const input = await readJson(req);
        if (route === '/api/reader-evidence') {
          const excerpts = await lookup(preparePassages(input), config);
          return sendJson(res, 200, {
            label: excerpts.length ? '与提问用词匹配的已读原文' : '已读原文中没有匹配内容',
            status: excerpts.length ? 'evidence_found' : 'insufficient', excerpts
          });
        }
        const result = await answer(prepare(input), config);
        return sendJson(res, 200, result);
      } catch (error) {
        if (error instanceof InputError) return sendJson(res, error.status, { error: error.message });
        return sendJson(res, 502, { error: '服务暂时不可用，或返回内容无法在已读原文中核对。' });
      }
    }
    const file = files.get(route);
    if (req.method !== 'GET' || !file) return sendJson(res, 404, { error: '未找到资源。' });
    fs.readFile(path.join(__dirname, file), (error, data) => {
      if (error) return sendJson(res, 404, { error: '请检查本地依赖是否已安装。' });
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8' });
      res.end(data);
    });
  });
}

function start(config) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer(config);
  server.listen(port, '127.0.0.1', () => console.log(`StoryGuard · http://localhost:${server.address().port}`));
  return server;
}

if (require.main === module) start();
module.exports = { createServer, start };

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { analyze } = require('./analysis');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const provider = process.env.MODEL_PROVIDER || 'evidence';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function invokeAgentArts(query) {
  if (!process.env.HUAWEICLOUD_SDK_AK || !process.env.HUAWEICLOUD_SDK_SK) throw new Error('Missing Huawei IAM credentials');
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.STORYGUARD_PYTHON || 'python', [path.join(root, 'agentarts_client.py')], { env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '', error = '';
    child.stdout.on('data', chunk => { output += chunk; if (output.length > 500000) child.kill(); });
    child.stderr.on('data', chunk => { error += chunk; if (error.length > 10000) child.kill(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) return reject(new Error(error.trim() || 'AgentArts ____'));
      try { resolve(JSON.parse(output).answer); } catch { reject(new Error('AgentArts ________')); }
    });
    child.stdin.end(JSON.stringify({ query }));
  });
}

async function answer(input) {
  const result = analyze(input);
  if (result.status !== 'evidence_found') return result;
  const citations = result.evidence.map((p, i) => `[${i + 1}] Chapter ${p.chapter}, paragraph ${p.paragraph}: ${p.text}`).join('\n');
  const query = `Reading limit: chapter ${input.max_read_chapter}. Answer only from the provided read passages. Do not infer later events or invent citations. If evidence is insufficient, say so.\nQuestion: ${input.message}\nRead passages:\n${citations}`;
  if (provider === 'agentarts') return { ...result, mode: 'agentarts', answer: await invokeAgentArts(query) };
  if (provider !== 'deepseek') return result;
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('Missing DEEPSEEK_API_KEY');
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, max_tokens: 450, messages: [
      { role: 'system', content: 'You are StoryGuard. Answer only from supplied read passages. Do not reveal or imply unread events. Never invent evidence. If evidence is insufficient, say it cannot be confirmed at the current reading position.' },
      { role: 'user', content: query }
    ] })
  });
  if (!response.ok) throw new Error(`Model call failed (HTTP ${response.status})`);
  const data = await response.json();
  return { ...result, mode: 'deepseek', answer: data.choices?.[0]?.message?.content || 'No model answer returned.' };
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/analyze') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 2_000_000) req.destroy(); });
    req.on('end', async () => {
      try { json(res, 200, await answer(JSON.parse(raw))); }
      catch (error) { json(res, /Invalid|Enter a question|Missing Huawei IAM credentials/.test(error.message) ? 400 : 502, { error: error.message }); }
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

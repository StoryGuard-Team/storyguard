const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const deepseekKey = process.env.DEEPSEEK_API_KEY;

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function mockAnalysis(input) {
  return {
    mode: 'demo',
    summary: `已接收场景：${input}`,
    risks: ['任务目标或环境信息不完整', '尚未明确人员、障碍物和可用传感器'],
    plan: ['补充机器人类型、环境和目标物信息', '拆分为感知、规划、执行、反馈四步', '先在仿真或低风险环境中验证'],
    next: '请补充机器人类型、工作环境、目标物、传感器和期望结果。'
  };
}

async function callDeepSeek(message) {
  if (!deepseekKey) return mockAnalysis(message);
  const payload = {
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: '你是 StoryGuard，帮助分析具身智能项目场景。请用中文输出：场景理解、任务拆解、所需能力、可能失败点、下一步。不要执行外部操作，不索要密钥。' },
      { role: 'user', content: message }
    ],
    temperature: 0.2
  };
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${deepseekKey}` },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`DeepSeek 请求失败：${response.status}`);
  const data = await response.json();
  return { mode: 'deepseek', text: data.choices?.[0]?.message?.content || '模型没有返回内容。' };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/reader-evidence') {
    try {
      const response = await fetch('http://127.0.0.1:8000/api/reader-evidence', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: req, duplex: 'half', signal: AbortSignal.timeout(15000)
      });
      return send(res, response.status, 'application/json; charset=utf-8', await response.text());
    } catch {
      return send(res, 503, 'application/json; charset=utf-8',
        JSON.stringify({ error: '请先按 README 启动本机 FastAPI 阅读服务。' }));
    }
  }
  if (req.method === 'POST' && req.url === '/api/analyze') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const { message } = JSON.parse(body || '{}');
        if (!message?.trim()) return send(res, 400, 'application/json; charset=utf-8', JSON.stringify({ error: '请输入任务场景。' }));
        const result = await callDeepSeek(message.trim());
        send(res, 200, 'application/json; charset=utf-8', JSON.stringify(result));
      } catch (error) {
        send(res, 500, 'application/json; charset=utf-8', JSON.stringify({ error: error.message }));
      }
    });
    return;
  }

  const requested = req.url === '/' ? '/index.html' : req.url;
  if (!['/index.html', '/styles.css', '/app.js'].includes(requested))
    return send(res, 404, 'text/plain; charset=utf-8', 'Not found');
  const file = path.join(root, requested.replace(/^\/+/, ''));
  if (!file.startsWith(root) || !fs.existsSync(file)) return send(res, 404, 'text/plain; charset=utf-8', 'Not found');
  const ext = path.extname(file);
  const type = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.css' ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8';
  send(res, 200, type, fs.readFileSync(file));
});

server.listen(port, () => console.log(`StoryGuard running at http://localhost:${port}`));

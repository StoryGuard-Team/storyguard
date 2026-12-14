const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'storyguard', 'backend');
const interpreter = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';
const python = process.env.STORYGUARD_PYTHON ||
  [root, backend].map(folder => path.join(folder, '.venv', interpreter)).find(existsSync) ||
  (process.platform === 'win32' ? 'python' : 'python3');

// Port 0 lets the OS assign the port. Only use the local child after its ready message.
function startFastApi() {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1',
      '--port', '0', '--no-use-colors', '--no-access-log', '--log-level', 'info'],
      { cwd: backend, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const stop = () => { if (child.exitCode === null && !child.killed) child.kill(); };
    process.once('exit', stop);
    const timer = setTimeout(() => { reject(new Error('FastAPI 启动超时。')); stop(); }, 20000);
    let log = '';
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', () => {
      clearTimeout(timer);
      process.removeListener('exit', stop);
      reject(new Error('FastAPI 未启动，请检查 Python 环境和依赖。\n' + log));
    });
    function onData(line) {
      log = (log + line).slice(-4000);
      const match = log.match(/Uvicorn running on http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        child.stderr.off('data', onData);
        clearTimeout(timer);
        resolve({ child, port: Number(match[1]), stop });
      }
    }
    child.stderr.setEncoding('utf8').on('data', onData);
  });
}

if (require.main === module) {
  startFastApi().then(({ port, child, stop }) => {
    const config = { retriever: 'fastapi', port };
    if (process.argv.includes('--agent')) config.provider = 'extractive';
    const server = require('../server').start(config);
    console.log(`FastAPI · http://127.0.0.1:${port}/docs`);
    let stopping = false;
    const shutdown = () => {
      if (stopping) return;
      stopping = true;
      server.close();
      server.closeAllConnections();
      stop();
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    child.once('exit', () => {
      if (!stopping) {
        console.error('FastAPI 已退出，网页服务同步停止。');
        process.exitCode = 1;
        shutdown();
      }
    });
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { root, backend, python, startFastApi };

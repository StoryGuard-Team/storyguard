// Local-only launch. No package installation or network downloads at startup.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { python, root } = require('./fastapi');
const { start } = require('../server');
const check = code => spawnSync(python, ['-c', code],
  { stdio: 'ignore', windowsHide: true, timeout: 10000 }).status === 0;
if (!check('import sys; sys.exit(sys.version_info < (3, 9))')) {
  console.error('需要 Python 3.9 或更新版。也可在本目录运行 npm.cmd start 使用本机原文检索。');
  process.exitCode = 1;
} else {
  if (!fs.existsSync(path.join(root, 'node_modules/pdfjs-dist/build/pdf.min.mjs'))) {
    console.log('已启用示例书和 TXT。需要导入 PDF 时，请先运行 npm.cmd ci --omit=optional。');
  }
  console.log('本机规则抽取 · 不调用云模型。请在浏览器打开下方地址。按 Ctrl+C 退出。');
  const server = start({ provider: 'extractive', retriever: 'local', port: 8000 });
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? '端口已被占用，请检查是否已有阅读器在运行。' : error.message);
    process.exitCode = 1;
  });
}

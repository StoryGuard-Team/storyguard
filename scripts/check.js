const { spawnSync } = require('node:child_process');
const { root, backend, python } = require('./fastapi');

function run(executable, args, cwd = root, env = process.env) {
  const result = spawnSync(executable, args, { cwd, env, windowsHide: true, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

run(python, ['-m', 'unittest', 'discover', '-s', 'tests', '-v'], backend);
run(python, ['-m', 'unittest', 'discover', '-s', 'test', '-v']);
run(process.execPath, ['--test', 'test/analysis.test.js', 'test/api.test.js', 'test/reader.test.js',
  'test/integration.test.js', 'test/library.test.js', 'test/offline-answer.test.js']);
run(process.execPath, ['--test', 'test/portable.test.js', 'test/acceptance.test.js']);
for (const mode of ['local', 'fastapi', 'agent']) {
  console.log('Browser → Node → ' + mode);
  run(process.execPath, ['--test', 'test/browser.test.js'], root, { ...process.env, STORYGUARD_TEST_RETRIEVER: mode });
}

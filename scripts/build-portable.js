// Bundle a file:// reader with no dependency on a local server or cloud service.
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const pdf = 'node_modules/pdfjs-dist/';
const encode = name => gzipSync(read(pdf + 'build/' + name + '.min.mjs'), { level: 9 }).toString('base64');

function build() {
  const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('coast.svg')).toString('base64');
  const styles = read('styles.css').replaceAll('/coast.svg', icon);
  // Decompress the PDF modules only when a PDF is actually opened.
  const setup = `
    window.StoryGuardPDF = (() => {
      let modules;
      async function url(encoded) {
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()], { type: 'text/javascript' }));
      }
      async function load() {
        const lib = await import(await url('${encode('pdf')}'));
        lib.GlobalWorkerOptions.workerSrc = await url('${encode('pdf.worker')}');
        return lib;
      }
      return () => modules ||= load();
    })();
  `;
  const script = code => '<script>\n' + code.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  const scripts = [setup, ...['reader.js', 'offline-answer.js', 'library.js', 'reader-tools.js', 'app.js'].map(read)].map(script);
  const policy = "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; " +
    "worker-src blob:; img-src data: blob:; font-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
  const html = read('index.html')
    .replace(/<link rel="stylesheet"[^>]+>/, () => `<meta http-equiv="Content-Security-Policy" content="${policy}">\n<style>${styles}</style>`)
    .replace(/ *<script defer src="[^"]+"><\/script>\n/g, '')
    .replace(/<div id="localHint"[^]*?<\/div>/, '')
    .replace('</body>', () => `<script type="text/plain" id="pdfjs-license">PDF.js ${JSON.parse(read(pdf + 'package.json')).version}\n${read(pdf + 'LICENSE')}</script>\n${scripts.join('\n')}\n</body>`);
  if (/<script[^>]* src=|<link rel="stylesheet"|url\('\/coast/.test(html)) throw Error('Unbundled resources');
  return html.replace(/[ \t]+$/gm, '');
}

if (require.main === module) {
  const output = path.join(root, 'StoryGuard.html');
  const html = build();
  if (process.argv.includes('--check')) {
    if (read('StoryGuard.html') !== html) throw Error('Run npm run build:portable to refresh StoryGuard.html');
  } else {
    fs.writeFileSync(output, html);
  }
  console.log('StoryGuard.html', Buffer.byteLength(html), 'bytes');
}
module.exports = { build };

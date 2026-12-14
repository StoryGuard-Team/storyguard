// Store the text once per import. Turning pages writes only the small progress record.
const Library = (() => {
  const key = 'storyguard-reader-v2';
  let database;
  let state = {};
  const books = [];
  let current;
  let temporary = false;

  function storage(method, value) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction('books', method === 'getAll' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('books');
      const req = method === 'getAll' ? store.getAll() : store[method](value);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  function position(book, saved = {}) {
    const inRange = (n, end) => Number.isInteger(n) && n >= 0 && n <= end ? n : 0;
    const through = inRange(saved.readThrough, book.chapters.length);
    const next = book.chapters[through];
    const partial = next ? inRange(saved.partial, Reader.paragraphs(next).length - 1) : 0;
    const clues = Array.isArray(saved.clues) ? saved.clues.filter(p => Number.isInteger(p?.chapter) &&
      Number.isInteger(p?.paragraph) && p.chapter > 0 && p.paragraph > 0).slice(0, 100) : [];
    return { ...book, current: inRange(saved.current, book.chapters.length - 1), readThrough: through, partial, clues };
  }

  function legacyPage(id) {
    try {
      const suffix = id === 'sample-lighthouse' ? 'sample' : id.slice(5, 29);
      const saved = localStorage.getItem('storyguard-progress:' + suffix);
      return { current: Number(saved ?? (id === 'sample-lighthouse' ? localStorage.getItem('storyguard-progress') : 0)) };
    } catch {
      return {};
    }
  }

  function save() {
    state.activeId = current.id;
    state.positions = Object.fromEntries(books.map(({ id, current, readThrough, partial, clues }) =>
      [id, { current, readThrough, partial, clues }]));
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch { temporary = true; }
    return !temporary;
  }

  function select(id) {
    current = books.find(b => b.id === id) || books[0];
  }

  function validBook(b) {
    return b && typeof b.id === 'string' && typeof b.name === 'string' &&
      Array.isArray(b.chapters) && b.chapters.length &&
      b.chapters.every(c => c && typeof c.title === 'string' && typeof c.text === 'string' && c.text.trim());
  }

  async function open(sample) {
    let old = {};
    try {
      state = JSON.parse(localStorage.getItem(key)) || {};
      old = JSON.parse(localStorage.getItem('storyguard-library-v1')) || {};
    } catch { /* Continue with a fresh shelf if the stored JSON is damaged. */ }
    const previous = Array.isArray(old.books) ? old.books.filter(validBook) : [];
    let stored = [];
    try {
      database = await new Promise((resolve, reject) => {
        const req = indexedDB.open('storyguard-library', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('books', { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      stored = (await storage('getAll')).filter(validBook);
      for (const b of previous) {
        if (b.id !== sample.id && !stored.some(item => item.id === b.id)) await storage('put', b);
      }
    } catch { temporary = true; }
    for (const b of [sample, ...stored, ...previous]) {
      if (books.some(item => item.id === b.id)) continue;
      const saved = state.positions?.[b.id] || previous.find(item => item.id === b.id) || legacyPage(b.id);
      books.push(position(b, saved));
    }
    select(state.activeId || old.activeId);
  }

  async function readBook(file) {
    if (file.size > 50 * 1024 * 1024) throw new Error('文件超过 50 MB，请分卷导入。');
    const buffer = await file.arrayBuffer();
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
      catch { return new TextDecoder('gb18030').decode(buffer); }
    }
    let pdfjs;
    try { pdfjs = await import('/pdf.mjs'); }
    catch { throw new Error('本机缺少 PDF 组件，请在项目根目录运行 npm ci。'); }
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
    const task = pdfjs.getDocument({ data: buffer, isEvalSupported: false });
    try {
      const pdf = await task.promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map(item => (item.str || '') + (item.hasEOL ? '\n' : '')).join(''));
        page.cleanup();
      }
      return pages.join('\n');
    } finally { await task.destroy(); }
  }

  async function add(file) {
    const text = await readBook(file);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    const id = 'book-' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    if (!books.some(item => item.id === id)) {
      const chapters = Reader.splitChapters(text, file.name);
      const book = { id, name: file.name.replace(/\.(txt|pdf)$/i, '') || '未命名书籍', chapters };
      try { await storage('put', book); } catch { temporary = true; }
      books.push(position(book, legacyPage(id)));
    }
    select(id);
  }

  return { open, add, select, save, books, get book() { return current; }, get settings() { return state; } };
})();

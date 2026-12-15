// Store the text once per import. Turning pages writes only the small progress record.
const Library = (() => {
  const key = 'storyguard-reader-v2';
  const oldKey = 'storyguard-library-v1';
  const persisted = new Set();
  const legacy = new Set();
  let database;
  let sampleHash;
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

  // Bookmarks can be hidden after a rewind. Check their real coordinates, not
  // the current reading limit, and never retain quotes or extra properties.
  function coordinates(book, clues) {
    const seen = new Set();
    const lengths = new Map();
    const result = [];
    for (const p of Array.isArray(clues) ? clues.slice(0, 100) : []) {
      const { chapter, paragraph } = p || {};
      if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters.length ||
          !Number.isInteger(paragraph) || paragraph < 1) continue;
      if (!lengths.has(chapter)) lengths.set(chapter, Reader.paragraphs(book.chapters[chapter - 1]).length);
      const id = chapter + ':' + paragraph;
      if (paragraph > lengths.get(chapter) || seen.has(id)) continue;
      seen.add(id);
      result.push({ chapter, paragraph });
    }
    return result;
  }

  function position(book, saved = {}) {
    const inRange = (n, end) => Number.isInteger(n) && n >= 0 && n <= end ? n : 0;
    const through = inRange(saved.readThrough, book.chapters.length);
    const next = book.chapters[through];
    const partial = next ? inRange(saved.partial, Reader.paragraphs(next).length - 1) : 0;
    const clues = coordinates(book, saved.clues);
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
    // Preserve positions for books we could not load if IndexedDB was blocked.
    const positions = temporary ? { ...state.positions } : {};
    for (const { id, current, readThrough, partial, clues } of books) {
      positions[id] = { current, readThrough, partial, clues };
    }
    state.positions = positions;
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch { temporary = true; }
    return !temporary;
  }

  function select(id) {
    current = books.find(b => b.id === id) || books[0];
  }

  async function digest(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  }

  function bookHash() {
    if (current === books[0] && sampleHash) return sampleHash;
    if (/^book-[a-f0-9]{64}$/.test(current.id)) return current.id.slice(5);
    throw new Error('无法识别本书内容，请用新版浏览器重新导入原文件。');
  }

  function exportProgress() {
    const { current: page, readThrough, partial, clues } = current;
    return JSON.stringify({
      format: 'storyguard-progress', version: 1, hash: bookHash(),
      current: page, readThrough, partial, clues: coordinates(current, clues)
    }, null, 2);
  }

  function restoreProgress(text) {
    if (typeof text !== 'string' || text.length > 65536) throw new Error('请选择本书导出的进度 JSON 文件。');
    let data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error('进度文件不是有效的 JSON。'); }
    if (data?.format !== 'storyguard-progress' || data.version !== 1 || typeof data.hash !== 'string') {
      throw new Error('无法识别此备份，请选择 StoryGuard 导出的进度文件。');
    }
    if (data.hash !== bookHash()) throw new Error('备份与当前书籍不匹配，请先打开导出时的同一份原文。');
    const checked = position(current, data);
    if (checked.current !== data.current || checked.readThrough !== data.readThrough ||
        checked.partial !== data.partial || !Array.isArray(data.clues) ||
        checked.clues.length !== data.clues.length) {
      throw new Error('备份中的阅读位置或线索无效，原进度已保留。');
    }
    Object.assign(current, checked);
    return save();
  }

  async function remove(id) {
    const book = books.find(b => b.id === id);
    if (!book) throw new Error('书架中没有这本书。');
    if (book === books[0]) throw new Error('示例书不能移除。');
    // A v1 book can still be in localStorage after migration. Remove that
    // source first so the next open cannot import the deleted book again.
    let before, updated;
    try {
      if (legacy.has(id)) {
        before = localStorage.getItem(oldKey);
        const old = JSON.parse(before);
        if (old?.books?.some(b => b?.id === id)) {
          old.books = old.books.filter(b => b?.id !== id);
          if (old.activeId === id) old.activeId = books[0].id;
          updated = JSON.stringify(old);
          localStorage.setItem(oldKey, updated);
        }
      }
      if (persisted.has(id)) await storage('delete', id);
    } catch {
      try {
        if (updated && localStorage.getItem(oldKey) === updated) localStorage.setItem(oldKey, before);
      } catch { temporary = true; }
      throw new Error('本机存储暂不可用，书籍仍保留在书架上，请稍后重试。');
    }
    persisted.delete(id);
    legacy.delete(id);
    if (state.positions) delete state.positions[id];
    try { localStorage.removeItem('storyguard-progress:' + id.slice(5, 29)); }
    catch { temporary = true; }
    // Defer mutation until the IndexedDB transaction has actually committed.
    const index = books.indexOf(book);
    if (index !== -1) books.splice(index, 1);
    if (current === book) current = books[0];
    return save();
  }

  function validBook(b) {
    return b && typeof b.id === 'string' && typeof b.name === 'string' &&
      Array.isArray(b.chapters) && b.chapters.length &&
      b.chapters.every(c => c && typeof c.title === 'string' && typeof c.text === 'string' && c.text.trim());
  }

  async function open(sample) {
    if (globalThis.crypto?.subtle) sampleHash = await digest(JSON.stringify(sample.chapters));
    let old = {};
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) state = saved;
    } catch { /* Continue with a fresh position if the stored JSON is damaged. */ }
    try { old = JSON.parse(localStorage.getItem(oldKey)) || {}; }
    catch { /* Keep the current shelf even if the legacy JSON is damaged. */ }
    const previous = Array.isArray(old.books) ? old.books.filter(validBook) : [];
    for (const b of previous) legacy.add(b.id);
    let stored = [];
    try {
      database = await new Promise((resolve, reject) => {
        const req = indexedDB.open('storyguard-library', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('books', { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      stored = (await storage('getAll')).filter(validBook);
      for (const b of stored) persisted.add(b.id);
      for (const b of previous) {
        if (b.id !== sample.id && !persisted.has(b.id)) {
          await storage('put', b);
          persisted.add(b.id);
        }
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
    const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!isPdf && !/\.txt$/i.test(file.name)) throw new Error('请选择 TXT 或带文字的 PDF 文件。');
    if (!file.size) throw new Error('这个文件是空的，请检查后重新选择。');
    const buffer = await file.arrayBuffer();
    if (!isPdf) {
      const [a, b] = new Uint8Array(buffer);
      if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
      if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(buffer);
      try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
      catch { return new TextDecoder('gb18030').decode(buffer); }
    }
    let pdfjs;
    try {
      if (window.StoryGuardPDF) pdfjs = await window.StoryGuardPDF();
      else {
        pdfjs = await import('/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
      }
    } catch {
      throw new Error(window.StoryGuardPDF ? 'PDF 组件未加载，请用新版浏览器重新打开阅读器。'
        : '本机缺少 PDF 组件，请在项目根目录运行 npm.cmd ci --omit=optional。');
    }
    let task;
    const pages = [];
    try {
      task = pdfjs.getDocument({ data: buffer, isEvalSupported: false });
      const pdf = await task.promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map(item => (item.str || '') + (item.hasEOL ? '\n' : '')).join(''));
        page.cleanup();
      }
    } catch (error) {
      if (error.name === 'PasswordException') throw new Error('这份 PDF 需要密码，请选择可直接阅读的文件。');
      throw new Error('无法读取这份 PDF，请确认文件完整，或转换为 TXT 后重试。');
    } finally { await task?.destroy(); }
    const text = pages.join('\n');
    if (!text.trim()) throw new Error('PDF 中没有可提取的文字。扫描件请先进行文字识别（OCR）。');
    return text;
  }

  async function add(file) {
    const text = await readBook(file);
    const id = 'book-' + await digest(text);
    if (!books.some(item => item.id === id)) {
      const chapters = Reader.splitChapters(text, file.name);
      const book = { id, name: file.name.replace(/\.(txt|pdf)$/i, '') || '未命名书籍', chapters };
      try { await storage('put', book); persisted.add(id); } catch { temporary = true; }
      books.push(position(book, legacyPage(id)));
    }
    select(id);
  }

  return { open, add, select, save, remove, exportProgress, restoreProgress, books,
    get book() { return current; }, get settings() { return state; } };
})();

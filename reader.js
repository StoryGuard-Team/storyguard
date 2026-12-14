// The browser and the Node service use the same paragraph numbering.
function paragraphs(chapter) {
  return chapter.text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
}

function splitChapters(text, name) {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) throw new Error('没有提取到正文。扫描版 PDF 需要先做文字识别。');
  const chapters = [];
  let title = '';
  let lines = [];
  function flush() {
    const body = lines.join('\n').trim();
    if (body) chapters.push({ title: title || '序言', text: body });
    lines = [];
  }
  for (const line of clean.split('\n')) {
    const trimmed = line.trim();
    if (/^(?:第\s*[0-9零〇一二两三四五六七八九十百千万]+\s*[章节回卷]|chapter\s+\d+\b).{0,60}$/i.test(trimmed)) {
      flush();
      title = trimmed;
    } else if (trimmed) {
      lines.push(trimmed);
    }
  }
  if (!title) title = name.replace(/\.(txt|pdf)$/i, '');
  flush();
  if (!chapters.length) throw new Error('章节中没有正文。');
  return chapters;
}

// readThrough counts contiguous complete chapters. partial belongs to the next one.
function progress(book) {
  const current = book.current + 1;
  const chapter = Math.min(current, book.readThrough + (book.partial ? 1 : 0));
  const paragraph = chapter > book.readThrough ? book.partial
    : chapter ? paragraphs(book.chapters[chapter - 1]).length : 0;
  return { chapter, paragraph };
}

function setProgress(book, limit) {
  if (book.current > book.readThrough) return;
  const total = paragraphs(book.chapters[book.current]).length;
  if (!Number.isInteger(limit) || limit < 0 || limit > total) throw new Error('段落位置无效');
  book.readThrough = book.current + (limit === total ? 1 : 0);
  book.partial = limit === total ? 0 : limit;
}

function requestFor(book, message) {
  const { chapter, paragraph } = progress(book);
  const chapters = book.chapters.slice(0, chapter).map((item, i) => ({
    text: i + 1 === chapter ? paragraphs(item).slice(0, paragraph).join('\n') : item.text
  }));
  return { bookId: book.id, message, max_read_chapter: chapter, max_read_paragraph: paragraph, chapters };
}

function validSource(item, chapters, limit) {
  if (!item || !Number.isInteger(item.chapter) || item.chapter < 1 || item.chapter > limit.chapter ||
      !Number.isInteger(item.paragraph) || item.paragraph < 1 ||
      (item.chapter === limit.chapter && item.paragraph > limit.paragraph)) return false;
  const source = chapters[item.chapter - 1];
  const quote = item.quote ?? item.text;
  return Boolean(source && typeof quote === 'string' && quote.trim() &&
    paragraphs(source)[item.paragraph - 1]?.includes(quote));
}

const Reader = { paragraphs, splitChapters, progress, setProgress, requestFor, validSource };
if (typeof module !== 'undefined') module.exports = Reader;

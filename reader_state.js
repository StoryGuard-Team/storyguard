const { randomBytes, createHash } = require('crypto');

const sessions = new Map();

function newSession(res) {
  const id = randomBytes(24).toString('hex');
  sessions.set(id, { books: new Map(), activeBook: null });
  res.setHeader('Set-Cookie', `storyguard_session=${id}; HttpOnly; SameSite=Strict; Path=/`);
  return sessions.get(id);
}

function sessionFor(req) {
  const id = /(?:^|;\s*)storyguard_session=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  return id ? sessions.get(id) : undefined;
}

function registerBook(session, chapters) {
  if (!Array.isArray(chapters) || chapters.length < 1 || chapters.length > 500) throw new Error('Invalid chapters');
  const normalized = chapters.map((chapter) => {
    if (!chapter || typeof chapter.title !== 'string' || typeof chapter.text !== 'string' || !chapter.text.trim()) throw new Error('Invalid chapter content');
    return { title: chapter.title.slice(0, 200), text: chapter.text };
  });
  if (Buffer.byteLength(JSON.stringify(normalized)) > 1_800_000) throw new Error('Book is too large');
  const fingerprint = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  for (const [bookId, book] of session.books) {
    if (book.fingerprint === fingerprint) return { bookId, maxReadChapter: book.maxReadChapter, chapterCount: normalized.length };
  }
  const bookId = randomBytes(16).toString('hex');
  session.books.set(bookId, { chapters: normalized, maxReadChapter: 1, fingerprint });
  session.activeBook = bookId;
  return { bookId, maxReadChapter: 1, chapterCount: normalized.length };
}

function getBook(session, bookId) {
  const book = session?.books.get(bookId);
  if (!book) throw new Error('Unknown book');
  return book;
}

function advance(session, bookId, chapter) {
  const book = getBook(session, bookId);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters.length || chapter > book.maxReadChapter + 1) throw new Error('Invalid reading progress');
  book.maxReadChapter = Math.max(book.maxReadChapter, chapter);
  return { maxReadChapter: book.maxReadChapter };
}

module.exports = { newSession, sessionFor, registerBook, getBook, advance };
